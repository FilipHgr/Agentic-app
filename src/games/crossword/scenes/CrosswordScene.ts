import Phaser from 'phaser';

import { isSharedAudioUnlocked, sharedToneContext } from '../../../shared/audio/sharedAudio';
import { createTonePlayer } from '../../../shared/audio/tonePlayer';
import { GAME_HOST_KEY, isGameHost } from '../../../shared/logic/gameHost';
import type { GameHost } from '../../../shared/logic/gameHost';
import { ABOVE_MAP_DEPTH } from '../../../shared/logic/mapDepths';
import { gameAreaFor } from '../../../shared/logic/viewportLayout';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import { currentLanguage } from '../../../shared/texts/languages';
import { Confetti } from '../../../shared/ui/Confetti';
import { MapCardScreen } from '../../../shared/ui/MapCardScreen';
import { MapStarRow } from '../../../shared/ui/MapStarRow';
import { RudyMoments } from '../../../shared/ui/rudyMoments';
import { followCanvasResolution } from '../../../shared/ui/sharpCanvas';
import { GAME_AREA_KEY } from '../../../shared/ui/viewport';
import type { StrokePoint } from '../../../shared/logic/strokes';
import {
  CROSSWORD_GAME_AREA_FIT,
  layoutCrosswordScreen,
  touchTargetAt,
} from '../logic/crosswordLayout';
import type { CrosswordScreenLayout } from '../logic/crosswordLayout';
import { puzzleLineIds } from '../logic/crosswordLines';
import { crosswordFor, crosswordsFor, languagePictures } from '../logic/crosswordPuzzle';
import type { CrosswordPicture, CrosswordPuzzle } from '../logic/crosswordPuzzle';
import { createCrosswordSession } from '../logic/crosswordSession';
import type {
  CrosswordChange,
  CrosswordRecognizer,
  CrosswordRudy,
  CrosswordSession,
  TouchTarget,
} from '../logic/crosswordSession';
import { CROSSWORD_SOUNDS } from '../logic/crosswordSounds';
import { dimSettingsGear } from '../ui/gearOpacity';
import { CrosswordGrid } from './CrosswordGrid';
import { SettingsPanel } from './SettingsPanel';
import { WordPicture } from './WordPicture';
import { WritingInk } from './WritingInk';
import { loadCrosswordTextures } from './crosswordTextures';
import { createCrosswordVoicePlayer } from './crosswordVoicePlayer';
import type { CrosswordVoicePlayer } from './crosswordVoicePlayer';

/** Jak dlouho letí hvězdička z hotového slova do řady. */
const STAR_FLIGHT_MS = 600;
/** Kolik prstů navíc hra sleduje (aby poznala druhý prst a nepočítala ho, AC6). */
const EXTRA_POINTERS = 2;
/** Body tahu blíž než tolik CSS px se nepřidávají (méně bodů, plynulé kreslení). */
const MIN_POINT_DISTANCE_CSS = 3;

/**
 * Jediná scéna hry Křížovka (#220). Scéna jen kreslí a animuje; co se ve
 * hře děje (řádky, vyhodnocení, diktování, tajenka, hvězdičky, oslava,
 * uložení), řídí sezení `crosswordSession.ts`. Hvězdičky, křížovka
 * s malými obrázky u řádků a velký obrázek aktuálního slova; písmeno dítě
 * píše prstem kamkoli mimo velký obrázek, domeček a hvězdičky (#222) a čára
 * je hned vidět. Po 10. hvězdičce Rudy, konfety
 * a karta se společnou mapou postupu (#217). Podržení kolečka otevře
 * nastavení s výběrem křížovky (#228, `SettingsPanel`). Na obrazovce není
 * žádný text jazyka, písmena jsou symboly a hra mluví nahrávkami.
 */
