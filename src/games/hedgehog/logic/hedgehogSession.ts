/**
 * Sezení hry Ježek (#213), bez Phaseru: přání ježka, jablka v košíku,
 * přijetí jablka do misky, počítání nahlas, papání, hvězdičky, oslava po
 * 10. hvězdičce, opakování přání a uložení postupu. Scéna jen kreslí, co
 * sezení ohlásí (`onChange`), a předává dotyky: kam dítě jablko pustilo,
 * rozhoduje scéna podle cílové plochy z rozložení.
 *
 * Kolo (AC1–AC4): ježek řekne přání (1 až 5 jablek), košík má o 2 jablka
 * víc. Jablko puštěné u ježka se přijme, hlas řekne další číslo. Jablko
 * mimo cílovou plochu, přerušené tažení a jablko navíc se vrátí do košíku
 * bez chybového tónu; u jablka navíc ježek jen vlídně zavrtí hlavou (nic
 * neříká, aby se neutnul hlas). Po posledním jablku dozní poslední číslo, ježek
 * papá („Mňam, děkuju!“), přibude hvězdička a 1 až 2 s po přijetí
 * posledního jablka začne nové kolo s jiným přáním.
 *
 * Opakování přání (AC5): ťuknutí na ježka přání zopakuje, jen dokud ježek
 * na jablka čeká (po posledním jablku už ne). Po 10 s bez
 * dotyku (od konce věty nebo posledního dotyku, co bylo později) ho ježek
 * jednou zopakuje sám; dokud dítě drží jablko, odpočet neběží. Přání,
 * které Safari kvůli zamčenému zvuku nepřehrál, zazní po odemčení zvuku nebo po dotyku (#216).
 *
 * Oslava (AC6, #217): po 10. hvězdičce se krok na společné mapě profilu
 * započte a uloží hned (#193). Pak Rudy, po jeho odchodu melodie
 * a konfety a karta s mapou (sdílené `mapCardFlow.ts`) jako v Autobusu:
 * hvězdičky doletí do mapy (řada je prázdná) a nové kolo začne až po
 * zavření karty. Klíče nejsou (#212).
 */

import { CELEBRATION_TO_MAP_MS, createMapCardFlow } from '../../../shared/logic/mapCardFlow';
import type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';
import type { MapMove, MapProgress, MapProgressStore } from '../../../shared/logic/progressMap';
import { createStarProgress, starsAfterTap } from '../../../shared/logic/stars';
import type { StarProgress } from '../../../shared/logic/stars';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import { openMapProgress } from '../../../shared/storage/mapProgressStorage';
import { loadProgress, saveProgress } from '../storage/progressStorage';
import { numberLine, wishLine } from './hedgehogLines';
import type { HedgehogLineId } from './hedgehogLines';
import type { HedgehogSoundName } from './hedgehogSounds';
import { basketSize, nextWish } from './hedgehogWishes';

export type { HedgehogSoundName } from './hedgehogSounds';
export type { MapTapOutcome } from '../../../shared/logic/mapCardFlow';

/** Po kolika ms bez dotyku ježek přání sám zopakuje (AC5). */
export const IDLE_REPEAT_MS = 10_000;
/** Nejpozději tolik ms po posledním jablku začne ježek papat, i když věta nedohrála. */
export const EATING_LATEST_MS = 1000;
/** Za kolik ms od začátku papání přibude hvězdička. */
export const STAR_AFTER_EATING_MS = 400;
/** Nové kolo začne nejdřív a nejpozději tolik ms po přijetí posledního jablka (AC4). */
export const NEXT_ROUND_EARLIEST_MS = 1000;
export const NEXT_ROUND_LATEST_MS = 2000;
/** Od kolikáté hvězdičky v řadě se dopředu stahuje oslava Rudyho. */
export const PREPARE_CELEBRATION_FROM_STARS = 8;

/** Kde jablko je: v košíku, v prstu dítěte, nebo v misce u ježka. */
export type AppleState = 'basket' | 'dragged' | 'bowl';

