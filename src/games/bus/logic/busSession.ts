/**
 * Sezení hry Autobus (#202), bez Phaseru: zastávky, vyhodnocení odpovědi
 * z číselníku, nápověda po 2. chybě, hvězdičky, oslava po 10. hvězdičce
 * s Rudym a kartou společné mapy (#186, #193), zápis do přehledu pro
 * rodiče (#192) a odchod. Scéna jen kreslí a animuje, co sezení ohlásí
 * (`onChange`), a předává ťuknutí.
 *
 * Kolo (#202 AC2): `stopStarted` – autobus přijede s cestujícími, na
 * zastávce už čekají ti, kdo nastoupí, otevřou se dveře, někdo vystoupí,
 * někdo nastoupí a dveře se zavřou (časy v `busTimeline.ts`). Teprve pak
 * `problemShown` – pod autobusem příklad a číselník 0 až 10. Dokud příklad
 * není vidět, ťuknutí do číselníku se nepočítají.
 *
 * Správná odpověď (#202 AC3): hvězdička, chvíli zůstane vyřešený příklad,
 * pak autobus odjede doprava (`departing`) a přijede na další zastávku
 * s novým počtem cestujících. Po 10. hvězdičce nejdřív Rudy, melodie
 * s konfetami a karta s mapou, stejně jako ve Znaménkách (sdílené
 * `mapCardFlow.ts`), a autobus odjede až po zavření karty.
 *
 * Chyba nic nebere: tichý tón, číselník se zatřese a dítě zkouší dál. Po
 * 2. chybě u stejné zastávky se ukáže nápověda: cestující v autobuse se
 * postupně rozsvítí s čísly (`hintShown`). Do přehledu pro rodiče se
 * vyřešená zastávka zapíše napoprvé jen bez chyby, každá chyba se zapíše
 * k příkladu a ukázaná nápověda se počítá jako nápověda.
 */

import type { AnswerOutcome, StarProgress } from '../../../shared/logic/stars';
import { createStarProgress, starsAfterTap } from '../../../shared/logic/stars';
import type { KeyReward, KeyRewards } from '../../../shared/logic/keyRewards';
import { CELEBRATION_TO_MAP_MS, createMapCardFlow } from '../../../shared/logic/mapCardFlow';
import type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';
import type { MapMove, MapProgress, MapProgressStore } from '../../../shared/logic/progressMap';
import { equationKey, twoStepsKey } from '../../../shared/logic/overviewProblems';
import { createActivityLog } from '../../../shared/storage/activityStorage';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import { openMapProgress } from '../../../shared/storage/mapProgressStorage';
import { BUS_OVERVIEW } from '../meta';
import { loadProgress, saveProgress } from '../storage/progressStorage';
import type { BusSoundName } from './busSounds';
import { firstPassengers, nextStop, passengersAfter, stopKind } from './busStops';
import type { BusStop } from './busStops';
import { DEPART_MS, SOLVED_PAUSE_MS, stopTimeline } from './busTimeline';

export type { BusSoundName } from './busSounds';
export type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';

/** Po kolikáté chybě u zastávky se ukáže nápověda (#202 AC3, jako tečky v Počítání #30). */
export const HINT_AFTER_MISTAKES = 2;

/**
 * Od kolikáté hvězdičky v řadě se dopředu stahuje oslava Rudyho, aby po
 * 10. hvězdičce Rudy nečekal (jako ve Znaménkách).
 */
export const PREPARE_CELEBRATION_FROM_STARS = 8;

/**
 * Co se ve hře změnilo; scéna to nakreslí. U oslavy jako ve Znaménkách:
 * `celebrationStarted` melodie a konfety, `mapShown` karta s mapou,
 * `celebrationEnded` hvězdičky doletěly do mapy, `mapHidden` karta se
 * zavřela, `mapStopped` hra skončila během karty.
 */
export type BusChange =
  | { readonly kind: 'stopStarted'; readonly stop: BusStop }
  | { readonly kind: 'problemShown' }
  | { readonly kind: 'solved'; readonly answer: number }
  | { readonly kind: 'wrong'; readonly answer: number }
  | { readonly kind: 'hintShown' }
  | { readonly kind: 'departing' }
  | { readonly kind: 'celebrationStarted' }
  | { readonly kind: 'celebrationEnded' }
  | { readonly kind: 'mapShown' }
  | { readonly kind: 'mapHidden' }
  | { readonly kind: 'mapStopped' };

export interface BusSounds {
  play(name: BusSoundName): void;
  stopAll(): void;
}

/** Co Rudy hře ohlásí: ukázal se, nebo odešel (i když se neukázal). */
export interface BusRudyEvents {
  onOpened(): void;
  onClosed(): void;
}

