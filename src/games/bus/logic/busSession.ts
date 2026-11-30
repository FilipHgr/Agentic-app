/**
 * Sezení hry Autobus (#202), bez Phaseru: zastávky, vyhodnocení odpovědi
 * z číselníku, nápověda po 2. chybě, hvězdičky, oslava po 10. hvězdičce
 * s Rudym a kartou společné mapy (#186, #193), zápis do přehledu pro
 * rodiče (#192) a odchod. Scéna jen kreslí a animuje, co sezení ohlásí
 * (`onChange`), a předává ťuknutí.
 *
 * Kolo (#202 AC2, #205, #209, #210): `stopStarted` – autobus přijede
 * s cestujícími, na zastávce už čekají ti, kdo nastoupí. Když zastaví
 * (`busStopped`), ukáže se nad ním počet lidí, se kterými přijel
 * (`busCount`), a během zastávky se nemění. Otevřou se dveře,
 * nejdřív lidé jeden po druhém vystoupí (každý `passengerLeft` s klesajícím
 * tónem), pak jeden po druhém nastoupí (každý `passengerBoarded` se
 * stoupajícím tónem) a dveře se zavřou (časy v `busTimeline.ts`). S prvním
 * vystupujícím naskočí nad dveřmi „−N“ za celou zastávku, s prvním
 * nastupujícím „+N“ (`shownCounts`); obě čísla zůstanou vidět i při
 * odpovídání a zmizí se správnou odpovědí (#210), aby se nový počet s nimi
 * nečetl jako špatný příklad („6 −2 +3“).
 * Příklad se nikde neukazuje, dítě jen spočítá, kolik lidí jede dál.
 * Teprve pak `keypadReady` – číselník 0 až 10 (do 20: 0 až 20), nebo
 * okénka na psaní ožijí. Do té doby se odpovědi nepočítají.
 *
 * Nastavení pro rodiče (#206): podržení kolečka stránky otevře nastavení
 * (`settingsOpened`), rozehraná zastávka, oslava i karta s mapou se
 * zastaví a odpovědi se nepočítají. ✓ (`confirmSettings`) nastavení uloží
 * podle profilu a začne novou zastávku (při plné řadě nejdřív oslavu);
 * beze změny při čekání na odpověď zůstane rozehraná zastávka. Rozsah do 20
 * znamená autobus s 20 místy (`seatCount`).
 *
 * Průvodce nastavením (#207): s `showGuideOnFirstLaunch` a bez uloženého
 * nastavení v profilu (první spuštění) `start` místo první zastávky otevře
 * průvodce (`guideOpened`). Dokud je otevřený, kolečko nic neotevře,
 * domeček nejde použít a odpovědi se nepočítají. „Začít hrát“
 * (`finishGuide`) nastavení uloží, průvodce zavře (`guideClosed`) a autobus
 * přijede na první zastávku podle zvoleného rozsahu.
 *
 * Správná odpověď (#202 AC3, #205 AC5, #210 AC2): hvězdička, počet lidí nad
 * autobusem se přepíše na nový (ten jede dál a na další zastávce je
 * výchozí), pak autobus odjede doprava (`departing`) a přijede na další zastávku
 * s novým počtem cestujících. Po 10. hvězdičce nejdřív Rudy, melodie
 * s konfetami a karta s mapou, stejně jako ve Znaménkách (sdílené
 * `mapCardFlow.ts`), a autobus odjede až po zavření karty.
 *
 * Chyba nic nebere: tichý tón, číselník se zatřese a dítě zkouší dál. Po
 * 2. chybě u stejné zastávky se ukáže nápověda: cestující v autobuse se
 * postupně rozsvítí s čísly (`hintShown`). Do přehledu pro rodiče se
 * vyřešená zastávka zapíše napoprvé jen bez chyby, každá chyba se zapíše
 * k zastávce (jako příklad jen v přehledu) a ukázaná nápověda se počítá jako nápověda.
 */