/** Co se stalo s puštěným jablkem. */
export type ReleaseOutcome = 'accepted' | 'returned' | 'refused' | 'ignored';

/**
 * Co hra právě dělá: čeká na jablka, dozní poslední číslo, ježek papá,
 * oslava, nebo hra skončila.
 */
export type HedgehogPhase = 'waiting' | 'lastNumber' | 'eating' | 'celebrating' | 'left';

/** Co se ve hře změnilo; scéna to nakreslí. */
export type HedgehogChange =
  | { readonly kind: 'roundStarted'; readonly wish: number }
  | { readonly kind: 'wishSpoken' }
  | { readonly kind: 'appleGrabbed'; readonly apple: number }
  | { readonly kind: 'appleAccepted'; readonly apple: number; readonly count: number }
  | { readonly kind: 'appleReturned'; readonly apple: number }
  | { readonly kind: 'appleRefused'; readonly apple: number }
  | { readonly kind: 'eatingStarted' }
  | { readonly kind: 'starAdded' }
  | { readonly kind: 'celebrationStarted' }
  /** Hvězdičky doletěly do karty s mapou: řada je prázdná. */
  | { readonly kind: 'celebrationEnded' }
  /** Karta s mapou se ukázala s krokem `shownMap()` (#217). */
  | { readonly kind: 'mapShown' }
  /** Karta s mapou se zavřela (sama, nebo ťuknutím); hned začne nové kolo. */
  | { readonly kind: 'mapHidden' };

/**
 * Hlas ježka. `play` vrátí `false`, když věta nezazněla (Safari ještě
 * nepovolil zvuk); jinak zavolá `onEnded`, až věta dohraje (i když se
 * přehrání nepovede). Přerušená věta `onEnded` volat nemusí.
 */
export interface HedgehogVoice {
  play(line: HedgehogLineId, onEnded: () => void): boolean;
  stop(): void;
}

export interface HedgehogSounds {
  play(name: HedgehogSoundName): void;
  stopAll(): void;
}

export interface HedgehogTimers {
  /** Zavolá `callback` za `ms`; vrátí zrušení. */
  after(ms: number, callback: () => void): () => void;
}

/** Co Rudy hře ohlásí: ukázal se, nebo odešel (i když se neukázal). */
export interface HedgehogRudyEvents {
  onOpened(): void;
  onClosed(): void;
}

/** Panda Rudy s oslavou po 10. hvězdičce (#186); nestažený zavolá rovnou `onClosed`. */
export interface HedgehogRudy {
  celebrate(events: HedgehogRudyEvents): void;
  /** Stáhne oslavu dopředu, aby se pak Rudy ukázal hned. */
  prepare(): void;
  /** Čekající Rudy se neukáže a ten, který je vidět, odejde (odchod z hry). */
  stop(): void;
}

export interface HedgehogSessionOptions {
  /** Úložiště hry aktivního profilu; bez něj se hvězdičky pamatují jen v paměti. */
  readonly storage?: KeyValueStorage | undefined;
  readonly random: () => number;
  readonly voice: HedgehogVoice;
  readonly sounds: HedgehogSounds;
  readonly timers: HedgehogTimers;
  /** Panda Rudy; bez ní oslava začne hned po 10. hvězdičce. */
  readonly rudy?: HedgehogRudy | undefined;
  /** Mapa postupu aktivního profilu, společná všem hrám (#193); bez ní jen v paměti. */
  readonly mapProgress?: MapProgressStore | undefined;
  readonly onChange?: ((change: HedgehogChange) => void) | undefined;
}

