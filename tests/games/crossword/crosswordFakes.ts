import { createCrosswordSession } from '../../../src/games/crossword/logic/crosswordSession';
import type {
  CrosswordChange,
  CrosswordRudy,
  CrosswordRudyEvents,
  CrosswordSession,
  CrosswordSoundName,
  TapOutcome,
} from '../../../src/games/crossword/logic/crosswordSession';
import type { CrosswordLineId } from '../../../src/games/crossword/logic/crosswordLines';
import type { MapProgressStore } from '../../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';
import type { Language } from '../../../src/shared/texts/languages';

/**
 * Pomůcky pro testy Křížovky (#220): falešné hodiny, hlas, tóny
 * a úložiště, náhoda s pevným seedem, aby testy dopadly pokaždé stejně.
 * Stejný tvar jako pomůcky Písmenek (#214).
 *
 * Dotyky jdou do sezení jako `pointerDown(prst, cíl)` a `pointerUp(prst)`.
 * Ťuknutí se vyhodnotí hned při dotyku (okamžitá odezva). Kterou plochu
 * prst trefil (dlaždice písmene, velký obrázek slova, jinam), rozhoduje
 * scéna podle rozložení (`crosswordLayout.test.ts`).
 */

/** Generátor náhodných čísel [0, 1) s pevným seedem (mulberry32). */
export function seededRandom(seed = 20261211): () => number {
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
  readonly played: Array<{ line: CrosswordLineId; atMs: number }> = [];
  /** Věty, které hra chtěla přehrát, ale zvuk byl zamčený. */
  readonly blocked: CrosswordLineId[] = [];
  /** Věty, které hra chtěla přehrát, ale nahrávka se nenačetla. */
  readonly failed: CrosswordLineId[] = [];
  /** Dvojice vět, které by zněly přes sebe. */
  readonly overlaps: Array<{ playing: CrosswordLineId; started: CrosswordLineId; atMs: number }> =
    [];
  readonly broken = new Set<CrosswordLineId>();
  unlocked = true;
  stopped = 0;
  private sounding: { line: CrosswordLineId; token: number } | null = null;
  private token = 0;

  constructor(
    private readonly timers: FakeTimers,
    private readonly lineMs = 500,
  ) {}

  readonly play = (line: CrosswordLineId, onEnded: () => void): boolean => {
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

  lines(): CrosswordLineId[] {
    return this.played.map((entry) => entry.line);
  }

  /** Věty od indexu `from` (pro „co zaznělo po ťuknutí“). */
  linesSince(from: number): CrosswordLineId[] {
    return this.lines().slice(from);
  }

  /** Všechny pokusy o přehrání (zazněly, zamčený zvuk, nenačtená nahrávka). */
  attempts(): number {
    return this.played.length + this.blocked.length + this.failed.length;
  }
}

export class FakeSounds {
  readonly played: Array<{ name: CrosswordSoundName; atMs: number }> = [];

  constructor(private readonly timers: FakeTimers) {}

  readonly play = (name: CrosswordSoundName): void => {
    this.played.push({ name, atMs: this.timers.now });
  };

  readonly stopAll = (): void => undefined;

  names(): CrosswordSoundName[] {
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
export class FakeRudy implements CrosswordRudy {
  requested = 0;
  prepared = 0;
  stopped = 0;
  private waiting: CrosswordRudyEvents | null = null;
  private shown: CrosswordRudyEvents | null = null;

  readonly celebrate = (events: CrosswordRudyEvents): void => {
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

export interface TestCrossword {
  readonly session: CrosswordSession;
  readonly timers: FakeTimers;
  readonly voice: FakeVoice;
  readonly sounds: FakeSounds;
  /** Změny s časem, kdy nastaly. */
  readonly changes: Array<CrosswordChange & { readonly atMs: number }>;
}

/** Dítě otevře Křížovku v jazyce `language` (výchozí čeština); hned začne 1. řádek. */
export function openCrossword(
  options: {
    readonly language?: Language;
    readonly storage?: KeyValueStorage;
    readonly seed?: number;
    readonly random?: () => number;
    readonly lineMs?: number;
    readonly audioUnlocked?: boolean;
    /** Panda Rudy po 10. hvězdičce (#217); bez ní oslava začne hned. */
    readonly rudy?: CrosswordRudy;
    /** Společná mapa profilu (#193, #217); bez ní jen v paměti. */
    readonly mapProgress?: MapProgressStore;
  } = {},
): TestCrossword {
  const timers = new FakeTimers();
  const voice = new FakeVoice(timers, options.lineMs);
  voice.unlocked = options.audioUnlocked ?? true;
  const sounds = new FakeSounds(timers);
  const changes: Array<CrosswordChange & { readonly atMs: number }> = [];
  const session = createCrosswordSession({
    language: options.language ?? 'cs',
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

function tapOnce(test: TestCrossword, target: Parameters<CrosswordSession['pointerDown']>[1]) {
  nextPointer += 1;
  const pointer = nextPointer;
  const outcome: TapOutcome = test.session.pointerDown(pointer, target);
  test.session.pointerUp(pointer);
  return outcome;
}

/** Dítě ťukne jedním prstem na dlaždici písmene `index` v nabídce (zleva). */
export function tapTile(test: TestCrossword, index: number): TapOutcome {
  return tapOnce(test, { kind: 'tile', index });
}

/** Dítě ťukne jedním prstem na velký obrázek aktuálního slova. */
export function tapPicture(test: TestCrossword): TapOutcome {
  return tapOnce(test, { kind: 'picture' });
}

/** Dítě ťukne jedním prstem jinam na obrazovku (mimo dlaždice a obrázek). */
export function tapElsewhere(test: TestCrossword): TapOutcome {
  return tapOnce(test, { kind: 'elsewhere' });
}

/** Kde v nabídce je dlaždice s písmenem, které teď políčko potřebuje. */
export function neededTile(test: TestCrossword): number {
  const needed = test.session.needed();
  const index = needed === null ? -1 : test.session.offer().indexOf(needed);
  if (index < 0) {
    throw new Error('potřebné písmeno v nabídce chybí');
  }
  return index;
}

/** Dlaždice v nabídce, které jsou vidět a teď nejsou potřeba (špatné písmeno). */
export function wrongTiles(test: TestCrossword): number[] {
  const needed = test.session.needed();
  const states = test.session.tileStates();
  return test.session
    .offer()
    .flatMap((letter, index) => (letter !== needed && states[index] !== 'gone' ? [index] : []));
}

/** Kolik řádků už začalo (včetně prvního a řádků opakované křížovky). */
export function rowsStarted(test: TestCrossword): number {
  return test.changes.filter((change) => change.kind === 'rowStarted').length;
}

/** Kolikrát začala křížovka s prázdnými políčky (včetně první). */
export function puzzlesStarted(test: TestCrossword): number {
  return test.changes.filter((change) => change.kind === 'puzzleStarted').length;
}

/** Posouvá čas po 10 ms, dokud nenastane `done`. */
export function waitUntil(test: TestCrossword, done: () => boolean, limitMs = 30_000): void {
  for (let elapsed = 0; elapsed <= limitMs; elapsed += 10) {
    if (done()) {
      return;
    }
    test.timers.advance(10);
  }
  throw new Error('nenastalo včas');
}

/** Dítě doplní všechna písmena aktuálního slova bez chyby (na další řádek nečeká). */
export function fillWord(test: TestCrossword): void {
  const row = test.session.row();
  const length = test.session.puzzle().rows[row]?.letters.length ?? 0;
  for (let cell = 0; cell < length; cell += 1) {
    const outcome = tapTile(test, neededTile(test));
    if (outcome !== 'correct') {
      throw new Error(`správné písmeno se nepřijalo (${outcome})`);
    }
  }
}

/**
 * Dítě doplní slovo a počká, až začne další řádek. Po posledním slově
 * počká na obrázek tajenky (další řádek začne až s novou křížovkou).
 */
export function solveWord(test: TestCrossword): void {
  const last = test.session.row() === test.session.puzzle().rows.length - 1;
  const before = rowsStarted(test);
  fillWord(test);
  if (last) {
    waitUntil(test, () => secretPictureShown(test));
  } else {
    waitUntil(test, () => rowsStarted(test) > before);
  }
}

/** Ukázal se obrázek tajenky (dort) od posledního začátku křížovky? */
export function secretPictureShown(test: TestCrossword): boolean {
  let started = 0;
  test.changes.forEach((change, index) => {
    if (change.kind === 'puzzleStarted') {
      started = index;
    }
  });
  return test.changes.slice(started).some((change) => change.kind === 'secretPictureShown');
}

/** Dítě vyřeší celou křížovku a počká, až začne znovu s prázdnými políčky. */
export function solvePuzzle(test: TestCrossword): void {
  const before = puzzlesStarted(test);
  for (let row = 0; row < test.session.puzzle().rows.length; row += 1) {
    solveWord(test);
  }
  waitUntil(test, () => puzzlesStarted(test) > before);
}

/** Všechna políčka křížovky jsou prázdná. */
export function allEmpty(test: TestCrossword): boolean {
  return test.session.filled().every((row) => row.every((cell) => cell === null));
}