import type { AnswerOutcome, StarProgress } from '../../../shared/logic/stars';
import { STARS_PER_SET, createStarProgress, starsAfterTap } from '../../../shared/logic/stars';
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
import { hasSavedBusSettings, loadBusSettings, saveBusSettings } from '../storage/settingsStorage';
import { isSameSettings } from './busSettings';
import type { BusSettings } from './busSettings';
import type { BusSoundName } from './busSounds';
import { firstPassengers, nextStop, passengersAfter, stopKind } from './busStops';
import type { BusStop } from './busStops';
import { DEPART_MS, SOLVED_PAUSE_MS, stopTimeline } from './busTimeline';
import type { StopTimeline } from './busTimeline';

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
  | { readonly kind: 'busStopped'; readonly count: number }
  | { readonly kind: 'passengerLeft'; readonly index: number }
  | { readonly kind: 'passengerBoarded'; readonly index: number }
  | { readonly kind: 'keypadReady' }
  | { readonly kind: 'solved'; readonly answer: number }
  | { readonly kind: 'wrong'; readonly answer: number }
  | { readonly kind: 'hintShown' }
  | { readonly kind: 'departing' }
  | { readonly kind: 'celebrationStarted' }
  | { readonly kind: 'celebrationEnded' }
  | { readonly kind: 'mapShown' }
  | { readonly kind: 'mapHidden' }
  | { readonly kind: 'mapStopped' }
  | { readonly kind: 'settingsOpened' }
  | { readonly kind: 'settingsClosed' }
  | { readonly kind: 'guideOpened' }
  | { readonly kind: 'guideClosed' };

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
  /**
   * Napojí podržení kolečka stránky na otevření nastavení (#206 AC1);
   * vrátí odpojení. Bez stránky kolečko není.
   */
  readonly attachSettingsGear?: ((open: () => void) => () => void) | undefined;
  /** Dnešní datum pro přehled pro rodiče (#192); bez něj hodiny zařízení. */
  readonly today?: (() => Date) | undefined;
  /**
   * Při prvním spuštění v profilu (bez uloženého nastavení) začít
   * průvodcem nastavení (#207); bez zadání hra jede rovnou.
   */
  readonly showGuideOnFirstLaunch?: boolean | undefined;
}

/**
 * Co hra právě dělá: autobus přijíždí a lidé vystupují a nastupují,
 * čeká se na odpověď, ukazuje se nový počet lidí po správné odpovědi, autobus odjíždí,
 * slaví se, nebo hra skončila.
 */
export type BusPhase = 'arriving' | 'waiting' | 'solved' | 'departing' | 'celebrating' | 'left';

export interface BusSession {
  /** Autobus přijede na první zastávku (scéna je připravená kreslit). */
  start(): void;
  /** Rozehraná (nebo první) zastávka. */
  stop(): BusStop;
  phase(): BusPhase;
  /** Dovystupovalo a donastupovalo se (dveře jsou zavřené, číselník už ožil)? */
  countingDone(): boolean;
  /**
   * Čísla nad dveřmi za celou zastávku (#209): kolik lidí vystoupilo
   * („−N“) a kolik nastoupilo („+N“); `null`, dokud dveřmi nikdo z nich
   * neprošel, a obě `null` od správné odpovědi (#210 AC2) a při odjezdu.
   */
  shownCounts(): ShownCounts;
  /**
   * Počet lidí ve štítku nad autobusem (#210): od zastavení počet, se
   * kterým autobus přijel, po správné odpovědi nový počet; `null`, dokud
   * autobus přijíždí, a od odjezdu.
   */
  busCount(): number | null;
  /** Je vidět nápověda (cestující s čísly)? */
  hintVisible(): boolean;
  /** Správná odpověď po správném ťuknutí (označené tlačítko), jinak `null`. */
  solvedAnswer(): number | null;
  starCount(): number;
  mapProgress(): MapProgress;
  shownMap(): MapMove | null;
  goalKeyReward(): KeyReward | null;
  /** Je číselník i štítek s počtem lidí schovaný kvůli kartě s mapou? */
  keypadHidden(): boolean;
  /** Ťuknutí kamkoli, když je vidět karta s mapou (#145 AC4). */
  tapMap(): MapTapOutcome;
  homeAvailable(): boolean;
  /** Dítě ťuklo na číslo v číselníku, nebo potvrdilo napsané číslo ✓. */
  answer(value: number): AnswerOutcome;
  /** Platné nastavení (rozsah a způsob odpovědi, #206). */
  settings(): BusSettings;
  /** Kolik míst má autobus podle nastavení (10, nebo 20). */
  seatCount(): number;
  /** Je otevřené nastavení? */
  settingsOpen(): boolean;
  /** Volby v otevřeném nastavení; zavřené `null`. */
  settingsChoice(): BusSettings | null;
  /** Rodič ťukl na volbu v otevřeném nastavení. */
  chooseSetting(change: Partial<BusSettings>): void;
  /** ✓ v nastavení: uloží volby a hra pokračuje. */
  confirmSettings(): void;
  /** Je otevřený průvodce nastavením (#207)? */
  guideOpen(): boolean;
  /** „Začít hrát“ v průvodci: uloží nastavení a autobus přijede na první zastávku. */
  finishGuide(chosen: BusSettings): void;
  /** Odchod z hry: zruší naplánované akce a ztiší zvuky. */
  leave(): void;
}

