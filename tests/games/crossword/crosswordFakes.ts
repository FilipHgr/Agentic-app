import { expect } from 'vitest';

import { createCrosswordSession } from '../../../src/games/crossword/logic/crosswordSession';
import type {
  CrosswordChange,
  CrosswordRecognizer,
  CrosswordRudy,
  CrosswordRudyEvents,
  CrosswordSession,
  CrosswordSoundName,
  TouchOutcome,
} from '../../../src/games/crossword/logic/crosswordSession';
import type { CrosswordLineId } from '../../../src/games/crossword/logic/crosswordLines';
import { puzzleLetters } from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordLetter } from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { Stroke, StrokePoint } from '../../../src/shared/logic/strokes';
import { RECOGNITION_DELAY_MS } from '../../../src/shared/logic/writingBox';
import type { MapProgressStore } from '../../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';
import type { Language } from '../../../src/shared/texts/languages';

/**
 * Pomůcky pro testy Křížovky (#220, #222): falešné hodiny, hlas, tóny,
 * úložiště a rozpoznávání písmen, aby testy dopadly pokaždé stejně. Stejný tvar jako pomůcky Písmenek (#214).
 *
 * Dotyky jdou do sezení jako `pointerDown(prst, cíl)`, `pointerMove(prst,
 * bod)` a `pointerUp(prst)`. Kde prst začal (plocha na psaní, velký
 * obrázek slova, jinam: domeček a hvězdičky), rozhoduje scéna podle
 * rozložení (`touchTargetAt`, `crosswordLayout.test.ts`). Body tahu jsou
 * v CSS px.
 *
 * Psaní (#222): testy hry nezávisí na skutečném rozpoznávání. Hra dostane
 * `FakeRecognizer`, kterému test řekne, co dítě „napsalo“ (`written`):
 * zápis se přijme, když `written` je potřebné písmeno. Skutečné
 * rozpoznávání měří pomalé testy `letterRecognition.slow.test.ts`.
 */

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

/**
 * Rozpoznávání písmen pro testy. `written` je písmeno, které dítě právě
 * píše (`null` = čmáranice, nic nepřipomíná). `loaded = false` znamená, že
 * se vzory nenačetly (hra dostane `null`), `broken = true`, že rozpoznávání
 * spadne s výjimkou. `strokeCounts` je nejčastější počet tahů písmene ve
 * vzorech (výchozí 1).
 */
export class FakeRecognizer implements CrosswordRecognizer {
  written: CrosswordLetter | null = null;
  loaded = true;
  broken = false;
  readonly strokeCounts = new Map<CrosswordLetter, number>();
  /** Každé porovnání zápisu s potřebným písmenem. */
  readonly calls: Array<{ strokes: readonly Stroke[]; needed: CrosswordLetter }> = [];

  readonly accepts = (strokes: readonly Stroke[], needed: CrosswordLetter): boolean => {
    this.calls.push({ strokes: strokes.map((stroke) => [...stroke]), needed });
    if (this.broken) {
      throw new Error('vzory písmen jsou poškozené');
    }
    return this.written === needed;
  };

  readonly usualStrokeCount = (letter: CrosswordLetter): number => {
    if (this.broken) {
      throw new Error('vzory písmen jsou poškozené');
    }
    return this.strokeCounts.get(letter) ?? 1;
  };
}

/** Kolečko nastavení na stránce (#228): test ho „podrží“ (`hold`), hra se odpojí při odchodu. */
export class FakeGear {
  private open: (() => void) | null = null;
  attached = 0;
  detached = 0;

