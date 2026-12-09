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
import type { AnswerOutcome } from '../../../shared/logic/stars';
import { createBusSession } from '../logic/busSession';
import type { BusChange, BusRudy, BusSession } from '../logic/busSession';
import type { BusSettings } from '../logic/busSettings';
import { BUS_SOUNDS } from '../logic/busSounds';
import { stopKind } from '../logic/busStops';
import type { BusWriting } from '../logic/busWriting';
import { createRecognizerLoading, loadDigitRecognizer } from '../logic/recognizerLoading';
import { dimSettingsGear } from '../ui/gearOpacity';
import { BusCallouts } from './BusCallouts';
import { BusKeypad } from './BusKeypad';
import { BusStageView } from './BusStageView';
import { BusWritingPad } from './BusWritingPad';
import { SettingsPanel } from './SettingsPanel';
import { SetupGuidePanel } from './SetupGuidePanel';
import { addDoorFrames, loadBusTextures } from './busTextures';

/** Jak dlouho letí hvězdička od odpovědi do řady. */
const STAR_FLIGHT_MS = 600;

/**
 * Jediná scéna hry Autobus (#202). Scéna jen kreslí a animuje; co se ve hře
 * děje (zastávka, odpovědi, nápověda, hvězdičky, oslava, nastavení,
 * uložení), řídí sezení `busSession.ts`. Nahoře sdílená řada hvězdiček, pod
 * ní scéna s autobusem (`BusStageView`, do 20 patrový) a číselník 0 až 10,
 * do 20 0 až 20 (`BusKeypad`), nebo podle nastavení okénka na psaní
 * (`BusWritingPad`, #206). Podržení kolečka stránky otevře nastavení pro
 * rodiče (`SettingsPanel`); při prvním spuštění v profilu se místo první
 * zastávky otevře průvodce nastavením (`SetupGuidePanel`, #207). Příklad
 * se neukazuje (#205): nad dveřmi naskočí „−N“ za všechny vystupující
 * a „+N“ za všechny nastupující, vidět až do odjezdu (#209), a když autobus
 * zastaví, je nad ním bílý štítek s počtem lidí, se kterými přijel; po
 * správné odpovědi se přepíše na nový počet (#210, `BusCallouts`). Rozložení se bere podle herní plochy (iPad,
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
  private writingPad: BusWritingPad | null = null;
  private settingsPanel: SettingsPanel | null = null;
  private setupGuide: SetupGuidePanel | null = null;
  /** Rozpoznávání psaných číslic se stáhne, až když je zvolené psaní (#206). */
  private readonly recognizerLoading = createRecognizerLoading(loadDigitRecognizer);
  private host: GameHost | undefined;
  /** Kdo sedí v autobuse (jen obrázek, počty hlídá sezení). */
  private seats: Seats = [];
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
      // Kolečko patří stránce: další hra ho dostane neztlumené.
      dimSettingsGear(false);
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
      mapProgress: host?.mapProgress,
      // Podržení kolečka stránky otevře nastavení (#206 AC1); bez stránky kolečko není.
      attachSettingsGear: host ? (open) => host.attachSettingsGear(open) : undefined,
      onChange: (change) => this.onSessionChange(change),
      showGuideOnFirstLaunch: true,
    });
    // Když se stahování rozpoznávání nepovede, okénka se vymění za číselník.
    this.recognizerLoading.onChange(() => {
      if (this.recognizerLoading.status() === 'failed') {
        this.relayout();
      }
    });
    host?.onLeave(() => this.session.leave());
    host?.setHomeAvailable(this.session.homeAvailable());
    this.starRow.paint();
    this.session.start();
    this.progressMap.prepare();
  }

  /**
   * Plocha na psaní se posouvá v čase každý snímek (rozpoznání 1 s po zvednutí
   * prstu) a průvodce hlídá pozdní odemčení zvuku (#216).
   */
  override update(time: number): void {
    this.writingPad?.update(time);
    this.setupGuide?.checkAudioUnlocked();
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
      case 'busStopped':
        this.callouts?.showBusCount(change.count, true);
        break;
      case 'passengerLeft':
      case 'passengerBoarded':
        this.showCounts(true);
        break;
      case 'keypadReady':
        this.keypad?.setEnabled(true);
        this.writingPad?.setEnabled(true);
        break;
      case 'solved':
        this.keypad?.markCorrect(change.answer);
        this.writingPad?.lock();
        this.callouts?.fadeOutStopCounts();
        this.callouts?.showBusCount(change.answer, true);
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
        this.callouts?.fadeOutCounts();
        this.keypad?.setEnabled(false);
        this.writingPad?.setEnabled(false);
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
      case 'settingsOpened':
        this.openSettingsPanel();
        break;
      case 'settingsClosed':
        this.closeSettingsPanel();
        break;
      case 'guideOpened':
        this.openSetupGuide();
        break;
      case 'guideClosed':
        this.closeSetupGuide();
        break;
    }
  }

  /** Nastavení pro rodiče přes celou plochu; kolečko je ztlumené a domeček schovaný. */
  private openSettingsPanel(): void {
    this.settingsPanel?.destroy();
    this.settingsPanel = new SettingsPanel(this, this.gameArea, {
      choice: () => this.session.settingsChoice(),
      choose: (change) => this.session.chooseSetting(change),
      confirm: () => this.session.confirmSettings(),
    });
    dimSettingsGear(true);
    this.host?.setHomeAvailable(this.session.homeAvailable());
  }

  /** Průvodce nastavením při prvním spuštění přes celou plochu, jako otevřené nastavení. */
  private openSetupGuide(): void {
    this.setupGuide?.close();
    this.setupGuide = new SetupGuidePanel(this, this.gameArea, (settings) =>
      this.session.finishGuide(settings),
    );
    dimSettingsGear(true);
    this.host?.setHomeAvailable(this.session.homeAvailable());
  }

  /** Po „Začít hrát“: kolečko a domeček jsou zpátky, autobus přijíždí na první zastávku. */
  private closeSetupGuide(): void {
    this.setupGuide?.close();
    this.setupGuide = null;
    dimSettingsGear(false);
    this.host?.setHomeAvailable(this.session.homeAvailable());
  }

  /** Po ✓: panel zmizí, kolečko a domeček jsou zpátky. Novou zastávku ohlásí sezení. */
  private closeSettingsPanel(): void {
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    dimSettingsGear(false);
    this.host?.setHomeAvailable(this.session.homeAvailable());
    this.starRow.paint();
  }

  /** Nastavení, podle kterého se kreslí ovládání: bez staženého rozpoznávání číselník. */
  private screenSettings(): BusSettings {
    const settings = this.session.settings();
    return { ...settings, answerInput: this.recognizerLoading.answerInput(settings) };
  }

  /** Nová zastávka: autobus přijede, lidé vystoupí a nastoupí; číselník je zatím pobledlý. */
  private startStop(): void {
    const stop = this.session.stop();
    this.recognizerLoading.stopStarted(this.session.settings());
    const plan = planStop(this.seats, stop, Math.random, this.session.seatCount());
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

  /**
   * Dítě potvrdilo napsané číslo ✓ (#206 AC4); vyhodnotí se jako ťuknutí
   * na číselník. Když se zrovna nepočítá, okénka se jen zhoupnou.
   */
  private onWrittenAnswer(value: number): AnswerOutcome {
    const outcome = this.session.answer(value);
    if (outcome === 'ignored') {
      this.writingPad?.sway();
    }
    return outcome;
  }

  /** Čísla zastávky nad dveřmi podle sezení (#209); u smíšené zastávky vedle sebe. */
  private showCounts(animate: boolean): void {
    const stop = this.session.stop();
    const mixed = stopKind(stop) === 'both';
    this.callouts?.showCounts(this.session.shownCounts(), mixed, animate);
  }

  /** Hvězdička vyletí ze štítku s novým počtem lidí nad autobusem do řady (#205 AC5, #210). */
  private flyStar(): void {
    const origin = this.callouts?.countPoint();
    if (origin) {
      this.starRow.flyToRow(origin, () => undefined);
    }
  }

  /**
   * Nakreslí scénu s autobusem, čísla nad ním a číselník nebo okénka na
   * psaní podle rozložení (bez animace zastávky; tu pustí `startStop`).
   * Štítek s počtem lidí od zastavení autobusu. `previousWriting` je rozepsaný
   * zápis, který má přežít otočení zařízení.
   */
  private drawScreen(previousWriting?: BusWriting): void {
    this.layout = layoutBusScreen(this.gameArea, this.screenSettings());
    this.stage?.destroy();
    this.stage = new BusStageView(this, this.layout.stage, this.layout.unitsPerCssPx, {
      onDoorOpened: () => this.tones.play(BUS_SOUNDS.door),
      onHintStep: () => this.tones.play(BUS_SOUNDS.hintCount),
    });
    this.callouts?.destroy();
    this.callouts = new BusCallouts(this, this.layout);
    this.showCounts(false);
    const busCount = this.session.busCount();
    if (busCount !== null) {
      this.callouts.showBusCount(busCount, false);
    }
    this.drawControls(previousWriting);
    const answer = this.session.solvedAnswer();
    if (answer !== null && this.session.phase() !== 'departing') {
      this.keypad?.markCorrect(answer);
      this.writingPad?.lock();
    }
    this.syncKeypadVisibility();
  }

  /** Číselník, nebo okénka na psaní podle rozložení. */
  private drawControls(previousWriting: BusWriting | undefined): void {
    this.keypad?.destroy();
    this.keypad = null;
    this.writingPad?.destroy();
    this.writingPad = null;
    const writing = this.layout.writing;
    if (writing !== null) {
      this.writingPad = new BusWritingPad(
        this,
        writing,
        this.layout.unitsPerCssPx,
        {
          answer: (value) => this.onWrittenAnswer(value),
          recognizer: () => this.recognizerLoading.recognizer(),
        },
        previousWriting,
      );
      this.writingPad.setEnabled(this.session.phase() === 'waiting');
      return;
    }
    this.keypad = new BusKeypad(this, this.layout, (value) => this.onKeyTapped(value));
    this.keypad.setEnabled(this.session.phase() === 'waiting');
  }

  /**
   * Během karty s mapou je číselník i štítek s počtem schovaný, jinak by
   * vyčnívaly po stranách karty.
   */
  private syncKeypadVisibility(): void {
    const hidden = this.session.keypadHidden();
    this.callouts?.setVisible(!hidden);
    this.keypad?.setVisible(!hidden);
    this.writingPad?.setHidden(hidden);
  }

  /** Otočení zařízení: stejná zastávka v novém rozložení, rozehraná animace skočí na konec. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.relayout();
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
    this.settingsPanel?.fitTo(this.gameArea);
    this.setupGuide?.fitTo(this.gameArea);
  }

  /**
   * Překreslí stejnou zastávku v novém rozložení (otočení zařízení, nebo
   * okénka vyměněná za číselník); rozehraná animace skočí na konec.
   */
  private relayout(): void {
    this.drawScreen(this.writingPad?.writing);
    if (this.session.phase() === 'departing') {
      this.stage?.showGone(this.seats);
    } else {
      this.stage?.showParked(this.plan?.leaving ?? this.seats);
      if (this.session.hintVisible()) {
        this.stage?.showHint(false);
      }
    }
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
