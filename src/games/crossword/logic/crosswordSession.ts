/**
 * Sezení hry Křížovka (#220), bez Phaseru: řádky a políčka křížovky,
 * nabídka písmen, vyhodnocení ťuknutí, diktování hlasem, tajenka,
 * hvězdičky, oslava s Rudym a kartou mapy (#217) a uložení postupu.
 * Scéna jen kreslí, co sezení ohlásí (`onChange`), a předává dotyky:
 * kterou plochu prst trefil, rozhoduje scéna podle rozložení.
 *
 * Řádek (AC2, AC3): hra vede shora dolů a políčko po políčku zleva
 * doprava. Na začátku řádku hlas řekne slovo a název písmene prvního
 * políčka (při otevření hry nejdřív úvodní větu). Po správném písmenu
 * řekne další potřebné písmeno, po posledním znovu celé slovo; hvězdička
 * se připíše a uloží hned, další řádek začne, až slovo dozní.
 *
 * Špatné písmeno (AC4): hlas řekne, které písmeno to je, a pak potřebné.
 * Nic se nebere; po 2 chybách v tomtéž políčku správná dlaždice pulzuje.
 *
 * Nečinnost (AC3): 10 s bez dotyku po dozněném hlasu hlas jednou zopakuje
 * slovo a písmeno, v jednom políčku nejvýš jednou (jako Ježek, #213).
 *
 * Tajenka (AC5): po 4. slově hlas nadiktuje tajenku po písmenech a řekne
 * celé slovo, ukáže se dort. Po 3 s nebo ťuknutí začne stejná křížovka
 * znovu. Po 10. hvězdičce Rudy, melodie s konfetami a karta s mapou; když
 * 10. hvězdička padne na poslední slovo, přijdou až po tajence.
 *
 * Okrajové případy (AC6): ťuknutí mimo čekání na písmeno nic nedělá, při
 * víc prstech naráz se počítá jen první, každé ťuknutí přeruší hlas.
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
import type { Language } from '../../../shared/texts/languages';
import { loadProgress, saveProgress } from '../storage/progressStorage';
import { letterLine, wordLine } from './crosswordLines';
import type { CrosswordLineId } from './crosswordLines';
import { crosswordFor, offerFor } from './crosswordPuzzle';
import type { CrosswordLetter, CrosswordPuzzle, CrosswordRow } from './crosswordPuzzle';
import type { CrosswordSoundName } from './crosswordSounds';

export type { CrosswordSoundName } from './crosswordSounds';
export type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';

/** Po kolika ms bez dotyku hlas sám zopakuje slovo a písmeno (AC3). */
export const IDLE_REPEAT_MS = 10_000;
/** Jak dlouho je vidět dort, než začne křížovka znovu (AC5). */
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

/** Stav dlaždice v nabídce: jde na ni ťuknout, zmizela, nebo pulzuje jako nápověda. */
export type TileState = 'open' | 'gone' | 'hinted';

/**
 * Co hra právě dělá: čeká na písmeno, dozní hotové slovo, diktuje
 * tajenku, ukazuje dort, slaví (Rudy), konfety s mapou, nebo skončila.
 */
export type CrosswordPhase =
  'waiting' | 'wordDone' | 'secret' | 'secretShown' | 'celebrating' | 'confetti' | 'left';

/** Kam prst ťukl. */
export type TapTarget =
  | { readonly kind: 'tile'; readonly index: number }
  | { readonly kind: 'picture' }
  | { readonly kind: 'elsewhere' };

/** Jak hra ťuknutí vyhodnotila. */
export type TapOutcome = 'correct' | 'wrong' | 'repeated' | 'restarted' | 'ignored';

/** Co se ve hře změnilo; scéna to nakreslí. */
export type CrosswordChange =
  /** Křížovka začala s prázdnými políčky (i při otevření hry). */
  | { readonly kind: 'puzzleStarted' }
  | {
      readonly kind: 'rowStarted';
      readonly row: number;
      readonly offer: readonly CrosswordLetter[];
    }
  /** Hlas říká slovo aktuálního řádku (velký obrázek se nadechne). */
  | { readonly kind: 'wordSpoken' }
  | {
      readonly kind: 'letterPlaced';
      readonly row: number;
      readonly cell: number;
      readonly tile: number;
    }
  | { readonly kind: 'tileWrong'; readonly tile: number }
  /** Po 2 chybách v políčku začne pulzovat správná dlaždice. */
  | { readonly kind: 'tileHinted'; readonly tile: number }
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
  | { readonly kind: 'mapHidden' };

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

