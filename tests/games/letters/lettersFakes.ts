import { createLettersSession } from '../../../src/games/letters/logic/lettersSession';
import type {
  LettersChange,
  LettersRudy,
  LettersRudyEvents,
  LettersSession,
  LettersSoundName,
  TapOutcome,
} from '../../../src/games/letters/logic/lettersSession';
import type { LettersLineId } from '../../../src/games/letters/logic/lettersLines';
import type { Letter } from '../../../src/games/letters/logic/letterSet';
import type { MapProgressStore } from '../../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';

/**
 * Pomůcky pro testy Písmenek (#214): falešné hodiny, hlas, tóny
 * a úložiště, náhoda s pevným seedem, aby testy dopadly pokaždé stejně.
 *
 * Dotyky jdou do sezení jako `pointerDown(prst, cíl)` a `pointerUp(prst)`.
 * Ťuknutí se vyhodnotí hned při dotyku (okamžitá odezva). Kterou plochu
 * prst trefil, rozhoduje scéna podle rozložení (`lettersLayout.test.ts`).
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
 * Hlas hry. Každá věta dohraje za `lineMs`. Dokud Safari nepovolí zvuk
 * (`unlocked = false`), věta nezazní a `play` vrátí `false`. Věta ze
 * `broken` se nenačte: `play` vrátí `true`, ale hned (za 0 ms) ohlásí
 * konec, jako skutečný přehrávač po chybě stahování.
 *
 * Hlídá překryv: když hra spustí větu, zatímco jiná ještě zní a nikdo ji
 * nezastavil, zapíše se do `overlaps`.
 */
export class FakeVoice {
  /** Věty, které opravdu zazněly, s časem začátku. */
  readonly played: Array<{ line: LettersLineId; atMs: number }> = [];
  /** Věty, které hra chtěla přehrát, ale zvuk byl zamčený. */
  readonly blocked: LettersLineId[] = [];
  /** Věty, které hra chtěla přehrát, ale nahrávka se nenačetla. */
  readonly failed: LettersLineId[] = [];
  /** Dvojice vět, které by zněly přes sebe. */
  readonly overlaps: Array<{ playing: LettersLineId; started: LettersLineId; atMs: number }> = [];
  readonly broken = new Set<LettersLineId>();
  unlocked = true;
  stopped = 0;
  private sounding: { line: LettersLineId; token: number } | null = null;
  private token = 0;

  constructor(
    private readonly timers: FakeTimers,
    private readonly lineMs = 500,
  ) {}

  readonly play = (line: LettersLineId, onEnded: () => void): boolean => {
    if (!this.unlocked) {
      this.blocked.push(line);
      return false;
    }
    if (this.broken.has(line)) {
      this.failed.push(line);
      this.timers.after(0, onEnded);
      return true;
    }
    if (this.sounding !== null) {
      this.overlaps.push({ playing: this.sounding.line, started: line, atMs: this.timers.now });
    }
    this.token += 1;
    const token = this.token;
    this.sounding = { line, token };
    this.played.push({ line, atMs: this.timers.now });
    this.timers.after(this.lineMs, () => {
      if (this.sounding?.token === token) {
        this.sounding = null;
      }
      onEnded();
    });
    return true;
  };

  readonly stop = (): void => {
    this.stopped += 1;
    this.sounding = null;
  };

  /** Zní právě nějaká věta? */
  isSounding(): boolean {
    return this.sounding !== null;
  }

  lines(): LettersLineId[] {
    return this.played.map((entry) => entry.line);
  }

  /** Věty od indexu `from` (pro „co zaznělo po ťuknutí“). */
  linesSince(from: number): LettersLineId[] {
    return this.lines().slice(from);
  }

  /** Všechny pokusy o přehrání (zazněly, zamčený zvuk, nenačtená nahrávka). */
  attempts(): number {
    return this.played.length + this.blocked.length + this.failed.length;
  }
}

export class FakeSounds {
  readonly played: Array<{ name: LettersSoundName; atMs: number }> = [];

  constructor(private readonly timers: FakeTimers) {}

  readonly play = (name: LettersSoundName): void => {
    this.played.push({ name, atMs: this.timers.now });
  };

  readonly stopAll = (): void => undefined;

