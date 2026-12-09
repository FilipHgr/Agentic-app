/**
 * Sezení hry Písmenka (#214), bez Phaseru: kola s hledaným písmenem,
 * vyhodnocení ťuknutí, hlas, hvězdičky, konfety po 10. hvězdičce
 * a uložení postupu. Scéna jen kreslí, co sezení ohlásí (`onChange`),
 * a předává dotyky: kterou plochu prst trefil, rozhoduje scéna podle
 * rozložení.
 *
 * Kolo (AC1): 3 různá písmena, hlas řekne hledané s klíčovým slovem. Při
 * otevření hry nejdřív zazní úvodní věta.
 *
 * Správné písmeno (AC3): ve stejném okamžiku oslava (tón, animace)
 * a hvězdička, další kolo za `NEXT_ROUND_MS`.
 *
 * Po 10. hvězdičce (#217 AC2): krok na společné mapě profilu se započte
 * a uloží hned (#193), pak Rudy (jako v Autobusu, bez hlasu), po jeho
 * odchodu melodie s konfetami a karta s mapou (sdílené `mapCardFlow.ts`).
 * Hvězdičky doletí do mapy (řada je prázdná) a další kolo začne až po
 * zavření karty.
 *
 * Špatné písmeno (AC4): hlas řekne, které písmeno to je, pak znovu
 * hledané. Písmeno zešedne a už na ně nejde ťuknout; nic se nebere.
 *
 * Okrajové případy (AC5): reproduktor znovu řekne hledané písmeno, každé
 * ťuknutí přeruší hlas, který zrovna mluví, takže se hlasy nepřekrývají.
 * Během oslavy, Rudyho, konfet a karty s mapou ťuknutí nic nedělá. Při dotyku víc prsty naráz
 * se počítá jen první. Zamčený zvuk ani nenačtená nahrávka hru nezastaví.
 */

import { CELEBRATION_TO_MAP_MS, createMapCardFlow } from '../../../shared/logic/mapCardFlow';
import type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';
import type { MapMove, MapProgress, MapProgressStore } from '../../../shared/logic/progressMap';
import { createStarProgress, starsAfterTap } from '../../../shared/logic/stars';
import type { StarProgress } from '../../../shared/logic/stars';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import { openMapProgress } from '../../../shared/storage/mapProgressStorage';
import { loadProgress, saveProgress } from '../storage/progressStorage';
import { createLetterCycle, pickChoices } from './letterSet';
import type { Letter } from './letterSet';
import { letterLine } from './lettersLines';
import type { LettersLineId } from './lettersLines';
import type { LettersSoundName } from './lettersSounds';

export type { LettersSoundName } from './lettersSounds';
export type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';

/** Za kolik ms po ťuknutí na správné písmeno začne další kolo (AC3: nejvýš 2 s). */
export const NEXT_ROUND_MS = 1500;
/** Za kolik ms po 10. hvězdičce přijde Rudy (správné písmeno se nejdřív ukáže). */
export const RUDY_AFTER_MS = 900;
/**
 * Od kolikáté hvězdičky v řadě se dopředu stahuje oslava Rudyho, aby po
 * 10. hvězdičce Rudy nečekal (jako v Autobusu).
 */
export const PREPARE_CELEBRATION_FROM_STARS = 8;

/** Stav písmena v kole: jde na něj ťuknout, zešedlo po chybě, nebo je nalezené. */
export type ChoiceState = 'open' | 'dimmed' | 'found';

/** Co hra právě dělá: čeká na ťuknutí, oslava správného písmene, konfety, nebo skončila. */
export type LettersPhase = 'waiting' | 'celebrating' | 'confetti' | 'left';

/** Kam prst ťukl. */
export type TapTarget =
  { readonly kind: 'letter'; readonly index: number } | { readonly kind: 'speaker' };

/** Jak hra ťuknutí vyhodnotila. */
export type TapOutcome = 'correct' | 'wrong' | 'repeated' | 'ignored';

/** Co se ve hře změnilo; scéna to nakreslí. */
export type LettersChange =
  | {
      readonly kind: 'roundStarted';
      readonly target: Letter;
      readonly choices: readonly Letter[];
    }
  | { readonly kind: 'targetSpoken' }
  | { readonly kind: 'letterFound'; readonly index: number }
  | { readonly kind: 'letterWrong'; readonly index: number }
  | { readonly kind: 'starAdded' }
  | { readonly kind: 'confettiStarted' }
  /** Hvězdičky doletěly do karty s mapou: řada je prázdná. */
  | { readonly kind: 'confettiEnded' }
  /** Karta s mapou se ukázala s krokem `shownMap()` (#217). */
  | { readonly kind: 'mapShown' }
  /** Karta s mapou se zavřela (sama, nebo ťuknutím); hned začne další kolo. */
  | { readonly kind: 'mapHidden' };