/** Panda Rudy po 10. hvězdičce přímo na obrazovce (#186), jako ve Znaménkách. */
export interface BusRudy {
  celebrate(events: BusRudyEvents): void;
  prepare(): void;
  stop(): void;
}

export interface BusTimers {
  /** Zavolá `callback` za `ms`; vrátí zrušení. */
  after(ms: number, callback: () => void): () => void;
}

export interface BusSessionOptions {
  /** Úložiště hry aktivního profilu; bez něj se hvězdičky pamatují jen v paměti. */
  readonly storage?: KeyValueStorage | undefined;
  readonly random: () => number;
  readonly sounds: BusSounds;
  readonly timers: BusTimers;
  /** Panda Rudy; bez ní oslava začne hned po 10. hvězdičce. */
  readonly rudy?: BusRudy | undefined;
  /** Klíče aktivního profilu od stránky (#193); bez nich mapa klíč nedává. */
  readonly keyRewards?: KeyRewards | undefined;
  /** Mapa postupu aktivního profilu, společná všem hrám (#193); bez ní jen v paměti. */
  readonly mapProgress?: MapProgressStore | undefined;
  readonly onChange?: ((change: BusChange) => void) | undefined;
  /** Dnešní datum pro přehled pro rodiče (#192); bez něj hodiny zařízení. */
  readonly today?: (() => Date) | undefined;
}

/**
 * Co hra právě dělá: autobus přijíždí a lidé vystupují a nastupují,
 * čeká se na odpověď, ukazuje se vyřešený příklad, autobus odjíždí,
 * slaví se, nebo hra skončila.
 */
export type BusPhase = 'arriving' | 'waiting' | 'solved' | 'departing' | 'celebrating' | 'left';

export interface BusSession {
  /** Autobus přijede na první zastávku (scéna je připravená kreslit). */
  start(): void;
  /** Rozehraná (nebo první) zastávka. */
  stop(): BusStop;
  phase(): BusPhase;
  /** Je vidět příklad s číselníkem (dveře jsou zavřené)? */
  problemVisible(): boolean;
  /** Je vidět nápověda (cestující s čísly)? */
  hintVisible(): boolean;
  /** Odpověď v příkladu po správném ťuknutí, jinak `null`. */
  solvedAnswer(): number | null;
  starCount(): number;
  mapProgress(): MapProgress;
  shownMap(): MapMove | null;
  goalKeyReward(): KeyReward | null;
  /** Je příklad i s číselníkem schovaný kvůli kartě s mapou? */
  problemHidden(): boolean;
  /** Ťuknutí kamkoli, když je vidět karta s mapou (#145 AC4). */
  tapMap(): MapTapOutcome;
  homeAvailable(): boolean;
  /** Dítě ťuklo na číslo v číselníku. */
  answer(value: number): AnswerOutcome;
  /** Odchod z hry: zruší naplánované akce a ztiší zvuky. */
  leave(): void;
}

/** Příklad v záznamu chyb přehledu pro rodiče (#192): „5-2“, „3+2“ nebo „5-2+1“. */
export function overviewKeyOf(stop: BusStop): string {
  switch (stopKind(stop)) {
    case 'off':
      return equationKey(stop.before, 'minus', stop.off);
    case 'on':
      return equationKey(stop.before, 'plus', stop.on);
    case 'both':
      return twoStepsKey(stop.before, stop.off, stop.on);
  }
}

