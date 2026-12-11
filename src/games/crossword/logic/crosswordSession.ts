/**
 * Sezení hry Křížovka (#220, #222), bez Phaseru: řádky a políčka
 * křížovky, psaní písmene prstem, diktování hlasem, tajenka, hvězdičky,
 * oslava s Rudym a kartou mapy (#217) a uložení postupu. Scéna jen
 * kreslí, co sezení ohlásí (`onChange`), a předává dotyky: kterou plochu
 * prst trefil, rozhoduje scéna podle rozložení (`touchTargetAt`).
 *
 * Řádek (AC2, AC3): hra vede shora dolů a políčko po políčku zleva
 * doprava. Na začátku řádku hlas řekne slovo a název písmene prvního
 * políčka (při otevření hry nejdřív úvodní větu). Po správném písmenu
 * řekne další potřebné písmeno, po posledním znovu celé slovo; hvězdička
 * se připíše a uloží hned, další řádek začne, až slovo dozní.
 *
 * Psaní (#222 AC2): tah, který začne na ploše na psaní, je hned vidět
 * (`ink`). 1 s po zvednutí prstu po posledním tahu se zápis vyhodnotí
 * a patří vždy do zvýrazněného políčka. Nepřijatý zápis s méně tahy, než
 * má potřebné písmeno obvykle, čeká na další tah ještě do 3 s od zvednutí
 * prstu. Tah kratší než 10 px (ťuknutí) se nepočítá.
 *
 * Nepřijatý zápis (#222 AC5): nic se nebere, hlas znovu řekne potřebné
 * písmeno (ne napsané, rozpoznání se může splést). Po 2 nepřijatých
 * zápisech v políčku se ukáže obrys písmene na obtažení, po 4 se přijme
 * jakýkoli další zápis. Když se vzory rozpoznávání nenačtou nebo
 * rozpoznávání spadne, přijme se jakýkoli zápis (#222 AC7).
 *
 * Nečinnost (AC3): 10 s bez dotyku po dozněném hlasu hlas jednou zopakuje
 * slovo a písmeno, v jednom políčku nejvýš jednou (jako Ježek, #213).
 * Tah i ťuknutí na obrázek odpočet zastaví, rozběhne se až po hlasu.
 *
 * Tajenka (AC5): po 4. slově hlas nadiktuje tajenku po písmenech a řekne
 * celé slovo, ukáže se obrázek tajenky. Po 3 s nebo ťuknutí začne další
 * křížovka jazyka, po poslední znovu první (#225 AC3). Která je na řadě,
 * se uloží hned po vyluštění (po posledním písmenu 4. slova) a uložený
 * stav rozdělané křížovky se smaže, takže po znovuotevření hra začne další
 * křížovkou od začátku (#225 AC4, #227 AC3). Po 10. hvězdičce Rudy,
 * melodie s konfetami a karta s mapou; když 10. hvězdička padne na
 * poslední slovo, přijdou až po tajence a další křížovka až po nich.
 *
 * Rozdělaná křížovka (#227): po každém přijatém písmenu, při odchodu
 * a při schování nebo zavření stránky (`suspend`) se uloží hotové řádky
 * a písmena rozdělaného řádku. Po znovuotevření hra pokračuje ve stejné
 * křížovce u políčka, které čeká na další písmeno; hlas řekne slovo
 * a písmeno bez úvodní věty, jako by řádek pokračoval. Rozepsaný tah
 * a počítadla nepřijatých zápisů se neukládají, políčko začne bez obrysu.
 *
 * Nastavení pro rodiče (#228): podržení kolečka 1 s otevře výběr
 * křížovky, samo se neotevře nikdy. Při otevřeném nastavení hra stojí:
 * hlas mlčí, rozepsaný zápis se zahodí, Rudy a karta s mapou zmizí
 * a dotyky se nepočítají. Jiná vybraná křížovka začne od začátku (uloží
 * se jako křížovka na řadě a rozdělaný stav se smaže), po jejím vyluštění
 * přijde další v pořadí. Stejná křížovka nebo zavření bez výběru nechá
 * hru, kde byla: políčko dostane znovu diktát, hotové slovo nebo tajenka
 * pokračují dál. Přerušená oslava plné řady přijde znovu od začátku.
 *
 * Okrajové případy (AC6, #222 AC6, AC7): dotyk mimo čekání na písmeno nic
 * nedělá ani nekreslí, při víc prstech naráz se počítá jen první, začátek
 * psaní hlas nepřeruší, vyhodnocení zápisu ano. Rozepsaný zápis se při
 * odchodu ze hry zahodí.
 * Zamčený zvuk ani nenačtená nahrávka hru nezastaví; diktát, který
 * nezazněl, zazní po dotyku nebo po odemčení zvuku (#216).
 */

import { CELEBRATION_TO_MAP_MS, createMapCardFlow } from '../../../shared/logic/mapCardFlow';
import type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';
import type { MapMove, MapProgress, MapProgressStore } from '../../../shared/logic/progressMap';
import { createStarProgress, starsAfterTap } from '../../../shared/logic/stars';
import type { StarProgress } from '../../../shared/logic/stars';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import { openMapProgress } from '../../../shared/storage/mapProgressStorage';
import type { Stroke, StrokePoint } from '../../../shared/logic/strokes';
import { INCOMPLETE_WAIT_MS, RECOGNITION_DELAY_MS } from '../../../shared/logic/writingBox';
import type { Language } from '../../../shared/texts/languages';
import {
  clearResume,
  loadProgress,
  loadPuzzleIndex,
  loadResume,
  saveProgress,
  savePuzzleIndex,
  saveResume,
} from '../storage/progressStorage';
import { letterLine, wordLine } from './crosswordLines';
import type { CrosswordLineId } from './crosswordLines';
import { nextPuzzleIndex } from './crosswordOrder';
import { crosswordFor, crosswordsFor } from './crosswordPuzzle';
import type { CrosswordLetter, CrosswordPuzzle, CrosswordRow } from './crosswordPuzzle';
import type { CrosswordSoundName } from './crosswordSounds';