export interface CrosswordSessionOptions {
  /** Jazyk hry: podle něj křížovka a hlas. */
  readonly language: Language;
  /** Úložiště hry aktivního profilu; bez něj se hvězdičky pamatují jen v paměti. */
  readonly storage?: KeyValueStorage | undefined;
  readonly random: () => number;
  readonly voice: CrosswordVoice;
  readonly sounds: CrosswordSounds;
  readonly timers: CrosswordTimers;
  /** Panda Rudy; bez ní oslava začne hned po 10. hvězdičce. */
  readonly rudy?: CrosswordRudy | undefined;
  /** Mapa postupu aktivního profilu, společná všem hrám (#193); bez ní jen v paměti. */
  readonly mapProgress?: MapProgressStore | undefined;
  readonly onChange?: ((change: CrosswordChange) => void) | undefined;
}

export interface CrosswordSession {
  /** Začne křížovku (úvodní věta, pak slovo a písmeno 1. řádku). */
  start(): void;
  puzzle(): CrosswordPuzzle;
  /** Aktuální (zvýrazněný) řádek od 0. */
  row(): number;
  /** Aktuální (zvýrazněné) políčko v řádku od 0. */
  cell(): number;
  /** Písmena v políčkách po řádcích; prázdné políčko je `null`. */
  filled(): ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>;
  /** Písmeno, které teď potřebuje zvýrazněné políčko; `null`, když žádné. */
  needed(): CrosswordLetter | null;
  /** Dlaždice nabídky zleva; během slova se pořadí nemění. */
  offer(): readonly CrosswordLetter[];
  tileStates(): readonly TileState[];
  starCount(): number;
  phase(): CrosswordPhase;
  /** Kde stojí značka na společné mapě profilu (#217). */
  mapProgress(): MapProgress;
  /** Krok, který ukazuje karta s mapou; `null`, když karta není vidět. */
  shownMap(): MapMove | null;
  /** Ťuknutí na kartu s mapou: zavře ji až po doběhnutí animace (#145 AC4). */
  tapMap(): MapTapOutcome;
  /** Prst se dotkl plochy `target`; ťuknutí se vyhodnotí hned. */
  pointerDown(pointer: number, target: TapTarget): TapOutcome;
  /** Prst se zvedl (nebo dotyk zrušil systém). */
  pointerUp(pointer: number): void;
  /**
   * Zvuk se odemkl (Safari ho pustí až po dotyku). Když v políčku ještě
   * nic nezaznělo a hra čeká na písmeno, zazní diktát (při otevření hry
   * s úvodní větou); jinak nic. Smí se volat často.
   */
  audioReady(): void;
  /** Odchod z hry: zruší naplánované akce a ztiší hlas i zvuky. */
  leave(): void;
}

/** Kam hra pokračuje po oslavě s mapou. */
type AfterCelebration = 'nextRow' | 'newPuzzle';

function emptyGrid(puzzle: CrosswordPuzzle): Array<Array<CrosswordLetter | null>> {
  return puzzle.rows.map((row) => row.letters.map((): CrosswordLetter | null => null));
}