/**
 * Hlas hry. `play` vrátí `false`, když věta nezazněla (Safari ještě
 * nepovolil zvuk); jinak zavolá `onEnded`, až věta dohraje (i když se
 * nahrávka nenačte). Přerušená věta `onEnded` volat nemusí.
 */
export interface LettersVoice {
  play(line: LettersLineId, onEnded: () => void): boolean;
  stop(): void;
}

export interface LettersSounds {
  play(name: LettersSoundName): void;
  stopAll(): void;
}

export interface LettersTimers {
  /** Zavolá `callback` za `ms`; vrátí zrušení. */
  after(ms: number, callback: () => void): () => void;
}

/** Co Rudy hře ohlásí: ukázal se, nebo odešel (i když se neukázal). */
export interface LettersRudyEvents {
  onOpened(): void;
  onClosed(): void;
}

/** Panda Rudy s oslavou po 10. hvězdičce (#186); nestažený zavolá rovnou `onClosed`. */
export interface LettersRudy {
  celebrate(events: LettersRudyEvents): void;
  /** Stáhne oslavu dopředu, aby se pak Rudy ukázal hned. */
  prepare(): void;
  /** Čekající Rudy se neukáže a ten, který je vidět, odejde (odchod z hry). */
  stop(): void;
}

export interface LettersSessionOptions {
  /** Úložiště hry aktivního profilu; bez něj se hvězdičky pamatují jen v paměti. */
  readonly storage?: KeyValueStorage | undefined;
  readonly random: () => number;
  readonly voice: LettersVoice;
  readonly sounds: LettersSounds;
  readonly timers: LettersTimers;
  /** Panda Rudy; bez ní oslava začne hned po 10. hvězdičce. */
  readonly rudy?: LettersRudy | undefined;
  /** Mapa postupu aktivního profilu, společná všem hrám (#193); bez ní jen v paměti. */
  readonly mapProgress?: MapProgressStore | undefined;
  readonly onChange?: ((change: LettersChange) => void) | undefined;
}

export interface LettersSession {
  /** Začne první kolo (úvodní věta, pak hledané písmeno). */
  start(): void;
  /** Hledané písmeno kola. */
  target(): Letter;
  /** Písmena kola zleva. */
  choices(): readonly Letter[];
  /** Stav písmen kola zleva. */
  choiceStates(): readonly ChoiceState[];
  starCount(): number;
  phase(): LettersPhase;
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
   * Zvuk se odemkl (Safari ho pustí až po dotyku). Když v kole ještě nic
   * nezaznělo a hra čeká, zazní úvod (jen poprvé) a pak hledané písmeno;
   * jinak nic. Smí se volat často, je to jen kontrola stavu.
   */
  audioReady(): void;
  /** Odchod z hry: zruší naplánované akce a ztiší hlas i zvuky. */
  leave(): void;
}

