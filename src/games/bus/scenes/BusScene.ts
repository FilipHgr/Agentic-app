import Phaser from 'phaser';

import { sharedToneContext } from '../../../shared/audio/sharedAudio';
import { createTonePlayer } from '../../../shared/audio/tonePlayer';
import { GAME_HOST_KEY, isGameHost } from '../../../shared/logic/gameHost';
import type { GameHost } from '../../../shared/logic/gameHost';
import { ABOVE_MAP_DEPTH } from '../../../shared/logic/mapDepths';
import { gameAreaFor } from '../../../shared/logic/viewportLayout';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import { Confetti } from '../../../shared/ui/Confetti';
import { MapCardScreen } from '../../../shared/ui/MapCardScreen';
import { MapStarRow } from '../../../shared/ui/MapStarRow';
import { RudyMoments } from '../../../shared/ui/rudyMoments';
import { followCanvasResolution } from '../../../shared/ui/sharpCanvas';
import { GAME_AREA_KEY } from '../../../shared/ui/viewport';
import { BUS_GAME_AREA_FIT, layoutBusScreen } from '../logic/busLayout';
import type { BusScreenLayout } from '../logic/busLayout';
import { planStop } from '../logic/busPassengers';
import type { Seats, StopPlan } from '../logic/busPassengers';
import { createBusSession } from '../logic/busSession';
import type { BusChange, BusRudy, BusSession } from '../logic/busSession';
import { BUS_SOUNDS } from '../logic/busSounds';
import { BUS_SEATS, stopKind } from '../logic/busStops';
import { BusCallouts } from './BusCallouts';
import { BusKeypad } from './BusKeypad';
import { BusStageView } from './BusStageView';
import { addDoorFrames, loadBusTextures } from './busTextures';

/** Jak dlouho letí hvězdička od odpovědi do řady. */
const STAR_FLIGHT_MS = 600;

/**
 * Jediná scéna hry Autobus (#202). Scéna jen kreslí a animuje; co se ve hře
 * děje (zastávka, odpovědi, nápověda, hvězdičky, oslava, uložení), řídí
 * sezení `busSession.ts`. Nahoře sdílená řada hvězdiček, pod ní scéna
 * s autobusem (`BusStageView`) a číselník 0 až 10 (`BusKeypad`). Příklad
 * se neukazuje (#205): nad dveřmi naskočí „−N“ za všechny vystupující
 * a „+N“ za všechny nastupující, vidět až do odjezdu (#209), a po správné
 * odpovědi je nad autobusem velké zelené číslo (`BusCallouts`). Rozložení se bere podle herní plochy (iPad,
 * telefon na šířku i na výšku) a po otočení se překreslí bez nové
 * zastávky. Po 10. hvězdičce Rudy, konfety a karta se společnou mapou
 * postupu jako ve Znaménkách. Rudy je zatím bez hlasu: nahrávky všech
 * replik Rudyho mají dohromady limit 250 KB (hlídá ho test nahrávek
 * v Počítání) a další repliky by ho překročily; hlas Autobusu je
 * samostatný úkol se zvýšením limitu.
 * Obrázky hry se stáhnou v `preload`, tedy až po otevření hry.
 */
export class BusScene extends Phaser.Scene {
  private session!: BusSession;
  private gameArea: GameArea = gameAreaFor(undefined, BUS_GAME_AREA_FIT);
  private layout: BusScreenLayout = layoutBusScreen(this.gameArea);
  private stage: BusStageView | null = null;
  private callouts: BusCallouts | null = null;
  private keypad: BusKeypad | null = null;
  private host: GameHost | undefined;
  /** Kdo sedí v autobuse (jen obrázek, počty hlídá sezení). */
  private seats: Seats = Array.from({ length: BUS_SEATS }, () => null);
  /** Plán rozehrané zastávky. */
  private plan: StopPlan | null = null;
  private readonly tones = createTonePlayer(sharedToneContext);
  private readonly starRow = new MapStarRow(
    this,
    () => this.layout.stars,
    () => ({ earned: this.session.starCount() }),
    STAR_FLIGHT_MS,
  );
  private readonly confetti = new Confetti(this, ABOVE_MAP_DEPTH);
  private readonly progressMap = new MapCardScreen(this, {
    gameArea: () => this.gameArea,
    fit: BUS_GAME_AREA_FIT,
    host: () => this.host,
    source: () => ({
      shownMove: () => this.session.shownMap(),
      goalKeyReward: () => this.session.goalKeyReward(),
      mapProgress: () => this.session.mapProgress(),
      tap: () => this.session.tapMap(),
    }),
  });
  private rudy!: RudyMoments;

