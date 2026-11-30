import { createBusSession } from '../../../src/games/bus/logic/busSession';
import type {
  BusChange,
  BusRudy,
  BusRudyEvents,
  BusSession,
  BusSoundName,
} from '../../../src/games/bus/logic/busSession';
import { passengersAfter } from '../../../src/games/bus/logic/busStops';
import type { BusStop } from '../../../src/games/bus/logic/busStops';
import type { KeyRewards } from '../../../src/shared/logic/keyRewards';
import type { MapProgressStore } from '../../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';

/**
 * Pomůcky pro testy Autobusu (#202): falešné hodiny, zvuky, úložiště,
 * Rudy a náhoda s pevným seedem, aby testy dopadly pokaždé stejně.
 */

/** Generátor náhodných čísel [0, 1) s pevným seedem (mulberry32). */
export function seededRandom(seed = 20261129): () => number {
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

  get count(): number {
    return this.pending.size;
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

export class FakeSounds {
  readonly played: BusSoundName[] = [];
  stopped = 0;

  readonly play = (name: BusSoundName): void => {
    this.played.push(name);
  };

  readonly stopAll = (): void => {
    this.stopped += 1;
  };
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
export class FakeRudy implements BusRudy {
  requested = 0;
  prepared = 0;
  stopped = 0;
  private waiting: BusRudyEvents | null = null;
  private shown: BusRudyEvents | null = null;

  readonly celebrate = (events: BusRudyEvents): void => {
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

/** Kolečko nastavení na stránce: test ho „podrží“ (`hold`), hra se odpojí při odchodu. */
export class FakeGear {
  private open: (() => void) | null = null;
  detached = 0;

  readonly attach = (open: () => void): (() => void) => {
    this.open = open;
    return () => {
      this.detached += 1;
      this.open = null;
    };
  };

  /** Rodič podržel kolečko 1 s. */
  hold(): void {
    this.open?.();
  }
}

export interface TestBus {
  readonly session: BusSession;
  readonly timers: FakeTimers;
  readonly sounds: FakeSounds;
  readonly changes: BusChange[];
  readonly gear: FakeGear;
}

/** Dítě otevře Autobus; autobus hned vyrazí na první zastávku. */
export function openBus(
  options: {
    readonly storage?: KeyValueStorage;
    readonly seed?: number;
    readonly rudy?: BusRudy;
    readonly today?: () => Date;
    readonly keyRewards?: KeyRewards;
    readonly mapProgress?: MapProgressStore;
  } = {},
): TestBus {
  const timers = new FakeTimers();
  const gear = new FakeGear();
  const sounds = new FakeSounds();
  const changes: BusChange[] = [];
  const session = createBusSession({
    storage: options.storage,
    random: seededRandom(options.seed),
    sounds,
    timers,
    rudy: options.rudy,
    today: options.today,
    keyRewards: options.keyRewards,
    mapProgress: options.mapProgress,
    attachSettingsGear: gear.attach,
    onChange: (change) => changes.push(change),
  });
  session.start();
  return { session, timers, sounds, changes, gear };
}

/** Popis zastávky v hlášce testu: „5 −2 +1“ (kolik přijelo, vystoupilo, nastoupilo). */
export function labelOf(stop: BusStop): string {
  return `${stop.before} −${stop.off} +${stop.on}`;
}

/** Kolik lidí jede dál: správná odpověď rozehrané zastávky. */
export function rightAnswer(test: TestBus): number {
  return passengersAfter(test.session.stop());
}

/** Číslo, které správné není. */
export function wrongAnswer(test: TestBus): number {
  return rightAnswer(test) === 0 ? 1 : 0;
}

/** Počká, až lidé dovystupují a donastupují, zavřou se dveře a ožije číselník. */
export function waitForKeypad(test: TestBus): void {
  for (let step = 0; step < 200 && !test.session.countingDone(); step += 1) {
    test.timers.advance(100);
  }
}

/** Dítě počká na číselník, odpoví správně a počká, až autobus přijede na další zastávku. */
export function solveStop(test: TestBus): void {
  waitForKeypad(test);
  test.session.answer(rightAnswer(test));
  for (let step = 0; step < 400 && test.session.phase() !== 'arriving'; step += 1) {
    test.timers.advance(100);
  }
}