export class CrosswordScene extends Phaser.Scene {
  private session!: CrosswordSession;
  /** Křížovka, kterou sezení právě luští (mění se po tajence, #225 AC3). */
  private puzzle: CrosswordPuzzle = crosswordFor(currentLanguage());
  private gameArea: GameArea = gameAreaFor(undefined, CROSSWORD_GAME_AREA_FIT);
  private layout: CrosswordScreenLayout = this.currentLayout();
  private grid: CrosswordGrid | null = null;
  private picture: WordPicture | null = null;
  private ink: WritingInk | null = null;
  /** Prsty, které se podle scény dotýkají obrazovky (kvůli ztraceným zvednutím). */
  private readonly touching = new Set<number>();
  /** Rozpoznávání písmen; `null`, dokud se vzory nestáhnou (pak projde cokoli). */
  private recognizer: CrosswordRecognizer | null = null;
  private secretLit = false;
  private voice!: CrosswordVoicePlayer;
  private readonly tones = createTonePlayer(sharedToneContext);
  private host: GameHost | undefined;
  private readonly starRow = new MapStarRow(
    this,
    () => this.layout.stars,
    () => ({ earned: this.session.starCount() }),
    STAR_FLIGHT_MS,
  );
  private readonly confetti = new Confetti(this, ABOVE_MAP_DEPTH);
  private readonly progressMap = new MapCardScreen(this, {
    gameArea: () => this.gameArea,
    fit: CROSSWORD_GAME_AREA_FIT,
    host: () => this.host,
    source: () => ({
      shownMove: () => this.session.shownMap(),
      mapProgress: () => this.session.mapProgress(),
      tap: () => this.session.tapMap(),
    }),
  });
  private rudy!: RudyMoments;
  private settingsPanel: SettingsPanel | null = null;