/** Čísla nad dveřmi: „−N“ za vystupující a „+N“ za nastupující, `null` = není vidět. */
export interface ShownCounts {
  readonly left: number | null;
  readonly boarded: number | null;
}

const NO_COUNTS: ShownCounts = { left: null, boarded: null };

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
  let settings: BusSettings = loadBusSettings(storage);
  /** Volby otevřeného nastavení; zavřené `null`. */
  let choice: BusSettings | null = null;
  const seats = (): number => settings.maxNumber;
  let stop: BusStop = nextStop(firstPassengers(random, seats()), null, random, seats());
  let phase: BusPhase = 'arriving';
  let mistakes = 0;
  let solvedAnswer: number | null = null;
  let shownCounts: ShownCounts = NO_COUNTS;
  let busCount: number | null = null;
  const activityLog = createActivityLog({
    storage,
    spec: BUS_OVERVIEW,
    today: options.today ?? (() => new Date()),
  });
  /** Zrušení všech naplánovaných akcí (vystupování, nastupování, další krok kola). */
  let pending: (() => void)[] = [];
  let rudyMoment: { readonly id: number } | null = null;
  let rudyMomentCount = 0;
  let rudyIsOpen = false;
  /** Průvodce čeká na otevření při startu, nebo je otevřený (#207). */
  let guideOpen = options.showGuideOnFirstLaunch === true && !hasSavedBusSettings(storage);

  const notify = (change: BusChange): void => options.onChange?.(change);

  const schedule = (ms: number, callback: () => void): void => {
    const cancel = timers.after(ms, () => {
      pending = pending.filter((other) => other !== cancel);
      callback();
    });
    pending.push(cancel);
  };

  const cancelAll = (): void => {
    for (const cancel of pending) {
      cancel();
    }
    pending = [];
  };

  const showKeypad = (): void => {
    phase = 'waiting';
    notify({ kind: 'keypadReady' });
  };

  /**
   * Každý cestující zahraje tón, když projde dveřmi; první vystupující
   * ukáže „−N“ a první nastupující „+N“ za celou zastávku (#209).
   */
  const scheduleCounting = (timeline: StopTimeline): void => {
    timeline.leftMs.forEach((ms, index) =>
      schedule(ms, () => {
        shownCounts = { ...shownCounts, left: stop.off };
        sounds.play('passengerLeft');
        notify({ kind: 'passengerLeft', index });
      }),
    );
    timeline.boardedMs.forEach((ms, index) =>
      schedule(ms, () => {
        shownCounts = { ...shownCounts, boarded: stop.on };
        sounds.play('passengerBoarded');
        notify({ kind: 'passengerBoarded', index });
      }),
    );
  };

  const startStop = (next: BusStop): void => {
    stop = next;
    phase = 'arriving';
    mistakes = 0;
    solvedAnswer = null;
    shownCounts = NO_COUNTS;
    busCount = null;
    notify({ kind: 'stopStarted', stop });
    const timeline = stopTimeline(stop);
    schedule(timeline.doorOpensMs, () => {
      busCount = stop.before;
      notify({ kind: 'busStopped', count: stop.before });
    });
    scheduleCounting(timeline);
    schedule(timeline.keypadMs, showKeypad);
  };

  /** Autobus odjede s cestujícími a přijede na další zastávku s novým počtem. */
  const depart = (): void => {
    if (phase === 'left') {
      return;
    }
    phase = 'departing';
    shownCounts = NO_COUNTS;
    busCount = null;
    notify({ kind: 'departing' });
    schedule(DEPART_MS, () => startStop(nextStop(passengersAfter(stop), stop, random, seats())));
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
    busCount = value;
    // Po odpovědi je vidět jen nový počet, čísla zastávky zmizí (#210 AC2).
    shownCounts = NO_COUNTS;
    sounds.play('correct');
    notify({ kind: 'solved', answer: value });
    schedule(SOLVED_PAUSE_MS, result.setCompleted ? celebrateWithRudy : depart);
  };

  const stopRudy = (): void => {
    if (rudyMoment === null) {
      return;
    }
    rudyMoment = null;
    rudyIsOpen = false;
    options.rudy?.stop();
  };

  /** Podržení kolečka: nastavení s uloženými volbami; zastávka, oslava ani karta se nedohrají. */
  const openSettings = (): void => {
    if (phase === 'left' || choice !== null || guideOpen) {
      return;
    }
    cancelAll();
    stopRudy();
    // Karta s mapou se zavře; krok na mapě je už započtený (#193).
    const mapWasShown = mapCard.stop();
    choice = settings;
    sounds.stopAll();
    if (mapWasShown) {
      notify({ kind: 'mapStopped' });
    }
    notify({ kind: 'settingsOpened' });
  };

  /**
   * Kolik lidí přijede na novou zastávku po nastavení: tolik, kolik jich
   * v autobuse je, jen když se změnil rozsah, přijede nový autobus.
   */
  const passengersAfterSettings = (rangeChanged: boolean): number => {
    if (rangeChanged) {
      return firstPassengers(random, seats());
    }
    const solved = phase === 'solved' || phase === 'departing' || phase === 'celebrating';
    return solved ? passengersAfter(stop) : stop.before;
  };

  /**
   * ✓: volby se uloží podle profilu (#206 AC2). Při plné řadě (10.
   * hvězdička nebo přerušená oslava) přijde oslava znovu od začátku. Jinak
   * začne nová zastávka, jen když se nastavení změnilo nebo se zastávka
   * nedohrála; beze změny při čekání na odpověď zůstane rozehraná zastávka.
   */
  const confirmSettings = (): void => {
    if (phase === 'left' || choice === null) {
      return;
    }
    const changed = !isSameSettings(choice, settings);
    const rangeChanged = choice.maxNumber !== settings.maxNumber;
    settings = choice;
    choice = null;
    saveBusSettings(storage, settings);
    notify({ kind: 'settingsClosed' });
    if (progress.earned >= STARS_PER_SET) {
      phase = 'solved';
      celebrateWithRudy();
    } else if (changed || phase !== 'waiting') {
      mapCard.resumeAnswers();
      startStop(nextStop(passengersAfterSettings(rangeChanged), null, random, seats()));
    }
  };

  /** „Začít hrát“: nastavení se uloží a autobus přijede s novými cestujícími. */
  const finishGuide = (chosen: BusSettings): void => {
    if (phase === 'left' || !guideOpen || !started) {
      return;
    }
    guideOpen = false;
    settings = chosen;
    saveBusSettings(storage, settings);
    notify({ kind: 'guideClosed' });
    startStop(nextStop(firstPassengers(random, seats()), null, random, seats()));
  };

  const answer = (value: number): AnswerOutcome => {
    if (
      phase !== 'waiting' ||
      choice !== null ||
      guideOpen ||
      rudyIsOpen ||
      mapCard.blocksAnswers()
    ) {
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

  const detachGear = options.attachSettingsGear?.(openSettings) ?? (() => undefined);
  prepareCelebrationIfDue();
  let started = false;

  return {
    start: () => {
      if (started || phase === 'left') {
        return;
      }
      started = true;
      if (guideOpen) {
        notify({ kind: 'guideOpened' });
        return;
      }
      startStop(stop);
    },
    stop: () => stop,
    phase: () => phase,
    countingDone: () => phase === 'waiting' || phase === 'solved' || phase === 'celebrating',
    hintVisible: () => mistakes >= HINT_AFTER_MISTAKES && phase !== 'departing',
    solvedAnswer: () => solvedAnswer,
    shownCounts: () => shownCounts,
    busCount: () => busCount,
    starCount: () => progress.earned,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    goalKeyReward: () => mapCard.goalKeyReward(),
    keypadHidden: () => mapCard.shownMove() !== null,
    tapMap: () => (choice === null ? mapCard.tap() : 'ignored'),
    homeAvailable: () => phase !== 'left' && choice === null && !guideOpen,
    answer,
    settings: () => settings,
    seatCount: seats,
    settingsOpen: () => choice !== null,
    settingsChoice: () => choice,
    chooseSetting: (change) => {
      if (choice !== null) {
        choice = { ...choice, ...change };
      }
    },
    confirmSettings,
    guideOpen: () => guideOpen,
    finishGuide,
    leave: () => {
      if (phase === 'left') {
        return;
      }
      phase = 'left';
      // Volby bez ✓ ani průvodce bez „Začít hrát“ se neuloží.
      choice = null;
      guideOpen = false;
      cancelAll();
      mapCard.leave();
      stopRudy();
      detachGear();
      sounds.stopAll();
    },
  };
}