  constructor() {
    super('bus');
  }

  preload(): void {
    this.progressMap.preload();
    loadBusTextures(this);
  }

  create(): void {
    followCanvasResolution(this);
    addDoorFrames(this);
    this.gameArea = this.readGameArea();
    this.registry.events.on(`changedata-${GAME_AREA_KEY}`, this.onGameAreaChanged, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${GAME_AREA_KEY}`, this.onGameAreaChanged, this);
      this.session.leave();
    });

    const host = this.readHost();
    this.host = host;
    this.rudy = new RudyMoments(this);
    // Než sezení ohlásí první zastávku, musí být nakreslená obrazovka.
    this.layout = layoutBusScreen(this.gameArea);
    this.starRow.create();
    this.session = createBusSession({
      storage: host?.storage,
      random: Math.random,
      sounds: {
        play: (name) => this.tones.play(BUS_SOUNDS[name]),
        stopAll: () => this.tones.stopAll(),
      },
      timers: {
        after: (ms, callback) => {
          const timer = this.time.delayedCall(ms, callback);
          return () => timer.remove(false);
        },
      },
      rudy: this.sessionRudy(),
      keyRewards: host?.keyRewards,
      mapProgress: host?.mapProgress,
      onChange: (change) => this.onSessionChange(change),
    });
    host?.onLeave(() => this.session.leave());
    host?.setHomeAvailable(this.session.homeAvailable());
    this.starRow.paint();
    this.session.start();
    this.progressMap.prepare();
  }

  /** Rudy oslaví po 10. hvězdičce přímo na obrazovce (#186), zatím bez hlasu (limit 250 KB). */
  private sessionRudy(): BusRudy {
    const rudy = this.rudy;
    return {
      celebrate: (events) =>
        rudy.celebrate({ onOpened: () => events.onOpened(), onClosed: () => events.onClosed() }),
      prepare: () => rudy.prepare(),
      stop: () => rudy.stop(),
    };
  }

  private readHost(): GameHost | undefined {
    const stored: unknown = this.registry.get(GAME_HOST_KEY);
    return isGameHost(stored) ? stored : undefined;
  }

  private readGameArea(): GameArea {
    const stored: unknown = this.registry.get(GAME_AREA_KEY);
    return isGameArea(stored) ? stored : gameAreaFor(undefined, BUS_GAME_AREA_FIT);
  }

  private onSessionChange(change: BusChange): void {
    switch (change.kind) {
      case 'stopStarted':
        this.startStop();
        break;
      case 'passengerLeft':
      case 'passengerBoarded':
        this.showCounts(true);
        break;
      case 'keypadReady':
        this.keypad?.setEnabled(true);
        break;
      case 'solved':
        this.keypad?.markCorrect(change.answer);
        this.callouts?.showAnswer(change.answer, true);
        this.stage?.hideHint();
        this.flyStar();
        break;
      case 'wrong':
        this.keypad?.markWrong(change.answer, this.layout.unitsPerCssPx);
        break;
      case 'hintShown':
        this.stage?.showHint(true);
        break;
      case 'departing':
        this.callouts?.hideAnswer();
        this.callouts?.fadeOutCounts();
        this.keypad?.setEnabled(false);
        this.keypad?.resetLooks();
        this.stage?.depart();
        break;
      case 'celebrationStarted':
        this.confetti.throw(this.gameArea, this.layout.unitsPerCssPx);
        break;
      case 'celebrationEnded':
        this.starRow.stopMapFlight();
        this.starRow.paint();
        break;
      case 'mapShown':
        this.progressMap.show(this.starRow);
        this.syncKeypadVisibility();
        break;
      case 'mapHidden':
        this.confetti.forget();
        this.progressMap.hide();
        this.syncKeypadVisibility();
        break;
      case 'mapStopped':
        this.confetti.clear();
        this.starRow.stopMapFlight();
        this.progressMap.hide();
        this.syncKeypadVisibility();
        break;
    }
  }

  /** Nová zastávka: autobus přijede, lidé vystoupí a nastoupí; číselník je zatím pobledlý. */
  private startStop(): void {
    const stop = this.session.stop();
    const plan = planStop(this.seats, stop, Math.random);
    this.plan = plan;
    this.seats = plan.leaving;
    this.drawScreen();
    this.stage?.playStop(plan);
  }

  /**
   * Ťuknutí na číslo. Když se zrovna nepočítá (lidé ještě vystupují nebo
   * zavřené, autobus odjíždí), tlačítko se jen tiše zhoupne.
   */
  private onKeyTapped(value: number): void {
    if (this.session.answer(value) === 'ignored') {
      this.keypad?.sway(value);
    }
  }

  /** Čísla zastávky nad dveřmi podle sezení (#209); u smíšené zastávky vedle sebe. */
  private showCounts(animate: boolean): void {
    const stop = this.session.stop();
    const mixed = stopKind(stop) === 'both';
    this.callouts?.showCounts(this.session.shownCounts(), mixed, animate);
  }

  /** Hvězdička vyletí ze zeleného čísla nad autobusem do řady (#205 AC5). */
  private flyStar(): void {
    const origin = this.callouts?.answerPoint();
    if (origin) {
      this.starRow.flyToRow(origin, () => undefined);
    }
  }

  /**
   * Nakreslí scénu s autobusem, čísla nad ním a číselník podle rozložení
   * (bez animace zastávky; tu pustí `startStop`). Zelené číslo jen po
   * správné odpovědi.
   */
  private drawScreen(): void {
    this.layout = layoutBusScreen(this.gameArea);
    this.stage?.destroy();
    this.stage = new BusStageView(this, this.layout.stage, this.layout.unitsPerCssPx, {
      onDoorOpened: () => this.tones.play(BUS_SOUNDS.door),
      onHintStep: () => this.tones.play(BUS_SOUNDS.hintCount),
    });
    this.callouts?.destroy();
    this.callouts = new BusCallouts(this, this.layout);
    this.showCounts(false);
    this.keypad?.destroy();
    this.keypad = new BusKeypad(this, this.layout, (value) => this.onKeyTapped(value));
    this.keypad.setEnabled(this.session.phase() === 'waiting');
    const answer = this.session.solvedAnswer();
    if (answer !== null && this.session.phase() !== 'departing') {
      this.callouts.showAnswer(answer, false);
      this.keypad.markCorrect(answer);
    }
    this.syncKeypadVisibility();
  }

  /**
   * Během karty s mapou je číselník i zelené číslo schované, jinak by
   * vyčnívaly po stranách karty.
   */
  private syncKeypadVisibility(): void {
    const hidden = this.session.keypadHidden();
    this.callouts?.setVisible(!hidden);
    this.keypad?.setVisible(!hidden);
  }

  /** Otočení zařízení: stejná zastávka v novém rozložení, rozehraná animace skočí na konec. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.drawScreen();
    if (this.session.phase() === 'departing') {
      this.stage?.showGone(this.seats);
    } else {
      this.stage?.showParked(this.plan?.leaving ?? this.seats);
      if (this.session.hintVisible()) {
        this.stage?.showHint(false);
      }
    }
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
  }
}

/** Je hodnota z registru herní plocha? */
function isGameArea(value: unknown): value is GameArea {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const area = value as Partial<GameArea>;
  return (
    typeof area.mode === 'string' &&
    typeof area.width === 'number' &&
    typeof area.height === 'number' &&
    typeof area.scale === 'number'
  );
}