export type { CrosswordSoundName } from './crosswordSounds';
export type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';

/** Po kolika ms bez dotyku hlas sám zopakuje slovo a písmeno (AC3). */
export const IDLE_REPEAT_MS = 10_000;
/** Jak dlouho je vidět obrázek tajenky, než začne další křížovka (AC5, #225 AC3). */
export const SECRET_HOLD_MS = 3000;
/** Pauza po dozněném slově, než začne další řádek nebo tajenka. */
export const WORD_PAUSE_MS = 400;
/** Když slovo nezaznělo (zamčený zvuk), další řádek začne za tuto dobu. */
export const SILENT_WORD_MS = 1200;
/** Pojistka: další řádek začne nejpozději za tuto dobu po posledním písmenu. */
export const WORD_LATEST_MS = 5000;
/** Písmeno tajenky, které nezaznělo, se ukáže na tak dlouho. */
export const SILENT_SECRET_LETTER_MS = 700;
/**
 * Od kolikáté hvězdičky v řadě se dopředu stahuje oslava Rudyho, aby po
 * 10. hvězdičce Rudy nečekal (jako v Písmenkách).
 */
export const PREPARE_CELEBRATION_FROM_STARS = 8;

/** Tah kratší než tolik CSS px (ťuknutí) se nepočítá jako psaní (#222 AC2). */
export const MIN_STROKE_PX = 10;
/** Po tolika nepřijatých zápisech v políčku se ukáže obrys písmene (#222 AC5). */
export const TRACE_HINT_AFTER_REJECTIONS = 2;
/** Po tolika nepřijatých zápisech v políčku se přijme jakýkoli další (#222 AC5). */
export const ACCEPT_ANY_AFTER_REJECTIONS = 4;

/**
 * Co hra právě dělá: čeká na písmeno, dozní hotové slovo, diktuje
 * tajenku, ukazuje obrázek tajenky, slaví (Rudy), konfety s mapou, nebo skončila.
 */
export type CrosswordPhase =
  'waiting' | 'wordDone' | 'secret' | 'secretShown' | 'celebrating' | 'confetti' | 'left';

/**
 * Kde prst začal: na ploše na psaní (bod v CSS px), na velkém obrázku,
 * nebo jinde (domeček, hvězdičky).
 */
export type TouchTarget =
  | { readonly kind: 'writing'; readonly at: StrokePoint }
  | { readonly kind: 'picture' }
  | { readonly kind: 'elsewhere' };

/** Jak hra dotyk přijala: prst píše, zopakoval diktát, začal další křížovku, nebo nic. */
export type TouchOutcome = 'writing' | 'repeated' | 'restarted' | 'ignored';

/** Co se ve hře změnilo; scéna to nakreslí. */
export type CrosswordChange =
  /**
   * Křížovka (`puzzle()`, i jiná než předtím) začala s prázdnými políčky,
   * nebo při otevření hry s písmeny rozdělané křížovky (#227 AC2).
   */
  | { readonly kind: 'puzzleStarted' }
  | { readonly kind: 'rowStarted'; readonly row: number }
  /** Hlas říká slovo aktuálního řádku (velký obrázek se nadechne). */
  | { readonly kind: 'wordSpoken' }
  /** Zápis se přijal: písmeno skočí do políčka, čára `strokes` vybledne. */
  | {
      readonly kind: 'letterPlaced';
      readonly row: number;
      readonly cell: number;
      readonly strokes: readonly Stroke[];
    }
  /** Zápis se nepřijal: tahy `strokes` se zatřesou a vyblednou. */
  | { readonly kind: 'writingRejected'; readonly strokes: readonly Stroke[] }
  /** Po 2 nepřijatých zápisech se v políčku ukáže obrys písmene na obtažení. */
  | {
      readonly kind: 'traceHintShown';
      readonly row: number;
      readonly cell: number;
      readonly letter: CrosswordLetter;
    }
  | { readonly kind: 'wordCompleted'; readonly row: number }
  | { readonly kind: 'starAdded' }
  /** Sloupec tajenky se rozzáří (AC5). */
  | { readonly kind: 'secretStarted' }
  /** Hlas říká písmeno tajenky v řádku `index`. */
  | { readonly kind: 'secretLetterSpoken'; readonly index: number }
  | { readonly kind: 'secretPictureShown' }
  | { readonly kind: 'confettiStarted' }
  /** Hvězdičky doletěly do karty s mapou: řada je prázdná. */
  | { readonly kind: 'confettiEnded' }
  | { readonly kind: 'mapShown' }
  | { readonly kind: 'mapHidden' }
  /** Nastavení přerušilo kartu s mapou: zmizí, hra nepokračuje (#228). */
  | { readonly kind: 'mapStopped' }
  /** Rodič podržel kolečko: nastavení s výběrem křížovky (#228). */
  | { readonly kind: 'settingsOpened' }
  | { readonly kind: 'settingsClosed' };