export function createLettersSession(options: LettersSessionOptions): LettersSession {
  const { storage, random, voice, sounds, timers } = options;
  const cycle = createLetterCycle(random);
  let progress: StarProgress = loadProgress(storage);
  let phase: LettersPhase = 'waiting';
  let started = false;
  let target: Letter = cycle.next();
  let choices: Letter[] = pickChoices(target, random);
  let states: ChoiceState[] = choices.map((): ChoiceState => 'open');

  /** Prsty, které se právě dotýkají obrazovky (počítá se jen první). */
  const pointers = new Set<number>();
  /** Naplánované akce (další kolo, konfety). */
  let pending: Array<() => void> = [];

  /** Číslo poslední spuštěné věty; konec starší (přerušené) věty se nepočítá. */
  let lineToken = 0;
  let speaking = false;
  /** Úvodní věta už opravdu zazněla (zvuk byl odemčený). */
  let introPlayed = false;
  /** V tomto kole už nějaká věta opravdu zazněla. */
  let roundVoiced = false;

  const notify = (change: LettersChange): void => options.onChange?.(change);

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

  /** Přeruší hlas, který zrovna mluví; jeho konec už nic nespustí. */
  const silence = (): void => {
    lineToken += 1;
    if (speaking) {
      speaking = false;
      voice.stop();
    }
  };

  /** Spustí větu (předchozí přeruší); `onEnd` se zavolá, až dohraje. */
  const speak = (line: LettersLineId, onEnd?: () => void): boolean => {
    silence();
    const token = lineToken;
    speaking = true;
    const played = voice.play(line, () => {
      if (token !== lineToken || phase === 'left') {
        return;
      }
      speaking = false;
      onEnd?.();
    });
    if (played) {
      roundVoiced = true;
    } else {
      speaking = false;
    }
    return played;
  };

  const speakTarget = (): void => {
    if (speak(letterLine(target))) {
      notify({ kind: 'targetSpoken' });
    }
  };

  const speakIntro = (): void => {
    if (speak('intro', speakTarget)) {
      introPlayed = true;
    }
  };

  const startRound = (): void => {
    clearPending();
    roundVoiced = false;
    if (started) {
      target = cycle.next();
      choices = pickChoices(target, random);
    }
    states = choices.map((): ChoiceState => 'open');
    // Pojistka: prst, jehož zvednutí se ztratilo, nesmí zablokovat nové kolo.
    pointers.clear();
    phase = 'waiting';
    notify({ kind: 'roundStarted', target, choices: [...choices] });
    if (started) {
      speakTarget();
    } else {
      started = true;
      speakIntro();
    }
  };

  /** Hvězdičky doletěly do mapy (nebo se karta neukázala): řada je prázdná. */
  const landStars = (): void => {
    progress = createStarProgress();
    saveProgress(storage, progress);
    notify({ kind: 'confettiEnded' });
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
        startRound();
      },
    },
  });

  const showMap = (): void => {
    if (phase !== 'confetti') {
      return;
    }
    if (!mapCard.show()) {
      landStars();
      startRound();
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
  const celebrateWithRudy = (): void => {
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

  const found = (index: number): TapOutcome => {
    silence();
    phase = 'celebrating';
    states[index] = 'found';
    const result = starsAfterTap(progress, 'correct');
    progress = result.progress;
    // Plná řada se uloží taky: po zavření během konfet začne prázdná řada.
    saveProgress(storage, progress);
    prepareCelebrationIfDue();
    if (result.setCompleted) {
      // Krok na mapě se započte a uloží hned, ještě před oslavou (#87 AC4, #217 AC4).
      mapCard.step();
    }
    sounds.play('correct');
    notify({ kind: 'letterFound', index });
    notify({ kind: 'starAdded' });
    if (result.setCompleted) {
      schedule(RUDY_AFTER_MS, celebrateWithRudy);
    } else {
      schedule(NEXT_ROUND_MS, startRound);
    }
    return 'correct';
  };

  const wrong = (index: number, letter: Letter): TapOutcome => {
    states[index] = 'dimmed';
    notify({ kind: 'letterWrong', index });
    speak(letterLine(letter), speakTarget);
    return 'wrong';
  };

  const tapLetter = (index: number): TapOutcome => {
    const letter = choices[index];
    if (letter === undefined || states[index] !== 'open') {
      return 'ignored';
    }
    return letter === target ? found(index) : wrong(index, letter);
  };

  return {
    start: () => {
      if (!started && phase !== 'left') {
        prepareCelebrationIfDue();
        startRound();
      }
    },
    target: () => target,
    choices: () => choices,
    choiceStates: () => states,
    starCount: () => progress.earned,
    phase: () => phase,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    tapMap: () => mapCard.tap(),
    pointerDown: (pointer, tapped) => {
      const first = pointers.size === 0;
      pointers.add(pointer);
      // Chvíli po zavření karty ťuknutím se nic nevybírá (#145 AC5).
      if (!first || phase !== 'waiting' || mapCard.blocksAnswers()) {
        return 'ignored';
      }
      if (tapped.kind === 'speaker') {
        speakTarget();
        return 'repeated';
      }
      return tapLetter(tapped.index);
    },
    pointerUp: (pointer) => {
      pointers.delete(pointer);
    },
    audioReady: () => {
      if (!started || roundVoiced || phase !== 'waiting') {
        return;
      }
      if (introPlayed) {
        speakTarget();
      } else {
        speakIntro();
      }
    },
    leave: () => {
      if (phase === 'left') {
        return;
      }
      phase = 'left';
      clearPending();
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
