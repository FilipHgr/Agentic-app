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
import { CROSSWORD_GAME_AREA_FIT, layoutCrosswordScreen } from '../logic/crosswordLayout';
import type { CrosswordScreenLayout, Rect } from '../logic/crosswordLayout';
import { crosswordFor, largestOffer } from '../logic/crosswordPuzzle';
import type { CrosswordPicture, CrosswordPuzzle } from '../logic/crosswordPuzzle';
import { createCrosswordSession } from '../logic/crosswordSession';
import type {
  CrosswordChange,
  CrosswordRudy,
  CrosswordSession,
  TapTarget,
} from '../logic/crosswordSession';
import { CROSSWORD_SOUNDS } from '../logic/crosswordSounds';
import { CrosswordGrid } from './CrosswordGrid';
import { LetterTile } from './LetterTile';
import { WordPicture } from './WordPicture';
import { loadCrosswordTextures } from './crosswordTextures';
import { createCrosswordVoicePlayer } from './crosswordVoicePlayer';
import type { CrosswordVoicePlayer } from './crosswordVoicePlayer';

/** Jak dlouho letí hvězdička z hotového slova do řady. */
const STAR_FLIGHT_MS = 600;
/** Kolik prstů navíc hra sleduje (aby poznala druhý prst a nepočítala ho, AC6). */
const EXTRA_POINTERS = 2;
/** Dlaždice nového řádku se objeví jedna po druhé. */
const POP_IN_STAGGER_MS = 60;

/**
 * Jediná scéna hry Křížovka (#220). Scéna jen kreslí a animuje; co se ve
 * hře děje (řádky, vyhodnocení, diktování, tajenka, hvězdičky, oslava,
 * uložení), řídí sezení `crosswordSession.ts`. Nahoře řada hvězdiček,
 * křížovka s malými obrázky u řádků, velký obrázek aktuálního slova a pod
 * křížovkou nabídka dlaždic s písmeny. Po 10. hvězdičce Rudy, konfety
 * a karta se společnou mapou postupu (#217). Na obrazovce není žádný text
 * jazyka, písmena jsou symboly a hra mluví nahrávkami.
 */
export class CrosswordScene extends Phaser.Scene {
  private session!: CrosswordSession;
  private readonly puzzle: CrosswordPuzzle = crosswordFor(currentLanguage());
  private gameArea: GameArea = gameAreaFor(undefined, CROSSWORD_GAME_AREA_FIT);
  private layout: CrosswordScreenLayout = this.layoutFor(largestOffer(this.puzzle));
  private grid: CrosswordGrid | null = null;
  private picture: WordPicture | null = null;
  private tiles: LetterTile[] = [];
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

  constructor() {
    super('crossword');
  }

  /** Obrázky slov a symboly cíle map jsou malé, načtou se hned se scénou. */
  preload(): void {
    loadCrosswordTextures(this, [
      ...this.puzzle.rows.map((row) => row.picture),
      this.puzzle.secretPicture,
    ]);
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
    });

    const host = this.readHost();
    this.host = host;
    this.rudy = new RudyMoments(this);
    this.voice = createCrosswordVoicePlayer(this.puzzle.language, (callback) => {
      this.time.delayedCall(0, callback);
    });
    this.layout = this.layoutFor(largestOffer(this.puzzle));
    this.starRow.create();
    this.listenForTaps();

    this.session = createCrosswordSession({
      language: this.puzzle.language,
      storage: host?.storage,
      random: Math.random,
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
      onChange: (change) => this.onSessionChange(change),
    });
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

  private layoutFor(tileCount: number): CrosswordScreenLayout {
    return layoutCrosswordScreen(this.gameArea, this.puzzle, tileCount);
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
        break;
      case 'rowStarted':
        this.layout = this.layoutFor(change.offer.length);
        this.drawBoard(true);
        break;
      case 'wordSpoken':
        this.picture?.pulse();
        break;
      case 'letterPlaced':
        this.tiles[change.tile]?.press();
        this.paintGrid();
        this.grid?.popLetter(change.row, change.cell);
        this.paintTiles(true);
        break;
      case 'tileWrong':
        this.tiles[change.tile]?.shake();
        break;
      case 'tileHinted':
        this.tiles[change.tile]?.hint();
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
    }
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

  /** Celá hrací plocha znovu: mřížka, velký obrázek a dlaždice. */
  private drawBoard(popIn: boolean): void {
    this.grid?.destroy();
    this.grid = new CrosswordGrid(this, this.layout, this.puzzle);
    this.paintGrid();
    if (this.secretLit) {
      this.grid.lightSecret();
    }
    this.drawPicture(popIn);
    this.drawTiles(popIn);
  }

  private paintGrid(): void {
    const phase = this.session.phase();
    const highlighted = phase === 'waiting' && this.session.needed() !== null;
    this.grid?.paint({
      filled: this.session.filled(),
      current: highlighted ? { row: this.session.row(), cell: this.session.cell() } : null,
      secretLit: this.secretLit,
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

  private drawTiles(popIn: boolean): void {
    for (const tile of this.tiles) {
      tile.destroy();
    }
    const offer = this.session.offer();
    this.tiles = this.layout.tiles.map((rect, index) => {
      const tile = new LetterTile(this, rect, offer[index] ?? '', this.layout.unitsPerCssPx);
      if (popIn) {
        tile.popIn(index * POP_IN_STAGGER_MS);
      }
      return tile;
    });
    this.paintTiles(false);
  }

  /** Dlaždice podle stavu: zmizelé zmizí, nápověda pulzuje. */
  private paintTiles(animate: boolean): void {
    const states = this.session.tileStates();
    this.tiles.forEach((tile, index) => {
      if (states[index] === 'gone') {
        tile.vanish(animate);
      } else if (states[index] === 'hinted') {
        tile.hint();
      }
    });
  }

  /** Každý prst se vyhodnotí při dotyku; zvednutí prstu sezení uvolní pro další ťuknutí. */
  private listenForTaps(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.session.shownMap() !== null) {
        // Kartu s mapou zavírá ťuknutím sdílená obrazovka mapy.
        return;
      }
      const target = this.targetAt(pointer.worldX, pointer.worldY);
      const outcome = this.session.pointerDown(pointer.id, target);
      if (outcome === 'repeated') {
        this.picture?.press();
      } else if (outcome === 'restarted') {
        this.paintGrid();
      }
    });
    const release = (pointer: Phaser.Input.Pointer): void => this.session.pointerUp(pointer.id);
    this.input.on(Phaser.Input.Events.POINTER_UP, release);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, release);
  }

  /** Kterou ťukací plochu bod (herní jednotky) trefil. */
  private targetAt(x: number, y: number): TapTarget {
    const index = this.layout.tiles.findIndex((rect) => contains(rect, x, y));
    if (index >= 0) {
      return { kind: 'tile', index };
    }
    return contains(this.layout.picture, x, y) ? { kind: 'picture' } : { kind: 'elsewhere' };
  }

  /** Otočení zařízení: stejný stav v novém rozložení. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.layout = this.layoutFor(this.session.offer().length);
    this.drawBoard(false);
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
  }
}

function contains(rect: Rect, x: number, y: number): boolean {
  return (
    x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
  );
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