export interface HedgehogSession {
  /** Začne první kolo (ježek řekne přání). */
  start(): void;
  /** Kolik jablek ježek v tomto kole chce. */
  wish(): number;
  /** Kolik jablek už je v misce. */
  fed(): number;
  /** Jablka kola: košík má přání + 2 jablka. */
  apples(): readonly AppleState[];
  starCount(): number;
  phase(): HedgehogPhase;
  /** Kde stojí značka na společné mapě profilu (#217). */
  mapProgress(): MapProgress;
  /** Krok, který ukazuje karta s mapou; `null`, když karta není vidět. */
  shownMap(): MapMove | null;
  /** Ťuknutí na kartu s mapou: zavře ji až po doběhnutí animace (#145 AC4). */
  tapMap(): MapTapOutcome;
  /** Dítě chytilo jablko v košíku; `false`, když teď nejde. */
  grab(apple: number): boolean;
  /** Dítě pustilo jablko; `inDropZone`, když v cílové ploše u ježka. */
  release(apple: number, inDropZone: boolean): ReleaseOutcome;
  /** Tažení se přerušilo (prst sjel z obrazovky, systém zrušil dotyk). */
  cancelDrag(apple: number): void;
  /** Ťuknutí na ježka zopakuje přání. */
  tapHedgehog(): void;
  /** Dítě se dotklo obrazovky (kdekoli): odpočet nečinnosti začne znovu. */
  touch(): void;
  /**
   * Zvuk se odemkl (Safari ho pustí až chvíli po ťuknutí v menu, #216).
   * Přání, které se kvůli zamčenému zvuku nepřehrálo, zazní hned; jinak
   * nic. Scéna ho volá v každém snímku, je to jen kontrola stavu.
   */
  audioReady(): void;
  /** Odchod z hry: zruší naplánované akce a ztiší hlas i zvuky. */
  leave(): void;
}

