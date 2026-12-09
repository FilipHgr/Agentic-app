import { createHedgehogSession } from '../../../src/games/hedgehog/logic/hedgehogSession';
import type {
  HedgehogChange,
  HedgehogRudy,
  HedgehogRudyEvents,
  HedgehogSession,
  HedgehogSoundName,
} from '../../../src/games/hedgehog/logic/hedgehogSession';
import type { HedgehogLineId } from '../../../src/games/hedgehog/logic/hedgehogLines';
import type { MapProgressStore } from '../../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';

/**
 * Pomůcky pro testy Ježka (#213): falešné hodiny, hlas, tóny, úložiště
 * a Rudy, náhoda s pevným seedem, aby testy dopadly pokaždé stejně.
 */

/** Generátor náhodných čísel [0, 1) s pevným seedem (mulberry32). */
export function seededRandom(seed = 20261208): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hodiny hry: naplánované akce proběhnou až po posunu času. */
export class FakeTimers {
  private nowMs = 0;
  private nextId = 0;
  private readonly pending = new Map<number, { dueMs: number; callback: () => void }>();

  readonly after = (ms: number, callback: () => void): (() => void) => {
    const id = this.nextId;
    this.nextId += 1;
    this.pending.set(id, { dueMs: this.nowMs + ms, callback });
    return () => {
      this.pending.delete(id);
    };
  };

  /** Kolik ms uplynulo od otevření hry. */
  get now(): number {
    return this.nowMs;
  }

  /** Posune čas o `ms` a pustí všechno, co mezitím mělo proběhnout. */
  advance(ms: number): void {
    const endMs = this.nowMs + ms;
    for (;;) {
      const next = this.earliest();
      if (next === undefined || next.dueMs > endMs) {
        break;
      }
      this.pending.delete(next.id);
      this.nowMs = next.dueMs;
      next.callback();
    }
    this.nowMs = endMs;
  }

  private earliest(): { id: number; dueMs: number; callback: () => void } | undefined {
    let found: { id: number; dueMs: number; callback: () => void } | undefined;
    for (const [id, entry] of this.pending) {
      if (found === undefined || entry.dueMs < found.dueMs) {
        found = { id, ...entry };
      }
    }
    return found;
  }
}

/**
 * Hlas ježka. Každá věta dohraje za `lineMs`. Dokud Safari nepovolí zvuk
 * (`unlocked = false`), věta nezazní a `play` vrátí `false`.
 */
export class FakeVoice {
  /** Věty, které opravdu zazněly, s časem začátku. */
  readonly played: Array<{ line: HedgehogLineId; atMs: number }> = [];
  /** Věty, které hra chtěla přehrát, ale zvuk byl zamčený. */
  readonly blocked: HedgehogLineId[] = [];
  unlocked = true;
  stopped = 0;

  constructor(
    private readonly timers: FakeTimers,
    private readonly lineMs = 500,
  ) {}

  readonly play = (line: HedgehogLineId, onEnded: () => void): boolean => {
    if (!this.unlocked) {
      this.blocked.push(line);
      return false;
    }
    this.played.push({ line, atMs: this.timers.now });
    this.timers.after(this.lineMs, onEnded);
    return true;
  };

  readonly stop = (): void => {
    this.stopped += 1;
  };

  lines(): HedgehogLineId[] {
    return this.played.map((entry) => entry.line);
  }

  /** Kolikrát zaznělo přání (kterékoli `wish-N`). */
  wishCount(): number {
    return this.lines().filter((line) => line.startsWith('wish-')).length;
  }
}

export class FakeSounds {
  readonly played: HedgehogSoundName[] = [];

  readonly play = (name: HedgehogSoundName): void => {
    this.played.push(name);
  };

  readonly stopAll = (): void => undefined;
}

/** Úložiště hry v paměti; umí selhat při čtení i zápisu. */
export class MemoryStorage implements KeyValueStorage {
  readonly data = new Map<string, string>();
  failReads = false;
  failWrites = false;

  getItem(key: string): string | null {
    if (this.failReads) {
      throw new Error('úložiště nejde číst');
    }
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) {
      throw new Error('úložiště je plné');
    }
    this.data.set(key, value);
  }
}