  readonly attach = (open: () => void): (() => void) => {
    this.attached += 1;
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

export interface TestCrossword {
  readonly session: CrosswordSession;
  /** Kolečko nastavení na stránce (#228). */
  readonly gear: FakeGear;
  readonly timers: FakeTimers;
  readonly voice: FakeVoice;
  readonly sounds: FakeSounds;
  readonly recognizer: FakeRecognizer;
  /** Změny s časem, kdy nastaly. */
  readonly changes: Array<CrosswordChange & { readonly atMs: number }>;
}

/** Dítě otevře Křížovku v jazyce `language` (výchozí čeština); hned začne 1. řádek. */
export function openCrossword(
  options: {
    readonly language?: Language;
    readonly storage?: KeyValueStorage;
    readonly lineMs?: number;
    readonly audioUnlocked?: boolean;
    /** Panda Rudy po 10. hvězdičce (#217); bez ní oslava začne hned. */
    readonly rudy?: CrosswordRudy;
    /** Společná mapa profilu (#193, #217); bez ní jen v paměti. */
    readonly mapProgress?: MapProgressStore;
    /** Rozpoznávání písmen; výchozí je nové `FakeRecognizer`. */
    readonly recognizer?: FakeRecognizer;
  } = {},
): TestCrossword {
  const timers = new FakeTimers();
  const voice = new FakeVoice(timers, options.lineMs);
  voice.unlocked = options.audioUnlocked ?? true;
  const sounds = new FakeSounds(timers);
  const recognizer = options.recognizer ?? new FakeRecognizer();
  const gear = new FakeGear();
  const changes: Array<CrosswordChange & { readonly atMs: number }> = [];
  const session = createCrosswordSession({
    language: options.language ?? 'cs',
    storage: options.storage,
    voice,
    sounds,
    timers,
    rudy: options.rudy,
    mapProgress: options.mapProgress,
    recognizer: () => (recognizer.loaded ? recognizer : null),
    attachSettingsGear: gear.attach,
    onChange: (change) => changes.push({ ...change, atMs: timers.now }),
  });
  session.start();
  return { session, gear, timers, voice, sounds, recognizer, changes };
}

/** Číslo prstu pro jeden dotyk (každý dotyk jiným číslem, jako v prohlížeči). */
let nextPointer = 100;

export function newPointer(): number {
  nextPointer += 1;
  return nextPointer;
}

/** Svislá čára 60 px po 10 px, posunutá o `shift` px doprava (každý tah jinde). */
export function lineStroke(shift = 0, length = 60): StrokePoint[] {
  const points: StrokePoint[] = [];
  for (let y = 0; y <= length; y += Math.min(10, length)) {
    points.push({ x: 200 + shift, y: 150 + y });
  }
  if (points.at(-1)?.y !== 150 + length) {
    points.push({ x: 200 + shift, y: 150 + length });
  }
  return points;
}

/**
 * Jeden tah prstem po bodech `points`, začne na ploše na psaní. Vrátí, jak
 * hra dotyk přijala (`writing`, když se píše).
 */
export function drawStroke(
  test: TestCrossword,
  points: readonly StrokePoint[] = lineStroke(),
  pointer = newPointer(),
): TouchOutcome {
  const [first, ...rest] = points;
  if (first === undefined) {
    throw new Error('tah bez bodů');
  }
  const outcome = test.session.pointerDown(pointer, { kind: 'writing', at: first });
  for (const point of rest) {
    test.session.pointerMove(pointer, point);
  }
  test.session.pointerUp(pointer);
  return outcome;
}

/** Jak hra zápis vyhodnotila: přijala písmeno, nepřijala, nebo nic. */
export type WriteResult = 'accepted' | 'rejected' | 'nothing';

/** Co se stalo se zápisem od změny `from` (přijetí, nepřijetí, nic). */
export function resultSince(test: TestCrossword, from: number): WriteResult {
  const since = test.changes.slice(from);
  if (since.some((change) => change.kind === 'letterPlaced')) {
    return 'accepted';
  }
  if (since.some((change) => change.kind === 'writingRejected')) {
    return 'rejected';
  }
  return 'nothing';
}

/**
 * Dítě napíše písmeno `letter` (`null` = čmáranice) `strokes` tahy
 * a počká 1 s, než se zápis vyhodnotí. Vrátí, jak ho hra vyhodnotila.
 */
export function writeLetter(
  test: TestCrossword,
  letter: CrosswordLetter | null,
  strokes = 1,
): WriteResult {
  const from = test.changes.length;
  test.recognizer.written = letter;
  for (let stroke = 0; stroke < strokes; stroke += 1) {
    drawStroke(test, lineStroke(stroke * 20));
  }
  test.timers.advance(RECOGNITION_DELAY_MS);
  return resultSince(test, from);
}

/** Dítě napíše písmeno, které zvýrazněné políčko potřebuje. */
export function writeNeeded(test: TestCrossword): WriteResult {
  const needed = test.session.needed();
  if (needed === null) {
    throw new Error('žádné políčko nečeká na písmeno');
  }
  return writeLetter(test, needed);
}

/** Písmeno křížovky, které teď není potřeba (dítě napíše špatné písmeno). */
export function wrongLetter(test: TestCrossword): CrosswordLetter {
  const needed = test.session.needed();
  const wrong = puzzleLetters(test.session.puzzle()).find((letter) => letter !== needed);
  if (wrong === undefined) {
    throw new Error('křížovka nemá jiné písmeno');
  }
  return wrong;
}

/** Dítě napíše špatné písmeno. */
export function writeWrong(test: TestCrossword): WriteResult {
  return writeLetter(test, wrongLetter(test));
}

/** Dítě ťukne jedním prstem na velký obrázek aktuálního slova. */
export function tapPicture(test: TestCrossword): TouchOutcome {
  const pointer = newPointer();
  const outcome = test.session.pointerDown(pointer, { kind: 'picture' });
  test.session.pointerUp(pointer);
  return outcome;
}

/** Dítě ťukne jedním prstem mimo plochu na psaní a obrázek (domeček, hvězdičky). */
export function tapElsewhere(test: TestCrossword): TouchOutcome {
  const pointer = newPointer();
  const outcome = test.session.pointerDown(pointer, { kind: 'elsewhere' });
  test.session.pointerUp(pointer);
  return outcome;
}

/** Nepřijaté zápisy od otevření hry. */
export function rejections(test: TestCrossword): number {
  return test.changes.filter((change) => change.kind === 'writingRejected').length;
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

/** Dítě dopíše zbývající písmena aktuálního slova bez chyby (na další řádek nečeká). */
export function fillWord(test: TestCrossword): void {
  const row = test.session.row();
  const length = test.session.puzzle().rows[row]?.letters.length ?? 0;
  // Od zvýrazněného políčka: část slova už může být napsaná.
  for (let cell = test.session.cell(); cell < length; cell += 1) {
    const result = writeNeeded(test);
    if (result !== 'accepted') {
      throw new Error(`správné písmeno se nepřijalo (${result})`);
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

/**
 * Dítě zkusí všechno, co jde: tah na ploše na psaní, ťuknutí na plochu na
 * psaní, na obrázek a jinam. Každý dotyk musí být bez účinku a nic se
 * nesmí kreslit.
 */
export function touchEverything(test: TestCrossword, label: string): void {
  expect(drawStroke(test), `${label}, tah`).toBe('ignored');
  expect(drawStroke(test, [{ x: 300, y: 200 }]), `${label}, ťuknutí na plochu`).toBe('ignored');
  expect(test.session.ink(), `${label}: nic se nekreslí`).toEqual([]);
  expect(tapPicture(test), `${label}, obrázek`).toBe('ignored');
  expect(tapElsewhere(test), `${label}, jinam`).toBe('ignored');
}