export function createHedgehogSession(options: HedgehogSessionOptions): HedgehogSession {
  const { storage, random, voice, sounds, timers } = options;
  let progress: StarProgress = loadProgress(storage);
  let phase: HedgehogPhase = 'waiting';
  let started = false;
  let wish = nextWish(null, random);
  let apples: AppleState[] = [];
  let fed = 0;

  /** Naplánované akce kola (papání, hvězdička, nové kolo, oslava). */
  let roundTimers: Array<() => void> = [];
  let cancelIdle: (() => void) | null = null;

  /** Číslo poslední spuštěné věty; konec starší (přerušené) věty se nepočítá. */
  let lineToken = 0;
  let speaking = false;
  /** Zaznělo v kole přání aspoň jednou? Teprve pak běží odpočet nečinnosti. */
  let wishPlayed = false;
  /** Přání nezaznělo kvůli zamčenému zvuku; zazní po odemčení zvuku nebo po dotyku (#216). */
  let wishPending = false;
  /** Zopakoval už ježek v tomto kole přání sám? */
  let autoRepeated = false;

  /** Po posledním jablku: uplynula nejkratší pauza a dohrálo poděkování? */
  let earliestPassed = false;
  let thanksDone = false;
  let starGiven = false;
  let rowCompleted = false;

  /** Rudy, o kterého hra požádala a který ještě neodešel. */
  let rudyMoment = 0;
  let rudyWaiting = false;

  const notify = (change: HedgehogChange): void => options.onChange?.(change);

  const schedule = (ms: number, callback: () => void): void => {
    roundTimers.push(timers.after(ms, callback));
  };

  const clearRoundTimers = (): void => {
    const pending = roundTimers;
    roundTimers = [];
    for (const cancel of pending) {
      cancel();
    }
  };

  const stopIdle = (): void => {
    cancelIdle?.();
    cancelIdle = null;
  };

  const isDragging = (): boolean => apples.includes('dragged');

  /**
   * Odpočet nečinnosti od teď: jen v rozehraném kole, po zaznělém přání,
   * když ježek zrovna nemluví, dítě nedrží jablko a přání se v kole samo
   * ještě neopakovalo.
   */
  const restartIdle = (): void => {
    stopIdle();
    if (phase !== 'waiting' || autoRepeated || !wishPlayed || speaking || isDragging()) {
      return;
    }
    cancelIdle = timers.after(IDLE_REPEAT_MS, () => {
      cancelIdle = null;
      autoRepeated = true;
      speakWish();
    });
  };

  /**
   * Spustí větu; `onEnd` se zavolá, až dohraje (ne když ji přerušila jiná).
   * Vrátí `false`, když věta nezazněla (zamčený zvuk).
   */
  const speak = (line: HedgehogLineId, onEnd?: () => void): boolean => {
    lineToken += 1;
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
    }
    return played;
  };

  function speakWish(): void {
    if (speak(wishLine(wish))) {
      wishPlayed = true;
      wishPending = false;
      notify({ kind: 'wishSpoken' });
    } else {
      wishPending = true;
    }
  }

  const startRound = (): void => {
    clearRoundTimers();
    stopIdle();
    wish = started ? nextWish(wish, random) : wish;
    started = true;
    apples = Array.from({ length: basketSize(wish) }, (): AppleState => 'basket');
    fed = 0;
    phase = 'waiting';
    wishPlayed = false;
    wishPending = false;
    autoRepeated = false;
    earliestPassed = false;
    thanksDone = false;
    starGiven = false;
    rowCompleted = false;
    notify({ kind: 'roundStarted', wish });
    speakWish();
  };

  const prepareCelebrationIfDue = (): void => {
    if (phase !== 'left' && progress.earned >= PREPARE_CELEBRATION_FROM_STARS) {
      options.rudy?.prepare();
    }
  };

  const giveStar = (): void => {
    if (starGiven) {
      return;
    }
    starGiven = true;
    const result = starsAfterTap(progress, 'correct');
    progress = result.progress;
    rowCompleted = result.setCompleted;
    // Plná řada se uloží taky: po zavření uprostřed oslavy začne prázdná řada.
    saveProgress(storage, progress);
    if (rowCompleted) {
      // Krok na mapě se započte a uloží hned, ještě před oslavou (#87 AC4, #217 AC4).
      mapCard.step();
    }
    sounds.play('star');
    notify({ kind: 'starAdded' });
    prepareCelebrationIfDue();
  };

  /** Hvězdičky doletěly do mapy (nebo se karta neukázala): řada je prázdná. */
  const landStars = (): void => {
    progress = createStarProgress();
    saveProgress(storage, progress);
    notify({ kind: 'celebrationEnded' });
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
    if (phase !== 'celebrating') {
      return;
    }
    if (!mapCard.show()) {
      landStars();
      startRound();
    }
  };

  const startCelebration = (): void => {
    if (phase !== 'celebrating') {
      return;
    }
    sounds.play('celebration');
    notify({ kind: 'celebrationStarted' });
    schedule(CELEBRATION_TO_MAP_MS, showMap);
  };

  /** Jablka v prstu se vrátí do košíku (jako přerušené tažení), aby nezmizela pod kartou. */
  const returnDraggedApples = (): void => {
    apples.forEach((state, apple) => {
      if (state === 'dragged') {
        apples[apple] = 'basket';
        sounds.play('roll');
        notify({ kind: 'appleReturned', apple });
      }
    });
  };

  /** Plná řada: nejdřív Rudy, po jeho odchodu melodie a konfety. */
  const celebrate = (): void => {
    phase = 'celebrating';
    stopIdle();
    returnDraggedApples();
    const rudy = options.rudy;
    if (rudy === undefined) {
      startCelebration();
      return;
    }
    rudyMoment += 1;
    const moment = rudyMoment;
    rudyWaiting = true;
    rudy.celebrate({
      onOpened: () => undefined,
      onClosed: () => {
        if (moment !== rudyMoment || !rudyWaiting) {
          return;
        }
        rudyWaiting = false;
        startCelebration();
      },
    });
  };

  const beginEating = (): void => {
    if (phase !== 'lastNumber') {
      return;
    }
    phase = 'eating';
    notify({ kind: 'eatingStarted' });
    if (!speak('thanks', onThanksEnded)) {
      onThanksEnded();
    }
    schedule(STAR_AFTER_EATING_MS, giveStar);
  };

  const endRound = (): void => {
    if (phase !== 'lastNumber' && phase !== 'eating') {
      return;
    }
    beginEating();
    giveStar();
    if (rowCompleted) {
      celebrate();
    } else {
      startRound();
    }
  };

  function onThanksEnded(): void {
    thanksDone = true;
    if (earliestPassed) {
      endRound();
    }
  }

  /** Poslední chybějící jablko: dozní číslo, ježek papá, hvězdička, nové kolo. */
  const finishRound = (): void => {
    phase = 'lastNumber';
    stopIdle();
    schedule(EATING_LATEST_MS, beginEating);
    schedule(NEXT_ROUND_EARLIEST_MS, () => {
      earliestPassed = true;
      if (thanksDone) {
        endRound();
      }
    });
    schedule(NEXT_ROUND_LATEST_MS, endRound);
    if (!speak(numberLine(fed), beginEating)) {
      beginEating();
    }
  };

  const accept = (apple: number): ReleaseOutcome => {
    apples[apple] = 'bowl';
    fed += 1;
    sounds.play('drop');
    notify({ kind: 'appleAccepted', apple, count: fed });
    if (fed >= wish) {
      finishRound();
    } else {
      speak(numberLine(fed));
      restartIdle();
    }
    return 'accepted';
  };

  /**
   * Jablko navíc: vrátí se do košíku a ježek vlídně zavrtí hlavou. Ježek
   * nic neříká, aby poslední číslo i poděkování vždy dohrály celé.
   */
  const refuse = (apple: number): ReleaseOutcome => {
    apples[apple] = 'basket';
    sounds.play('roll');
    notify({ kind: 'appleRefused', apple });
    return 'refused';
  };

  const isApple = (apple: number): boolean =>
    Number.isInteger(apple) && apple >= 0 && apple < apples.length;

  return {
    start: () => {
      if (!started && phase !== 'left') {
        prepareCelebrationIfDue();
        startRound();
      }
    },
    wish: () => wish,
    fed: () => fed,
    apples: () => apples,
    starCount: () => progress.earned,
    phase: () => phase,
    mapProgress: () => mapCard.mapProgress(),
    shownMap: () => mapCard.shownMove(),
    tapMap: () => mapCard.tap(),
    grab: (apple) => {
      const blocked = phase === 'celebrating' || phase === 'left' || mapCard.blocksAnswers();
      if (blocked || !isApple(apple)) {
        return false;
      }
      if (apples[apple] !== 'basket') {
        return false;
      }
      apples[apple] = 'dragged';
      stopIdle();
      sounds.play('grab');
      notify({ kind: 'appleGrabbed', apple });
      return true;
    },
    release: (apple, inDropZone) => {
      if (phase === 'left' || !isApple(apple) || apples[apple] !== 'dragged') {
        return 'ignored';
      }
      let outcome: ReleaseOutcome;
      if (!inDropZone) {
        apples[apple] = 'basket';
        sounds.play('roll');
        notify({ kind: 'appleReturned', apple });
        outcome = 'returned';
      } else if (phase === 'waiting' && fed < wish) {
        outcome = accept(apple);
      } else {
        outcome = refuse(apple);
      }
      restartIdle();
      return outcome;
    },
    cancelDrag: (apple) => {
      if (phase === 'left' || !isApple(apple) || apples[apple] !== 'dragged') {
        return;
      }
      apples[apple] = 'basket';
      sounds.play('roll');
      notify({ kind: 'appleReturned', apple });
      restartIdle();
    },
    tapHedgehog: () => {
      // Po posledním jablku (číslo, papání, pauza) přání nezazní, nic se neutne.
      if (phase === 'waiting') {
        speakWish();
      }
    },
    audioReady: () => {
      if (wishPending && phase === 'waiting') {
        speakWish();
      }
    },
    touch: () => {
      if (phase === 'left') {
        return;
      }
      if (wishPending && phase === 'waiting') {
        speakWish();
      }
      restartIdle();
    },
    leave: () => {
      if (phase === 'left') {
        return;
      }
      phase = 'left';
      clearRoundTimers();
      stopIdle();
      // Krok na mapě je už uložený (#217 AC4), karta se jen zastaví.
      mapCard.leave();
      if (rudyWaiting) {
        rudyWaiting = false;
        options.rudy?.stop();
      }
      voice.stop();
      sounds.stopAll();
    },
  };
}