  names(): LettersSoundName[] {
    return this.played.map((entry) => entry.name);
  }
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
export class FakeRudy implements LettersRudy {
  requested = 0;
  prepared = 0;
  stopped = 0;
  private waiting: LettersRudyEvents | null = null;
  private shown: LettersRudyEvents | null = null;

  readonly celebrate = (events: LettersRudyEvents): void => {
    this.requested += 1;
    this.waiting = events;
  };

  readonly prepare = (): void => {
    this.prepared += 1;
  };

  readonly stop = (): void => {
    this.stopped += 1;
    this.waiting = null;
    this.shown = null;
  };

  isShown(): boolean {
    return this.shown !== null;
  }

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

export interface TestLetters {
  readonly session: LettersSession;
  readonly timers: FakeTimers;
  readonly voice: FakeVoice;
  readonly sounds: FakeSounds;
  /** Změny s časem, kdy nastaly. */
  readonly changes: Array<LettersChange & { readonly atMs: number }>;
}

/** Dítě otevře Písmenka; hned začne první kolo. */
export function openLetters(
  options: {
    readonly storage?: KeyValueStorage;
    readonly seed?: number;
    readonly random?: () => number;
    readonly lineMs?: number;
    readonly audioUnlocked?: boolean;
    /** Panda Rudy po 10. hvězdičce (#217); bez ní oslava začne hned. */
    readonly rudy?: LettersRudy;
    /** Společná mapa profilu (#193, #217); bez ní jen v paměti. */
    readonly mapProgress?: MapProgressStore;
  } = {},
): TestLetters {
  const timers = new FakeTimers();
  const voice = new FakeVoice(timers, options.lineMs);
  voice.unlocked = options.audioUnlocked ?? true;
  const sounds = new FakeSounds(timers);
  const changes: Array<LettersChange & { readonly atMs: number }> = [];
  const session = createLettersSession({
    storage: options.storage,
    random: options.random ?? seededRandom(options.seed),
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

/** Číslo prstu, který se dotkne a hned zvedne (jedno ťuknutí). */
let nextPointer = 100;

/** Dítě ťukne jedním prstem na písmeno `index` (zleva, 0 až 2). */
export function tapLetter(test: TestLetters, index: number): TapOutcome {
  nextPointer += 1;
  const pointer = nextPointer;
  const outcome = test.session.pointerDown(pointer, { kind: 'letter', index });
  test.session.pointerUp(pointer);
  return outcome;
}

/** Dítě ťukne jedním prstem na reproduktor. */
export function tapSpeaker(test: TestLetters): TapOutcome {
  nextPointer += 1;
  const pointer = nextPointer;
  const outcome = test.session.pointerDown(pointer, { kind: 'speaker' });
  test.session.pointerUp(pointer);
  return outcome;
}

/** Kde mezi písmeny kola je hledané písmeno. */
export function targetIndex(test: TestLetters): number {
  const index = test.session.choices().indexOf(test.session.target());
  if (index < 0) {
    throw new Error('hledané písmeno mezi písmeny kola chybí');
  }
  return index;
}

/** Indexy písmen kola, která nejsou hledaná. */
export function wrongIndexes(test: TestLetters): number[] {
  const target = test.session.target();
  return test.session.choices().flatMap((letter, index) => (letter === target ? [] : [index]));
}

/** Kolik kol už začalo (včetně prvního). */
export function roundsStarted(test: TestLetters): number {
  return test.changes.filter((change) => change.kind === 'roundStarted').length;
}

/** Posouvá čas po 10 ms, dokud nenastane `done`. */
export function waitUntil(test: TestLetters, done: () => boolean, limitMs = 30_000): void {
  for (let elapsed = 0; elapsed <= limitMs; elapsed += 10) {
    if (done()) {
      return;
    }
    test.timers.advance(10);
  }
  throw new Error('nenastalo včas');
}

/** Dítě ťukne na správné písmeno a počká na další kolo (i přes konfety). */
export function solveRound(test: TestLetters): void {
  const before = roundsStarted(test);
  tapLetter(test, targetIndex(test));
  waitUntil(test, () => roundsStarted(test) > before);
}

/** Hledaná písmena kol v pořadí, jak přišla. */
export function targetsSoFar(test: TestLetters): Letter[] {
  return test.changes.flatMap((change) => (change.kind === 'roundStarted' ? [change.target] : []));
}