export function createBusSession(options: BusSessionOptions): BusSession {
  const { storage, random, sounds, timers } = options;
  let progress: StarProgress = loadProgress(storage);
  let stop: BusStop = nextStop(firstPassengers(random), null, random);
  let phase: BusPhase = 'arriving';
  let mistakes = 0;
  let solvedAnswer: number | null = null;
  const activityLog = createActivityLog({
    storage,
    spec: BUS_OVERVIEW,
    today: options.today ?? (() => new Date()),
  });
  let cancelPending: (() => void) | null = null;
  let rudyMoment: { readonly id: number } | null = null;
  let rudyMomentCount = 0;
  let rudyIsOpen = false;

  const notify = (change: BusChange): void => options.onChange?.(change);

  const schedule = (ms: number, callback: () => void): void => {
    cancelPending = timers.after(ms, () => {
      cancelPending = null;
      callback();
    });
  };

  const showProblem = (): void => {
    phase = 'waiting';
    notify({ kind: 'problemShown' });
  };

  const startStop = (next: BusStop): void => {
    stop = next;
    phase = 'arriving';
    mistakes = 0;
    solvedAnswer = null;
    notify({ kind: 'stopStarted', stop });
    schedule(stopTimeline(stop).problemMs, showProblem);
  };

  /** Autobus odjede s cestujícími a přijede na další zastávku s novým počtem. */
  const depart = (): void => {
    if (phase === 'left') {
      return;
    }
    phase = 'departing';
    notify({ kind: 'departing' });
    schedule(DEPART_MS, () => startStop(nextStop(passengersAfter(stop), stop, random)));
  };

  const landStars = (): void => {
    progress = createStarProgress();
    saveProgress(storage, progress);
    notify({ kind: 'celebrationEnded' });
  };

  const mapCard = createMapCardFlow({
    mapProgress: options.mapProgress ?? openMapProgress(undefined),
    keyRewards: options.keyRewards,
    timers,
    playSound: (name) => sounds.play(name),
    events: {
      onShown: () => notify({ kind: 'mapShown' }),
      onStarsLanded: landStars,
      onHidden: () => {
        notify({ kind: 'mapHidden' });
        depart();
      },
    },
  });

  const showMap = (): void => {
    if (phase === 'left') {
      return;
    }
    if (!mapCard.show()) {
      landStars();
      depart();
    }
  };

  const startCelebration = (): void => {
    if (phase === 'left') {
      return;
    }
    phase = 'celebrating';
    sounds.play('celebration');
    notify({ kind: 'celebrationStarted' });
    schedule(CELEBRATION_TO_MAP_MS, showMap);
  };

  /** Plná řada: nejdřív Rudy s oslavou, po jeho odchodu melodie a konfety (#186). */
  const celebrateWithRudy = (): void => {
    const rudy = options.rudy;
    if (rudy === undefined) {
      startCelebration();
      return;
    }
    rudyMomentCount += 1;
    const moment = { id: rudyMomentCount };
    rudyMoment = moment;
    const isCurrent = (): boolean => phase !== 'left' && rudyMoment?.id === moment.id;
    rudy.celebrate({
      onOpened: () => {
        if (isCurrent()) {
          rudyIsOpen = true;
        }
      },
      onClosed: () => {
        if (!isCurrent()) {
          return;
        }
        rudyMoment = null;
        rudyIsOpen = false;
        startCelebration();
      },
    });
  };

  const prepareCelebrationIfDue = (): void => {
    if (phase !== 'left' && progress.earned >= PREPARE_CELEBRATION_FROM_STARS) {
      options.rudy?.prepare();
    }
  };

  const answerCorrectly = (value: number): void => {
    const result = starsAfterTap(progress, 'correct');
    progress = result.progress;
    saveProgress(storage, progress);
    prepareCelebrationIfDue();
    if (result.setCompleted) {
      // Krok na mapě se započte a uloží hned, ještě před oslavou (#87 AC4).
      mapCard.step();
    }
    phase = 'solved';
    solvedAnswer = value;
    sounds.play('correct');
    notify({ kind: 'solved', answer: value });
    schedule(SOLVED_PAUSE_MS, result.setCompleted ? celebrateWithRudy : depart);
  };

  const answer = (value: number): AnswerOutcome => {
    if (phase !== 'waiting' || rudyIsOpen || mapCard.blocksAnswers()) {
      return 'ignored';
    }
    if (value !== passengersAfter(stop)) {
      mistakes += 1;
      activityLog.mistake(overviewKeyOf(stop));
      sounds.play('wrong');
      notify({ kind: 'wrong', answer: value });
      if (mistakes === HINT_AFTER_MISTAKES) {
        activityLog.hintUsed();
        notify({ kind: 'hintShown' });
      }
      return 'wrong';
    }
    activityLog.solved(mistakes === 0);
    answerCorrectly(value);
    return 'correct';
  };

  prepareCelebrationIfDue();
  let started = false;

  return {
    start: () => {
      if (!started && phase !== 'left') {
        started = true;
        startStop(stop);
      }
    },
    stop: () => stop,
    phase: () => phase,
    problemVisible: () => phase === 'waiting' || phase === 'solved' || phase === 'celebrating',
    hintVisible: () => mistakes >= HINT_AFTER_MISTAKES && phase !== 'departing',
    solvedAnswer: () => solvedAnswer,
    starCount: () => progress.earned,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    goalKeyReward: () => mapCard.goalKeyReward(),
    problemHidden: () => mapCard.shownMove() !== null,
    tapMap: () => mapCard.tap(),
    homeAvailable: () => phase !== 'left',
    answer,
    leave: () => {
      if (phase === 'left') {
        return;
      }
      phase = 'left';
      cancelPending?.();
      cancelPending = null;
      mapCard.leave();
      if (rudyMoment !== null) {
        rudyMoment = null;
        rudyIsOpen = false;
        options.rudy?.stop();
      }
      sounds.stopAll();
    },
  };
}