export function createCrosswordSession(options: CrosswordSessionOptions): CrosswordSession {
  const { storage, random, voice, sounds, timers } = options;
  const puzzle = crosswordFor(options.language);
  let progress: StarProgress = loadProgress(storage);
  let phase: CrosswordPhase = 'waiting';
  let started = false;
  let rowIndex = 0;
  let cellIndex = 0;
  let filled = emptyGrid(puzzle);
  let offer: CrosswordLetter[] = offerFor(puzzle, 0, random);
  /** Chyby v aktuálním políčku (po 2 pulzuje správná dlaždice). */
  let wrongInCell = 0;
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
   * už něco zaznělo, hlas zrovna nemluví a v políčku se ještě sám
   * neopakoval.
   */
  const restartIdle = (): void => {
    stopIdle();
    if (phase !== 'waiting' || autoRepeated || !cellVoiced || speaking) {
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

  const startRow = (row: number): void => {
    clearPending();
    stopIdle();
    rowIndex = row;
    cellIndex = 0;
    offer = offerFor(puzzle, row, random);
    wrongInCell = 0;
    autoRepeated = false;
    cellVoiced = false;
    // Pojistka: prst, jehož zvednutí se ztratilo, nesmí zablokovat nový řádek.
    pointers.clear();
    phase = 'waiting';
    notify({ kind: 'rowStarted', row, offer: [...offer] });
    dictateFirst();
  };

  const startPuzzle = (): void => {
    filled = emptyGrid(puzzle);
    notify({ kind: 'puzzleStarted' });
    startRow(0);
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

  /** Dort zmizel (po 3 s nebo ťuknutím): oslava, nebo rovnou nová křížovka. */
  const endSecret = (): void => {
    if (phase !== 'secretShown') {
      return;
    }
    clearPending();
    if (rowCompleted) {
      celebrate('newPuzzle');
    } else {
      startPuzzle();
    }
  };

  const showSecretPicture = (): void => {
    phase = 'secretShown';
    speak(wordLine(puzzle.secretWord));
    notify({ kind: 'secretPictureShown' });
    schedule(SECRET_HOLD_MS, endSecret);
  };

  /** Hlas řekne písmeno tajenky `index`, pak další; po posledním celé slovo a dort. */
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

  const placeLetter = (tile: number, letter: CrosswordLetter): TapOutcome => {
    const row = currentRow();
    const cells = filled[rowIndex];
    if (row === undefined || cells === undefined) {
      return 'ignored';
    }
    silence();
    stopIdle();
    cells[cellIndex] = letter;
    const cell = cellIndex;
    cellIndex += 1;
    wrongInCell = 0;
    autoRepeated = false;
    cellVoiced = false;
    introDue = false;
    sounds.play('correct');
    notify({ kind: 'letterPlaced', row: rowIndex, cell, tile });
    const next = neededLetter();
    if (next === null) {
      finishWord(row);
    } else {
      speak(letterLine(next));
    }
    return 'correct';
  };

  const wrongLetter = (tile: number, letter: CrosswordLetter): TapOutcome => {
    const needed = neededLetter();
    if (needed === null) {
      return 'ignored';
    }
    wrongInCell += 1;
    notify({ kind: 'tileWrong', tile });
    if (wrongInCell === 2) {
      notify({ kind: 'tileHinted', tile: offer.indexOf(needed) });
    }
    speakChain([letterLine(letter), letterLine(needed)]);
    return 'wrong';
  };

  /** Dotyk, který nic jiného neudělal: dohraje nezazněný diktát, jinak odpočet od teď. */
  const touched = (): void => {
    if (!cellVoiced && !speaking) {
      dictateFirst();
    } else {
      restartIdle();
    }
  };

  const tileStates = (): TileState[] => {
    const letters = currentRow()?.letters ?? [];
    const remaining = letters.slice(cellIndex);
    const needed = neededLetter();
    // Hotové slovo (i během tajenky) nechá zmizet celou nabídku, ať nezůstanou
    // dlaždice, které vypadají ťukatelně, ale nic nedělají.
    if (needed === null) {
      return offer.map((): TileState => 'gone');
    }
    return offer.map((letter): TileState => {
      if (letters.includes(letter) && !remaining.includes(letter)) {
        return 'gone';
      }
      return wrongInCell >= 2 && letter === needed ? 'hinted' : 'open';
    });
  };

  const tapTile = (index: number): TapOutcome => {
    const letter = offer[index];
    if (letter === undefined || tileStates()[index] === 'gone') {
      touched();
      return 'ignored';
    }
    return letter === neededLetter() ? placeLetter(index, letter) : wrongLetter(index, letter);
  };

  return {
    start: () => {
      if (!started && phase !== 'left') {
        started = true;
        prepareCelebrationIfDue();
        startPuzzle();
      }
    },
    puzzle: () => puzzle,
    row: () => rowIndex,
    cell: () => cellIndex,
    filled: () => filled.map((row) => [...row]),
    needed: neededLetter,
    offer: () => offer,
    tileStates,
    starCount: () => progress.earned,
    phase: () => phase,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    tapMap: () => mapCard.tap(),
    pointerDown: (pointer, target) => {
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
      if (target.kind !== 'elsewhere') {
        // Dotyk obrázku nebo dlaždice odpočet nečinnosti zastaví, znovu
        // se rozběhne až po doznění hlasu (AC3).
        stopIdle();
      }
      switch (target.kind) {
        case 'tile':
          return tapTile(target.index);
        case 'picture':
          introDue = false;
          dictate();
          return 'repeated';
        case 'elsewhere':
          touched();
          return 'ignored';
      }
    },
    pointerUp: (pointer) => {
      pointers.delete(pointer);
    },
    audioReady: () => {
      if (!started || phase !== 'waiting' || cellVoiced || speaking) {
        return;
      }
      dictateFirst();
    },
    leave: () => {
      if (phase === 'left') {
        return;
      }
      phase = 'left';
      clearPending();
      stopIdle();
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