  /** Přepnutí aplikace nebo schování stránky uloží rozdělanou křížovku (#227 AC1). */
  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.session.suspend();
    }
  };
  /** Zavíraná nebo obnovovaná stránka uloží rozdělanou křížovku (#227 AC1). */
  private readonly onPageHide = (): void => this.session.suspend();

  constructor() {
    super('crossword');
  }

  /**
   * Obrázky slov všech křížovek jazyka (20 obrázků 256 px, celkem asi 75–85 KB) a symboly
   * cíle map jsou malé, načtou se hned se scénou.
   */
  preload(): void {
    loadCrosswordTextures(this, languagePictures(this.puzzle.language));
    this.progressMap.preload();
  }

  create(): void {
    followCanvasResolution(this);
    this.input.addPointer(EXTRA_POINTERS);
    this.gameArea = this.readGameArea();
    this.registry.events.on(`changedata-${GAME_AREA_KEY}`, this.onGameAreaChanged, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${GAME_AREA_KEY}`, this.onGameAreaChanged, this);
      this.session.leave();
      this.voice.destroy();
      this.ink?.destroy();
      this.ink = null;
      this.settingsPanel?.destroy();
      this.settingsPanel = null;
      // Kolečko patří stránce: další hra ho dostane neztlumené.
      dimSettingsGear(false);
      this.game.events.off(Phaser.Core.Events.BLUR, this.cancelTouches, this);
      this.game.events.off(Phaser.Core.Events.HIDDEN, this.cancelTouches, this);
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      window.removeEventListener('pagehide', this.onPageHide);
    });

    const host = this.readHost();
    this.host = host;
    this.rudy = new RudyMoments(this);
    this.voice = createCrosswordVoicePlayer(this.puzzle.language, (callback) => {
      this.time.delayedCall(0, callback);
    });
    this.session = createCrosswordSession({
      language: this.puzzle.language,
      storage: host?.storage,
      recognizer: () => this.recognizer,
      voice: this.voice,
      sounds: {
        play: (name) => this.tones.play(CROSSWORD_SOUNDS[name]),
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
      attachSettingsGear: host ? (open) => host.attachSettingsGear(open) : undefined,
      onChange: (change) => this.onSessionChange(change),
    });
    // Schování a zavření stránky uloží rozdělanou křížovku (#227 AC1).
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.onPageHide);
    // Sezení ví, která křížovka je na řadě (#225 AC4); podle ní rozložení.
    this.puzzle = this.session.puzzle();
    this.voice.prepare(puzzleLineIds(this.puzzle));
    this.layout = this.currentLayout();
    this.starRow.create();
    this.ink = new WritingInk(this, this.layout.unitsPerCssPx, this.cellSide());
    this.listenForTouches();
    this.loadRecognizer();
    host?.onLeave(() => this.session.leave());
    host?.setHomeAvailable(true);
    this.starRow.paint();
    this.session.start();
    this.progressMap.prepare();
  }

  /** Rudy oslaví po 10. hvězdičce přímo na obrazovce (#186), bez hlasu jako v Písmenkách. */
  private sessionRudy(): CrosswordRudy {
    const rudy = this.rudy;
    return {
      celebrate: (events) =>
        rudy.celebrate({ onOpened: () => events.onOpened(), onClosed: () => events.onClosed() }),
      prepare: () => rudy.prepare(),
      stop: () => rudy.stop(),
    };
  }

  /**
   * Safari odemkne zvuk až chvíli po ťuknutí v menu, kdy už hra běží.
   * Jakmile je zvuk odemčený, sezení dohraje diktát, který se při startu
   * nepovedlo pustit (jinak nic, jen kontrola stavu).
   */
  override update(): void {
    if (isSharedAudioUnlocked()) {
      this.session.audioReady();
    }
  }

  private currentLayout(): CrosswordScreenLayout {
    return layoutCrosswordScreen(this.gameArea, this.puzzle);
  }

  /** Strana políčka v herních jednotkách (podle ní tloušťka čáry). */
  private cellSide(): number {
    return this.layout.cells[0]?.[0]?.width ?? 0;
  }

  /**
   * Vzory písmen (asi 47 KB) se stáhnou až s hrou, zvlášť, aby se hra
   * otevřela hned. Než dorazí, nebo když se nestáhnou, přijme se jakýkoli
   * zápis a hraje se dál (#222 AC7).
   */
  private loadRecognizer(): void {
    import('../../../shared/logic/letterRecognition')
      .then((recognition) => {
        this.recognizer = {
          accepts: (strokes, needed) => recognition.acceptsLetter(strokes, needed),
          usualStrokeCount: (letter) => recognition.usualStrokeCount(letter),
        };
      })
      .catch((error: unknown) => {
        console.warn('Křížovka: vzory písmen se nestáhly, zápis se přijme bez rozpoznání.', error);
      });
  }

  private readHost(): GameHost | undefined {
    const stored: unknown = this.registry.get(GAME_HOST_KEY);
    return isGameHost(stored) ? stored : undefined;
  }

  private readGameArea(): GameArea {
    const stored: unknown = this.registry.get(GAME_AREA_KEY);
    return isGameArea(stored) ? stored : gameAreaFor(undefined, CROSSWORD_GAME_AREA_FIT);
  }

  private onSessionChange(change: CrosswordChange): void {
    switch (change.kind) {
      case 'puzzleStarted':
        this.secretLit = false;
        this.grid?.dimSecret();
        this.showPuzzle();
        break;
      case 'rowStarted':
        this.ink?.clear();
        this.drawBoard(true);
        break;
      case 'wordSpoken':
        this.picture?.pulse();
        break;
      case 'letterPlaced':
        this.ink?.accept(change.strokes);
        this.paintGrid();
        this.grid?.popLetter(change.row, change.cell);
        break;
      case 'writingRejected':
        this.ink?.reject(change.strokes);
        break;
      case 'traceHintShown':
        this.paintGrid();
        break;
      case 'wordCompleted':
        this.grid?.bounceRow(change.row);
        break;
      case 'starAdded':
        this.flyStar();
        break;
      case 'secretStarted':
        this.secretLit = true;
        this.paintGrid();
        this.grid?.lightSecret();
        break;
      case 'secretLetterSpoken':
        this.grid?.bounceSecretLetter(change.index);
        break;
      case 'secretPictureShown':
        this.picture?.showCake(this.puzzle.secretPicture);
        break;
      case 'confettiStarted':
        this.confetti.throw(this.gameArea, this.layout.unitsPerCssPx);
        break;
      case 'confettiEnded':
        this.starRow.stopMapFlight();
        this.starRow.paint();
        break;
      case 'mapShown':
        this.progressMap.show(this.starRow);
        break;
      case 'mapHidden':
        this.confetti.forget();
        this.progressMap.hide();
        break;
      case 'mapStopped':
        // Nastavení přerušilo kartu i let hvězdiček: nic se nedohraje (#228).
        this.confetti.clear();
        this.starRow.stopMapFlight();
        this.progressMap.hide();
        this.starRow.paint();
        break;
      case 'settingsOpened':
        this.openSettingsPanel();
        break;
      case 'settingsClosed':
        this.closeSettingsPanel();
        break;
    }
  }

  /** Nastavení nad hrou; kolečko se ztlumí a domeček zmizí, dokud je otevřené (#228). */
  private openSettingsPanel(): void {
    this.confetti.clear();
    this.ink?.update(this.session.ink());
    this.settingsPanel?.destroy();
    this.settingsPanel = new SettingsPanel(this, this.gameArea, {
      puzzles: crosswordsFor(this.puzzle.language),
      selected: () => this.session.puzzleIndex(),
      choose: (index) => this.session.choosePuzzle(index),
      close: () => this.session.closeSettings(),
    });
    dimSettingsGear(true);
    this.host?.setHomeAvailable(false);
  }

  /** Po výběru nebo ✓: panel zmizí, kolečko a domeček jsou zpátky. */
  private closeSettingsPanel(): void {
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    dimSettingsGear(false);
    this.host?.setHomeAvailable(true);
    this.starRow.paint();
  }

  /**
   * Po tajence začala další křížovka (#225 AC3): nové rozložení podle jejích
   * sloupců a stažení jejích vět. Mřížku nakreslí `rowStarted`, které
   * sezení posílá hned po `puzzleStarted` (ve stejném volání).
   */
  private showPuzzle(): void {
    const puzzle = this.session.puzzle();
    if (puzzle === this.puzzle) {
      return;
    }
    this.puzzle = puzzle;
    this.voice.prepare(puzzleLineIds(puzzle));
    this.layout = this.currentLayout();
    this.ink?.relayout(this.layout.unitsPerCssPx, this.cellSide(), this.session.ink());
    this.starRow.redraw();
  }

  /** Hvězdička vyletí z posledního políčka hotového slova do řady. */
  private flyStar(): void {
    const row = this.layout.cells[this.session.row()] ?? [];
    const last = row[row.length - 1];
    if (last === undefined) {
      this.starRow.paint();
      return;
    }
    this.starRow.flyToRow(
      { x: last.left + last.width / 2, y: last.top + last.height / 2 },
      () => undefined,
    );
  }

  /** Celá hrací plocha znovu: mřížka a velký obrázek. */
  private drawBoard(popIn: boolean): void {
    this.grid?.destroy();
    this.grid = new CrosswordGrid(this, this.layout, this.puzzle);
    this.paintGrid();
    if (this.secretLit) {
      this.grid.lightSecret();
    }
    this.drawPicture(popIn);
  }

  private paintGrid(): void {
    const phase = this.session.phase();
    const highlighted = phase === 'waiting' && this.session.needed() !== null;
    this.grid?.paint({
      filled: this.session.filled(),
      current: highlighted ? { row: this.session.row(), cell: this.session.cell() } : null,
      secretLit: this.secretLit,
      traceHint: highlighted ? this.session.traceHint() : null,
    });
  }

  private currentPicture(): CrosswordPicture {
    const phase = this.session.phase();
    if (phase === 'secretShown') {
      return this.puzzle.secretPicture;
    }
    return this.puzzle.rows[this.session.row()]?.picture ?? this.puzzle.secretPicture;
  }

  private drawPicture(popIn: boolean): void {
    this.picture?.destroy();
    const picture = this.currentPicture();
    this.picture = new WordPicture(this, this.layout.picture, picture, this.layout.unitsPerCssPx);
    if (this.session.phase() === 'secretShown') {
      this.picture.showCake(picture);
    } else {
      this.picture.show(picture, popIn);
    }
  }

  /**
   * Dotyky: kde prst začal, rozhoduje rozložení (`touchTargetAt`). Tah na
   * ploše na psaní se kreslí hned při pohybu prstu a pokračuje kdekoli.
   */
  private listenForTouches(): void {
    // Okno ztratilo fokus nebo se skrylo: zvednutí prstů už nepřijde.
    this.game.events.on(Phaser.Core.Events.BLUR, this.cancelTouches, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.cancelTouches, this);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      this.releaseLostPointers(pointer);
      this.touching.add(pointer.id);
      if (this.session.shownMap() !== null) {
        // Kartu s mapou zavírá ťuknutím sdílená obrazovka mapy.
        return;
      }
      const outcome = this.session.pointerDown(pointer.id, this.targetAt(pointer));
      if (outcome === 'repeated') {
        this.picture?.press();
      } else if (outcome === 'restarted') {
        this.paintGrid();
      }
      this.ink?.update(this.session.ink());
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) {
        return;
      }
      const point = this.cssPointOf(pointer);
      const stroke = this.session.ink().at(-1);
      const last = stroke?.at(-1);
      if (
        last !== undefined &&
        Math.hypot(point.x - last.x, point.y - last.y) < MIN_POINT_DISTANCE_CSS
      ) {
        return;
      }
      this.session.pointerMove(pointer.id, point);
      this.ink?.update(this.session.ink());
    });
    const release = (pointer: Phaser.Input.Pointer): void => {
      this.touching.delete(pointer.id);
      if (pointer.wasCanceled) {
        // Dotyk zrušil systém (gesto, upozornění): tah se nepočítá.
        this.session.pointerCancel(pointer.id);
      } else {
        this.session.pointerUp(pointer.id);
      }
      this.ink?.update(this.session.ink());
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, release);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, release);
  }

  /** Zruší všechny dotyky, o kterých scéna ví (zvednutí prstů se ztratilo). */
  private cancelTouches(): void {
    for (const id of this.touching) {
      this.session.pointerCancel(id);
    }
    this.touching.clear();
    this.ink?.update(this.session.ink());
  }

  /**
   * Nový prst: prsty, které podle Phaseru už obrazovky nedotýkají, ale
   * jejich zvednutí nepřišlo, se uvolní, aby nový prst nebyl brán jako
   * druhý a psaní se nezaseklo.
   */
  private releaseLostPointers(current: Phaser.Input.Pointer): void {
    for (const id of [...this.touching]) {
      const pointer = this.input.manager.pointers.find((candidate) => candidate.id === id);
      if (id !== current.id && pointer?.isDown !== true) {
        this.touching.delete(id);
        this.session.pointerCancel(id);
      }
    }
  }

  /** Bod prstu v CSS px herní plochy (v nich počítá sezení psaní). */
  private cssPointOf(pointer: Phaser.Input.Pointer): StrokePoint {
    const unit = this.layout.unitsPerCssPx;
    return { x: pointer.worldX / unit, y: pointer.worldY / unit };
  }

  /** Kde prst začal: velký obrázek, plocha na psaní, nebo jinde (domeček, hvězdičky). */
  private targetAt(pointer: Phaser.Input.Pointer): TouchTarget {
    const target = touchTargetAt(this.layout, this.gameArea, pointer.worldX, pointer.worldY);
    if (target === 'picture') {
      return { kind: 'picture' };
    }
    // Kolečko nastavení (#228) je tlačítko stránky: dotyk u něj nepíše.
    return target === 'writing'
      ? { kind: 'writing', at: this.cssPointOf(pointer) }
      : { kind: 'elsewhere' };
  }

  /** Otočení zařízení: stejný stav v novém rozložení. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.layout = this.currentLayout();
    this.ink?.relayout(this.layout.unitsPerCssPx, this.cellSide(), this.session.ink());
    this.drawBoard(false);
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
    this.settingsPanel?.fitTo(this.gameArea);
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