/** Panda Rudy: hra o něj požádá, test ho ukáže (`openPending`) a pošle pryč (`close`). */
export class FakeRudy implements HedgehogRudy {
  requested = 0;
  stopped = 0;
  private waiting: HedgehogRudyEvents | null = null;
  private shown: HedgehogRudyEvents | null = null;

  readonly celebrate = (events: HedgehogRudyEvents): void => {
    this.requested += 1;
    this.waiting = events;
  };

  readonly prepare = (): void => undefined;

  readonly stop = (): void => {
    this.stopped += 1;
    this.waiting = null;
    this.shown = null;
  };

  openPending(): void {
    const waiting = this.waiting;
    if (waiting === null) {
      return;
    }
    this.waiting = null;
    this.shown = waiting;
    waiting.onOpened();
  }

  close(): void {
    const shown = this.shown;
    if (shown === null) {
      return;
    }
    this.shown = null;
    shown.onClosed();
  }
}

export interface TestHedgehog {
  readonly session: HedgehogSession;
  readonly timers: FakeTimers;
  readonly voice: FakeVoice;
  readonly sounds: FakeSounds;
  /** Změny s časem, kdy nastaly. */
  readonly changes: Array<HedgehogChange & { readonly atMs: number }>;
}

/** Dítě otevře Ježka; hned začne první kolo. */
export function openHedgehog(
  options: {
    readonly storage?: KeyValueStorage;
    readonly seed?: number;
    readonly rudy?: HedgehogRudy;
    readonly lineMs?: number;
    readonly audioUnlocked?: boolean;
    /** Společná mapa profilu (#193, #217); bez ní jen v paměti. */
    readonly mapProgress?: MapProgressStore;
  } = {},
): TestHedgehog {
  const timers = new FakeTimers();
  const voice = new FakeVoice(timers, options.lineMs);
  voice.unlocked = options.audioUnlocked ?? true;
  const sounds = new FakeSounds();
  const changes: Array<HedgehogChange & { readonly atMs: number }> = [];
  const session = createHedgehogSession({
    storage: options.storage,
    random: seededRandom(options.seed),
    voice,
    sounds,
    timers,
    rudy: options.rudy,
    mapProgress: options.mapProgress,
    onChange: (change) => changes.push({ ...change, atMs: timers.now }),
  });
  session.start();
  return { session, timers, voice, sounds, changes };
}

/** Indexy jablek, která leží v košíku. */
export function applesInBasket(test: TestHedgehog): number[] {
  return test.session.apples().flatMap((state, index) => (state === 'basket' ? [index] : []));
}

/** Dítě dotáhne jedno jablko z košíku k ježkovi a pustí ho v cílové ploše. */
export function feedOne(test: TestHedgehog): void {
  const apple = applesInBasket(test)[0];
  if (apple === undefined) {
    throw new Error('košík je prázdný');
  }
  test.session.touch();
  test.session.grab(apple);
  test.session.release(apple, true);
}

/** Posouvá čas po 10 ms, dokud nenastane `done`. */
export function waitUntil(test: TestHedgehog, done: () => boolean, limitMs = 30_000): void {
  for (let elapsed = 0; elapsed <= limitMs; elapsed += 10) {
    if (done()) {
      return;
    }
    test.timers.advance(10);
  }
  throw new Error('nenastalo včas');
}

/** Kolik kol už začalo (včetně prvního). */
export function roundsStarted(test: TestHedgehog): number {
  return test.changes.filter((change) => change.kind === 'roundStarted').length;
}

/** Dítě dá ježkovi všechna jablka, která chce, a počká na další kolo (nebo oslavu). */
export function finishRound(test: TestHedgehog): void {
  const before = roundsStarted(test);
  const starsBefore = test.session.starCount();
  while (test.session.fed() < test.session.wish()) {
    feedOne(test);
  }
  waitUntil(
    test,
    () =>
      roundsStarted(test) > before ||
      test.session.phase() === 'celebrating' ||
      test.session.starCount() < starsBefore,
  );
}