/**
 * Hlas hry. `play` vrátí `false`, když věta nezazněla (Safari ještě
 * nepovolil zvuk); jinak zavolá `onEnded`, až věta dohraje (i když se
 * nahrávka nenačte). Přerušená věta `onEnded` volat nemusí.
 */
export interface CrosswordVoice {
  play(line: CrosswordLineId, onEnded: () => void): boolean;
  stop(): void;
}

export interface CrosswordSounds {
  play(name: CrosswordSoundName): void;
  stopAll(): void;
}

export interface CrosswordTimers {
  /** Zavolá `callback` za `ms`; vrátí zrušení. */
  after(ms: number, callback: () => void): () => void;
}

/** Co Rudy hře ohlásí: ukázal se, nebo odešel (i když se neukázal). */
export interface CrosswordRudyEvents {
  onOpened(): void;
  onClosed(): void;
}

/** Panda Rudy s oslavou po 10. hvězdičce (#186); nestažený zavolá rovnou `onClosed`. */
export interface CrosswordRudy {
  celebrate(events: CrosswordRudyEvents): void;
  /** Stáhne oslavu dopředu, aby se pak Rudy ukázal hned. */
  prepare(): void;
  /** Čekající Rudy se neukáže a ten, který je vidět, odejde (odchod z hry). */
  stop(): void;
}

/**
 * Rozpoznávání velkých písmen (#222 AC3). Body tahů jsou v CSS px; na
 * velikosti nezáleží.
 */
export interface CrosswordRecognizer {
  /** Přijme zápis jako písmeno `needed`? */
  accepts(strokes: readonly Stroke[], needed: CrosswordLetter): boolean;
  /** Nejčastější počet tahů písmene ve vzorech. */
  usualStrokeCount(letter: CrosswordLetter): number;
}

export interface CrosswordSessionOptions {
  /** Jazyk hry: podle něj křížovky a hlas. */
  readonly language: Language;
  /**
   * Úložiště hry aktivního profilu; bez něj se hvězdičky a křížovka na
   * řadě pamatují jen v paměti.
   */
  readonly storage?: KeyValueStorage | undefined;
  /**
   * Rozpoznávání písmen; vrátí `null`, dokud se vzory nenačtou (pak se
   * přijme jakýkoli zápis). Bez něj se přijme jakýkoli zápis.
   */
  readonly recognizer?: (() => CrosswordRecognizer | null) | undefined;
  readonly voice: CrosswordVoice;
  readonly sounds: CrosswordSounds;
  readonly timers: CrosswordTimers;
  /** Panda Rudy; bez ní oslava začne hned po 10. hvězdičce. */
  readonly rudy?: CrosswordRudy | undefined;
  /** Mapa postupu aktivního profilu, společná všem hrám (#193); bez ní jen v paměti. */
  readonly mapProgress?: MapProgressStore | undefined;
  /**
   * Napojí podržení kolečka nastavení na stránce na otevření nastavení
   * (#228 AC1); vrátí odpojení. Bez něj se nastavení neotevře.
   */
  readonly attachSettingsGear?: ((open: () => void) => () => void) | undefined;
  readonly onChange?: ((change: CrosswordChange) => void) | undefined;
}

export interface CrosswordSession {
  /** Začne křížovku (úvodní věta, pak slovo a písmeno 1. řádku). */
  start(): void;
  /** Křížovka, která se právě luští. */
  puzzle(): CrosswordPuzzle;
  /** Pořadí (od 0) rozdělané nebo právě luštěné křížovky; v nastavení je zvýrazněná (#228 AC2). */
  puzzleIndex(): number;
  /** Je otevřené nastavení (#228)? */
  settingsOpen(): boolean;
  /**
   * Rodič ťukl na kartu křížovky `index` (#228 AC3): nastavení se zavře,
   * jiná křížovka začne od začátku, stejná pokračuje. Číslo mimo seznam
   * nic nevybere.
   */
  choosePuzzle(index: number): void;
  /** Zavření nastavení bez výběru (#228 AC4): hra pokračuje beze změny. */
  closeSettings(): void;
  /** Aktuální (zvýrazněný) řádek od 0. */
  row(): number;
  /** Aktuální (zvýrazněné) políčko v řádku od 0. */
  cell(): number;
  /** Písmena v políčkách po řádcích; prázdné políčko je `null`. */
  filled(): ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>;
  /** Písmeno, které teď potřebuje zvýrazněné políčko; `null`, když žádné. */
  needed(): CrosswordLetter | null;
  /** Tahy rozepsaného zápisu (i ten, který se právě píše), v CSS px. */
  ink(): readonly Stroke[];
  /** Písmeno, jehož obrys je ve zvýrazněném políčku na obtažení; `null`, když žádný. */
  traceHint(): CrosswordLetter | null;
  starCount(): number;
  phase(): CrosswordPhase;
  /** Kde stojí značka na společné mapě profilu (#217). */
  mapProgress(): MapProgress;
  /** Krok, který ukazuje karta s mapou; `null`, když karta není vidět. */
  shownMap(): MapMove | null;
  /** Ťuknutí na kartu s mapou: zavře ji až po doběhnutí animace (#145 AC4). */
  tapMap(): MapTapOutcome;
  /** Prst se dotkl plochy `target`; ťuknutí na obrázek se vyhodnotí hned. */
  pointerDown(pointer: number, target: TouchTarget): TouchOutcome;
  /** Prst se posunul do bodu `at` (CSS px); tah pokračuje kdekoli. */
  pointerMove(pointer: number, at: StrokePoint): void;
  /** Prst se zvedl. */
  pointerUp(pointer: number): void;
  /**
   * Dotyk zrušil systém nebo se jeho zvednutí ztratilo (přepnutí aplikace,
   * gesto systému): prst se uvolní, rozepsaný tah se zahodí, dřív
   * dopsané tahy se vyhodnotí jako po zvednutí prstu.
   */
  pointerCancel(pointer: number): void;
  /**
   * Zvuk se odemkl (Safari ho pustí až po dotyku). Když v políčku ještě
   * nic nezaznělo a hra čeká na písmeno, zazní diktát (při otevření hry
   * s úvodní větou); jinak nic. Smí se volat často.
   */
  audioReady(): void;
  /**
   * Stránka se schovává nebo zavírá (přepnutí aplikace): uloží rozdělanou
   * křížovku (#227 AC1). Hra jinak běží dál.
   */
  suspend(): void;
  /** Odchod z hry: uloží rozdělanou křížovku, zruší naplánované akce a ztiší hlas i zvuky. */
  leave(): void;
}

/**
 * Kam hra pokračuje po oslavě s mapou: další řádek, další křížovka
 * v pořadí, nebo od začátku křížovka vybraná v nastavení (#228).
 */
type AfterCelebration = 'nextRow' | 'newPuzzle' | 'chosenPuzzle';

function emptyGrid(puzzle: CrosswordPuzzle): Array<Array<CrosswordLetter | null>> {
  return puzzle.rows.map((row) => row.letters.map((): CrosswordLetter | null => null));
}

export function createCrosswordSession(options: CrosswordSessionOptions): CrosswordSession {
  const { storage, voice, sounds, timers } = options;
  const puzzleCount = crosswordsFor(options.language).length;
  let puzzleIndex = loadPuzzleIndex(storage, puzzleCount);
  let puzzle = crosswordFor(options.language, puzzleIndex);
  let progress: StarProgress = loadProgress(storage);
  let phase: CrosswordPhase = 'waiting';
  let started = false;
  let rowIndex = 0;
  let cellIndex = 0;
  let filled = emptyGrid(puzzle);
  /** Kde dítě v křížovce skončilo (#227 AC2); použije se jen při otevření hry. */
  let resume = loadResume(storage, puzzle, puzzleIndex);
  /** Nepřijaté zápisy v aktuálním políčku (po 2 obrys, po 4 projde cokoli). */
  let rejectedInCell = 0;
  let traceHint: CrosswordLetter | null = null;

  /** Dopsané tahy rozepsaného zápisu. */
  let strokes: Stroke[] = [];
  /** Tah, který se právě píše, a prst, který ho píše. */
  let currentStroke: StrokePoint[] | null = null;
  let writingPointer: number | null = null;
  /** Naplánované vyhodnocení zápisu (po 1 s, nebo konec čekání na další tah). */
  let cancelEvaluation: (() => void) | null = null;
  /** Nedopsaný zápis už na další tah čeká: příští vyhodnocení ho jen nepřijme. */
  let waitingForStroke = false;
  /** Plná řada hvězdiček čeká na oslavu (po slově, nebo až po tajence). */
  let rowCompleted = false;
  let afterCelebration: AfterCelebration = 'nextRow';

  /** Prsty, které se právě dotýkají obrazovky (počítá se jen první). */
  const pointers = new Set<number>();
  /** Naplánované akce (další řádek, tajenka, nová křížovka, konfety). */
  let pending: Array<() => void> = [];
  let cancelIdle: (() => void) | null = null;

  /** Číslo poslední spuštěné věty; konec starší (přerušené) věty se nepočítá. */
  let lineToken = 0;
  let speaking = false;
  /** Úvodní věta ještě nezazněla a patří před první diktát. */
  let introDue = true;
  /** V aktuálním políčku už nějaká věta opravdu zazněla. */
  let cellVoiced = false;
  /** Zopakoval už hlas v tomto políčku diktát sám (po nečinnosti)? */
  let autoRepeated = false;

  const notify = (change: CrosswordChange): void => options.onChange?.(change);

  const currentRow = (): CrosswordRow | undefined => puzzle.rows[rowIndex];

  const neededLetter = (): CrosswordLetter | null => currentRow()?.letters[cellIndex] ?? null;

  const schedule = (ms: number, callback: () => void): void => {
    pending.push(timers.after(ms, callback));
  };

  const clearPending = (): void => {
    const cancels = pending;
    pending = [];
    for (const cancel of cancels) {
      cancel();
    }
  };

  const stopIdle = (): void => {
    cancelIdle?.();
    cancelIdle = null;
  };

  const stopEvaluation = (): void => {
    cancelEvaluation?.();
    cancelEvaluation = null;
  };

  /** Dítě píše: prst je dole, nebo zápis čeká na vyhodnocení. */
  const writing = (): boolean => writingPointer !== null || strokes.length > 0;

  /** Zahodí rozepsaný zápis (nový řádek, oslava, odchod). */
  const dropWriting = (): void => {
    stopEvaluation();
    strokes = [];
    currentStroke = null;
    writingPointer = null;
    waitingForStroke = false;
  };

  /** Přeruší hlas, který zrovna mluví; jeho konec už nic nespustí. */
  const silence = (): void => {
    lineToken += 1;
    if (speaking) {
      speaking = false;
      voice.stop();
    }
  };

  /**
   * Odpočet nečinnosti od teď: jen když hra čeká na písmeno, v políčku
   * už něco zaznělo, hlas zrovna nemluví, dítě nepíše a v políčku se
   * hlas ještě sám neopakoval.
   */
  const restartIdle = (): void => {
    stopIdle();
    if (phase !== 'waiting' || autoRepeated || !cellVoiced || speaking || writing()) {
      return;
    }
    cancelIdle = timers.after(IDLE_REPEAT_MS, () => {
      cancelIdle = null;
      autoRepeated = true;
      dictate();
    });
  };

  /**
   * Spustí větu (předchozí přeruší); `onEnd` se zavolá, až dohraje.
   * Vrátí `false`, když věta nezazněla (zamčený zvuk).
   */
  const speak = (line: CrosswordLineId, onEnd?: () => void): boolean => {
    silence();
    const token = lineToken;
    speaking = true;
    const played = voice.play(line, () => {
      if (token !== lineToken || phase === 'left') {
        return;
      }
      speaking = false;
      onEnd?.();
      restartIdle();
    });
    if (!played) {
      speaking = false;
      return false;
    }
    cellVoiced = true;
    if (line === 'intro') {
      introDue = false;
    }
    if (line.startsWith('word-') && phase === 'waiting') {
      notify({ kind: 'wordSpoken' });
    }
    return true;
  };

  /** Věty jedna po druhé; když některá nezazní (zamčený zvuk), zbytek se neříká. */
  const speakChain = (lines: readonly CrosswordLineId[]): void => {
    const [first, ...rest] = lines;
    if (first !== undefined) {
      speak(first, () => speakChain(rest));
    }
  };

  /** Slovo aktuálního řádku a název písmene zvýrazněného políčka. */
  function dictate(): void {
    const row = currentRow();
    const needed = neededLetter();
    if (row === undefined || needed === null) {
      return;
    }
    speakChain([wordLine(row.word), letterLine(needed)]);
  }

  /** Diktát, při otevření hry s úvodní větou. */
  const dictateFirst = (): void => {
    const row = currentRow();
    const needed = neededLetter();
    if (!introDue || row === undefined || needed === null) {
      dictate();
      return;
    }
    speakChain(['intro', wordLine(row.word), letterLine(needed)]);
  };

  /** Vybraná křížovka čeká, až doběhne oslava plné řady (#228 AC3). */
  let chosenPuzzlePending = false;

  /** Uloží rozdělanou křížovku; u vyluštěné uložený stav smaže (#227 AC1, AC3). */
  const saveUnfinished = (): void => {
    // Vybraná křížovka čeká na konec oslavy a mřížka je ještě ze staré:
    // ta se ukládat nesmí, vybraná začne od začátku (#228 AC3).
    if (chosenPuzzlePending) {
      return;
    }
    saveResume(storage, puzzle, puzzleIndex, filled);
  };

  const startRow = (row: number, cell = 0): void => {
    clearPending();
    stopIdle();
    rowIndex = row;
    cellIndex = cell;
    rejectedInCell = 0;
    traceHint = null;
    autoRepeated = false;
    cellVoiced = false;
    // Pojistka: prst, jehož zvednutí se ztratilo, nesmí zablokovat nový řádek.
    pointers.clear();
    dropWriting();
    phase = 'waiting';
    notify({ kind: 'rowStarted', row });
    dictateFirst();
  };

  const startPuzzle = (): void => {
    filled = emptyGrid(puzzle);
    notify({ kind: 'puzzleStarted' });
    startRow(0);
  };

  /** Otevření hry: rozdělaná křížovka na stejném místě (#227 AC2), jinak od začátku. */
  const resumePuzzle = (): void => {
    const saved = resume;
    resume = null;
    if (saved === null) {
      startPuzzle();
      return;
    }
    filled = saved.filled.map((row) => [...row]);
    // Řádek pokračuje: hlas řekne slovo a písmeno bez úvodní věty.
    introDue = !filled.some((row) => row.some((letter) => letter !== null));
    notify({ kind: 'puzzleStarted' });
    startRow(saved.row, saved.cell);
  };

  /** Po tajence: na řadě je další křížovka, po poslední znovu první (#225 AC3). */
  const startNextPuzzle = (): void => {
    puzzleIndex = nextPuzzleIndex(puzzleIndex, puzzleCount);
    puzzle = crosswordFor(options.language, puzzleIndex);
    startPuzzle();
  };

  /** Hvězdičky doletěly do mapy (nebo se karta neukázala): řada je prázdná. */
  const landStars = (): void => {
    progress = createStarProgress();
    saveProgress(storage, progress);
    notify({ kind: 'confettiEnded' });
  };

  /** Po oslavě s mapou: další řádek téže křížovky, nebo po tajence nová křížovka. */
  const continueAfterCelebration = (): void => {
    rowCompleted = false;
    if (afterCelebration === 'newPuzzle') {
      startNextPuzzle();
    } else if (afterCelebration === 'chosenPuzzle') {
      chosenPuzzlePending = false;
      startPuzzle();
    } else {
      startRow(rowIndex + 1);
    }
  };

  const mapCard = createMapCardFlow({
    mapProgress: options.mapProgress ?? openMapProgress(undefined),
    timers,
    playSound: (name) => sounds.play(name),
    events: {
      onShown: () => notify({ kind: 'mapShown' }),
      onStarsLanded: landStars,
      onHidden: () => {
        notify({ kind: 'mapHidden' });
        continueAfterCelebration();
      },
    },
  });

  const showMap = (): void => {
    if (phase !== 'confetti') {
      return;
    }
    if (!mapCard.show()) {
      landStars();
      continueAfterCelebration();
    }
  };

  const startConfetti = (): void => {
    if (phase !== 'celebrating') {
      return;
    }
    phase = 'confetti';
    sounds.play('celebration');
    notify({ kind: 'confettiStarted' });
    schedule(CELEBRATION_TO_MAP_MS, showMap);
  };

  /** Rudy, o kterého hra požádala a který ještě neodešel. */
  let rudyMoment = 0;
  let rudyWaiting = false;

  /** Plná řada: nejdřív Rudy, po jeho odchodu melodie, konfety a karta s mapou. */
  const celebrate = (next: AfterCelebration): void => {
    clearPending();
    stopIdle();
    dropWriting();
    silence();
    phase = 'celebrating';
    afterCelebration = next;
    const rudy = options.rudy;
    if (rudy === undefined) {
      startConfetti();
      return;
    }
    rudyMoment += 1;
    const moment = rudyMoment;
    rudyWaiting = true;
    rudy.celebrate({
      onOpened: () => undefined,
      onClosed: () => {
        if (moment !== rudyMoment || !rudyWaiting || phase === 'left') {
          return;
        }
        rudyWaiting = false;
        startConfetti();
      },
    });
  };

  const prepareCelebrationIfDue = (): void => {
    if (phase !== 'left' && progress.earned >= PREPARE_CELEBRATION_FROM_STARS) {
      options.rudy?.prepare();
    }
  };

  /** Obrázek tajenky zmizel (po 3 s nebo ťuknutím): oslava, nebo rovnou další křížovka. */
  const endSecret = (): void => {
    if (phase !== 'secretShown') {
      return;
    }
    clearPending();
    if (rowCompleted) {
      celebrate('newPuzzle');
    } else {
      startNextPuzzle();
    }
  };

  const showSecretPicture = (): void => {
    phase = 'secretShown';
    speak(wordLine(puzzle.secretWord));
    notify({ kind: 'secretPictureShown' });
    schedule(SECRET_HOLD_MS, endSecret);
  };

  /** Hlas řekne písmeno tajenky `index`, pak další; po posledním celé slovo a obrázek. */
  const saySecretLetter = (index: number): void => {
    if (phase !== 'secret') {
      return;
    }
    const letter = puzzle.secret[index];
    if (letter === undefined) {
      showSecretPicture();
      return;
    }
    notify({ kind: 'secretLetterSpoken', index });
    const next = (): void => saySecretLetter(index + 1);
    if (!speak(letterLine(letter), next)) {
      schedule(SILENT_SECRET_LETTER_MS, next);
    }
  };

  const startSecret = (): void => {
    clearPending();
    phase = 'secret';
    notify({ kind: 'secretStarted' });
    saySecretLetter(0);
  };

  /** Slovo dozní: další řádek, tajenka, nebo oslava plné řady. */
  const afterWord = (): void => {
    if (phase !== 'wordDone') {
      return;
    }
    if (rowIndex >= puzzle.rows.length - 1) {
      startSecret();
    } else if (rowCompleted) {
      celebrate('nextRow');
    } else {
      startRow(rowIndex + 1);
    }
  };

  /** Poslední písmeno slova: hvězdička hned, hlas řekne celé slovo. */
  const finishWord = (row: CrosswordRow): void => {
    phase = 'wordDone';
    const result = starsAfterTap(progress, 'correct');
    progress = result.progress;
    // Plná řada se uloží taky: po zavření během oslavy začne prázdná řada.
    saveProgress(storage, progress);
    if (result.setCompleted) {
      rowCompleted = true;
      // Krok na mapě se započte a uloží hned, ještě před oslavou (#87 AC4, #217 AC4).
      mapCard.step();
    }
    notify({ kind: 'wordCompleted', row: rowIndex });
    notify({ kind: 'starAdded' });
    prepareCelebrationIfDue();
    schedule(WORD_LATEST_MS, afterWord);
    if (!speak(wordLine(row.word), () => schedule(WORD_PAUSE_MS, afterWord))) {
      schedule(SILENT_WORD_MS, afterWord);
    }
  };

  /** Přijatý zápis: písmeno do zvýrazněného políčka, tón a další písmeno nebo slovo. */
  const placeLetter = (letter: CrosswordLetter, written: readonly Stroke[]): void => {
    const row = currentRow();
    const cells = filled[rowIndex];
    if (row === undefined || cells === undefined) {
      return;
    }
    silence();
    stopIdle();
    cells[cellIndex] = letter;
    const cell = cellIndex;
    cellIndex += 1;
    const next = neededLetter();
    if (next === null && rowIndex >= puzzle.rows.length - 1) {
      // Křížovka je vyluštěná: po znovuotevření hry začne další (#225 AC4).
      savePuzzleIndex(storage, nextPuzzleIndex(puzzleIndex, puzzleCount));
    }
    // Rozdělaná křížovka se uloží, vyluštěná se smaže (#227 AC1, AC3).
    saveUnfinished();
    rejectedInCell = 0;
    traceHint = null;
    autoRepeated = false;
    cellVoiced = false;
    introDue = false;
    sounds.play('correct');
    notify({ kind: 'letterPlaced', row: rowIndex, cell, strokes: written });
    if (next === null) {
      finishWord(row);
    } else {
      speak(letterLine(next));
    }
  };

  /** Nepřijatý zápis: nic se nebere, hlas řekne znovu potřebné písmeno (#222 AC5). */
  const rejectWriting = (written: readonly Stroke[], needed: CrosswordLetter): void => {
    rejectedInCell += 1;
    notify({ kind: 'writingRejected', strokes: written });
    if (rejectedInCell === TRACE_HINT_AFTER_REJECTIONS) {
      traceHint = needed;
      notify({ kind: 'traceHintShown', row: rowIndex, cell: cellIndex, letter: needed });
    }
    speak(letterLine(needed));
  };

  /**
   * Přijme rozpoznávání zápis? Bez načtených vzorů, po pádu rozpoznávání
   * nebo po 4 nepřijatých zápisech v políčku ano, ať dítě neuvízne.
   */
  const accepts = (written: readonly Stroke[], needed: CrosswordLetter): boolean => {
    if (rejectedInCell >= ACCEPT_ANY_AFTER_REJECTIONS) {
      return true;
    }
    try {
      const recognizer = options.recognizer?.() ?? null;
      return recognizer === null || recognizer.accepts(written, needed);
    } catch {
      // Poškozené vzory nesmí hru zastavit: zápis se přijme (#222 AC7).
      return true;
    }
  };

  /** Má zápis méně tahů, než potřebné písmeno obvykle má? Pak čeká na další tah. */
  const looksUnfinished = (written: readonly Stroke[], needed: CrosswordLetter): boolean => {
    try {
      const usual = options.recognizer?.()?.usualStrokeCount(needed) ?? 1;
      return written.length < usual;
    } catch {
      // Bez počtu tahů se na další tah nečeká.
      return false;
    }
  };

  /** 1 s po posledním tahu: zápis se přijme, počká na další tah, nebo nepřijme. */
  const evaluateWriting = (): void => {
    cancelEvaluation = null;
    const needed = neededLetter();
    if (phase !== 'waiting' || needed === null || strokes.length === 0) {
      return;
    }
    const written = strokes;
    if (!waitingForStroke && accepts(written, needed)) {
      strokes = [];
      placeLetter(needed, written);
      return;
    }
    if (!waitingForStroke && looksUnfinished(written, needed)) {
      waitingForStroke = true;
      cancelEvaluation = timers.after(INCOMPLETE_WAIT_MS - RECOGNITION_DELAY_MS, evaluateWriting);
      return;
    }
    strokes = [];
    waitingForStroke = false;
    rejectWriting(written, needed);
  };

  /** Prst začal psát na ploše na psaní: hlas se nepřeruší, odpočet nečinnosti stojí. */
  const startStroke = (pointer: number, at: StrokePoint): TouchOutcome => {
    stopEvaluation();
    stopIdle();
    writingPointer = pointer;
    currentStroke = [at];
    if (!cellVoiced && !speaking) {
      // Diktát, který pro zamčený zvuk nezazněl, zazní s prvním dotykem.
      dictateFirst();
    }
    return 'writing';
  };

  /**
   * Prst dopsal tah: krátký tah (ťuknutí) se zahodí, jinak za 1 s
   * vyhodnocení. Zrušený dotyk (`keep = false`) tah zahodí vždy.
   */
  const finishStroke = (keep: boolean): void => {
    const stroke = currentStroke;
    currentStroke = null;
    writingPointer = null;
    if (keep && stroke !== null && strokeExtent(stroke) >= MIN_STROKE_PX) {
      strokes = [...strokes, stroke];
      // Další tah dopisuje nedopsané písmeno: vyhodnotí se zase celé.
      waitingForStroke = false;
    }
    if (strokes.length > 0) {
      cancelEvaluation = timers.after(RECOGNITION_DELAY_MS, evaluateWriting);
    } else {
      restartIdle();
    }
  };

  /** Dotyk, který nic jiného neudělal: dohraje nezazněný diktát, jinak odpočet od teď. */
  const touched = (): void => {
    if (!cellVoiced && !speaking) {
      dictateFirst();
    } else {
      restartIdle();
    }
  };

  /** Je otevřené nastavení pro rodiče (#228)? */
  let settingsShown = false;

  /**
   * Podržení kolečka (#228 AC1): hra se zastaví a ukáže se výběr
   * křížovky. Krok na mapě je už započtený (#217 AC4), karta jen zmizí.
   */
  const openSettings = (): void => {
    if (!started || settingsShown || phase === 'left') {
      return;
    }
    clearPending();
    stopIdle();
    dropWriting();
    pointers.clear();
    silence();
    if (rudyWaiting) {
      rudyWaiting = false;
      options.rudy?.stop();
    }
    const mapWasShown = mapCard.stop();
    sounds.stopAll();
    settingsShown = true;
    if (mapWasShown) {
      notify({ kind: 'mapStopped' });
    }
    notify({ kind: 'settingsOpened' });
  };

  /** Plná řada čeká na oslavu a hvězdičky ještě nedoletěly do mapy. */
  const celebrationDue = (): boolean => rowCompleted && progress.earned > 0;

  /** Přerušená oslava: znovu od začátku, nebo po doletu hvězdiček rovnou dál. */
  const resumeCelebration = (next: AfterCelebration): void => {
    if (celebrationDue()) {
      celebrate(next);
      return;
    }
    afterCelebration = next;
    continueAfterCelebration();
  };

  /** Zavření bez změny křížovky (#228 AC3, AC4): hra pokračuje tam, kde byla. */
  const resumeGame = (): void => {
    switch (phase) {
      case 'waiting':
        // Políčko pokračuje: hlas znovu řekne slovo a písmeno.
        cellVoiced = false;
        autoRepeated = false;
        dictate();
        break;
      case 'wordDone':
        afterWord();
        break;
      case 'secret':
      case 'secretShown':
        // Křížovka je vyluštěná: jako po obrázku tajenky.
        phase = 'secretShown';
        endSecret();
        break;
      case 'celebrating':
      case 'confetti':
        resumeCelebration(afterCelebration);
        break;
      case 'left':
        break;
    }
  };

  /**
   * Jiná křížovka z nastavení (#228 AC3): začne od začátku, rozdělaný stav
   * se zahodí a po jejím vyluštění přijde další v pořadí. Čekající oslava
   * plné řady přijde ještě před ní.
   */
  const startChosenPuzzle = (index: number): void => {
    puzzleIndex = index;
    puzzle = crosswordFor(options.language, index);
    savePuzzleIndex(storage, index);
    clearResume(storage);
    if (celebrationDue()) {
      chosenPuzzlePending = true;
      celebrate('chosenPuzzle');
      return;
    }
    rowCompleted = false;
    startPuzzle();
  };

  /** Nastavení se zavírá; `chosen` je vybraná křížovka, `null` bez výběru. */
  const finishSettings = (chosen: number | null): void => {
    settingsShown = false;
    notify({ kind: 'settingsClosed' });
    mapCard.resumeAnswers();
    if (chosen !== null && chosen !== puzzleIndex) {
      startChosenPuzzle(chosen);
    } else {
      resumeGame();
    }
  };

  const detachGear = options.attachSettingsGear?.(openSettings) ?? (() => undefined);

  return {
    start: () => {
      if (!started && phase !== 'left') {
        started = true;
        prepareCelebrationIfDue();
        resumePuzzle();
      }
    },
    puzzle: () => puzzle,
    puzzleIndex: () => puzzleIndex,
    settingsOpen: () => settingsShown,
    choosePuzzle: (index) => {
      const known = Number.isInteger(index) && index >= 0 && index < puzzleCount;
      if (settingsShown && known && phase !== 'left') {
        finishSettings(index);
      }
    },
    closeSettings: () => {
      if (settingsShown && phase !== 'left') {
        finishSettings(null);
      }
    },
    row: () => rowIndex,
    cell: () => cellIndex,
    filled: () => filled.map((row) => [...row]),
    needed: neededLetter,
    ink: () => (currentStroke === null ? strokes : [...strokes, currentStroke]),
    traceHint: () => traceHint,
    starCount: () => progress.earned,
    phase: () => phase,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    tapMap: () => mapCard.tap(),
    pointerDown: (pointer, target) => {
      if (settingsShown) {
        // Dotyky patří panelu nastavení, hra stojí (#228).
        return 'ignored';
      }
      const first = pointers.size === 0;
      pointers.add(pointer);
      if (!first || phase === 'left') {
        return 'ignored';
      }
      if (phase === 'secretShown') {
        endSecret();
        return 'restarted';
      }
      // Chvíli po zavření karty ťuknutím se nic nevybírá (#145 AC5).
      if (phase !== 'waiting' || mapCard.blocksAnswers()) {
        return 'ignored';
      }
      switch (target.kind) {
        case 'writing':
          return startStroke(pointer, target.at);
        case 'picture':
          // Ťuknutí na obrázek odpočet nečinnosti zastaví, znovu se
          // rozběhne až po doznění hlasu (AC3).
          stopIdle();
          introDue = false;
          dictate();
          return 'repeated';
        case 'elsewhere':
          touched();
          return 'ignored';
      }
    },
    pointerMove: (pointer, at) => {
      if (pointer === writingPointer && currentStroke !== null) {
        currentStroke.push(at);
      }
    },
    pointerUp: (pointer) => {
      pointers.delete(pointer);
      if (pointer === writingPointer && phase === 'waiting') {
        finishStroke(true);
      }
    },
    pointerCancel: (pointer) => {
      pointers.delete(pointer);
      if (pointer === writingPointer && phase === 'waiting') {
        finishStroke(false);
      }
    },
    audioReady: () => {
      if (!started || settingsShown || phase !== 'waiting' || cellVoiced || speaking) {
        return;
      }
      dictateFirst();
    },
    suspend: () => {
      if (started && phase !== 'left') {
        saveUnfinished();
      }
    },
    leave: () => {
      if (phase === 'left') {
        return;
      }
      if (started) {
        saveUnfinished();
      }
      phase = 'left';
      detachGear();
      clearPending();
      stopIdle();
      dropWriting();
      // Krok na mapě je už uložený (#217 AC4), karta se jen zastaví.
      mapCard.leave();
      if (rudyWaiting) {
        rudyWaiting = false;
        options.rudy?.stop();
      }
      silence();
      voice.stop();
      sounds.stopAll();
    },
  };
}

/** Jak daleko od začátku tahu prst nejdál došel (CSS px). */
function strokeExtent(stroke: readonly StrokePoint[]): number {
  const [first] = stroke;
  if (first === undefined) {
    return 0;
  }
  return Math.max(...stroke.map((point) => Math.hypot(point.x - first.x, point.y - first.y)));
}
