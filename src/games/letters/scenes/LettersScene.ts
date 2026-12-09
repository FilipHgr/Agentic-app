import Phaser from 'phaser';

import { isSharedAudioUnlocked, sharedToneContext } from '../../../shared/audio/sharedAudio';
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
import { LETTERS_GAME_AREA_FIT, layoutLettersScreen } from '../logic/lettersLayout';
import type { LettersScreenLayout, Rect } from '../logic/lettersLayout';
import { createLettersSession } from '../logic/lettersSession';
import type {
  LettersChange,
  LettersRudy,
  LettersSession,
  TapTarget,
} from '../logic/lettersSession';
import { LETTERS_SOUNDS } from '../logic/lettersSounds';
import { LetterCard } from './LetterCard';
import { SpeakerButton } from './SpeakerButton';
import { createLettersVoicePlayer } from './lettersVoicePlayer';
import type { LettersVoicePlayer } from './lettersVoicePlayer';

/** Jak dlouho letí hvězdička od písmene do řady. */
const STAR_FLIGHT_MS = 600;
/** Kolik prstů navíc hra sleduje (aby poznala druhý prst a nepočítala ho, AC5). */
const EXTRA_POINTERS = 2;
/** Karty nového kola se objeví jedna po druhé. */
const POP_IN_STAGGER_MS = 70;

/**
 * Barvy písmen (Apple styl, dobře čitelné na bílé kartě). Karty kola mají
 * vždy 3 různé barvy; s každým kolem se barvy posunou.
 */
const LETTER_COLORS = [
  '#FF3B30',
  '#0062CC',
  '#FF9500',
  '#248A3D',
  '#AF52DE',
  '#FF2D55',
  '#5856D6',
  '#0090A8',
] as const;

/**
 * Jediná scéna hry Písmenka (#214). Scéna jen kreslí a animuje; co se ve
 * hře děje (kola, vyhodnocení, hlas, hvězdičky, konfety, uložení), řídí
 * sezení `lettersSession.ts`. Po 10. hvězdičce Rudy, konfety a karta se
 * společnou mapou postupu jako v Autobusu (#217). Nahoře řada hvězdiček, pod ní velké tlačítko
 * s reproduktorem a 3 karty s velkými barevnými písmeny. Kterou plochu prst
 * trefil, pozná scéna podle rozložení; dotyky (pointer události, víc prstů
 * naráz) předá sezení. Na obrazovce není žádný text jazyka, hra mluví
 * nahrávkami.
 */
export class LettersScene extends Phaser.Scene {
  private session!: LettersSession;
  private gameArea: GameArea = gameAreaFor(undefined, LETTERS_GAME_AREA_FIT);
  private layout: LettersScreenLayout = layoutLettersScreen(this.gameArea);
  private cards: LetterCard[] = [];
  private speaker: SpeakerButton | null = null;
  private voice!: LettersVoicePlayer;
  private round = 0;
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
    fit: LETTERS_GAME_AREA_FIT,
    host: () => this.host,
    source: () => ({
      shownMove: () => this.session.shownMap(),
      mapProgress: () => this.session.mapProgress(),
      tap: () => this.session.tapMap(),
    }),
  });
  private rudy!: RudyMoments;

  constructor() {
    super('letters');
  }

  /** Symboly cíle map jsou malé, načtou se hned se scénou (#134 AC2). */
  preload(): void {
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
    this.voice = createLettersVoicePlayer((callback) => {
      this.time.delayedCall(0, callback);
    });
    this.layout = layoutLettersScreen(this.gameArea);
    this.starRow.create();
    this.drawSpeaker();
    this.listenForTaps();

    this.session = createLettersSession({
      storage: host?.storage,
      random: Math.random,
      voice: this.voice,
      sounds: {
        play: (name) => this.tones.play(LETTERS_SOUNDS[name]),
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

  /** Rudy oslaví po 10. hvězdičce přímo na obrazovce (#186), bez hlasu jako v Autobusu. */
  private sessionRudy(): LettersRudy {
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
   * Jakmile je zvuk odemčený, sezení dohraje úvod a písmeno, které
   * se při startu nepovedlo pustit (jinak nic, jen kontrola stavu).
   */
  override update(): void {
    if (isSharedAudioUnlocked()) {
      this.session.audioReady();
    }
  }

  private readHost(): GameHost | undefined {
    const stored: unknown = this.registry.get(GAME_HOST_KEY);
    return isGameHost(stored) ? stored : undefined;
  }

  private readGameArea(): GameArea {
    const stored: unknown = this.registry.get(GAME_AREA_KEY);
    return isGameArea(stored) ? stored : gameAreaFor(undefined, LETTERS_GAME_AREA_FIT);
  }

  private onSessionChange(change: LettersChange): void {
    switch (change.kind) {
      case 'roundStarted':
        this.round += 1;
        this.drawCards(true);
        break;
      case 'targetSpoken':
        this.speaker?.pulse();
        break;
      case 'letterFound':
        this.celebrate(change.index);
        break;
      case 'letterWrong':
        this.cards[change.index]?.shakeAndDim();
        break;
      case 'starAdded':
        // Hvězdička vyletí z nalezeného písmene (`celebrate`).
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

  /** Nalezené písmeno poskočí a zazáří, ostatní ustoupí a hvězdička letí do řady. */
  private celebrate(index: number): void {
    const card = this.cards[index];
    this.cards.forEach((other, otherIndex) => {
      if (otherIndex !== index) {
        other.fadeBack();
      }
    });
    if (!card) {
      this.starRow.paint();
      return;
    }
    card.celebrate();
    this.starRow.flyToRow(card.center, () => undefined);
  }

  /** Karty kola podle sezení (písmena a jejich stav). */
  private drawCards(popIn: boolean): void {
    for (const card of this.cards) {
      card.destroy();
    }
    const letters = this.session.choices();
    const states = this.session.choiceStates();
    this.cards = this.layout.letters.map((rect, index) => {
      const color = LETTER_COLORS[(this.round * letters.length + index) % LETTER_COLORS.length];
      const card = new LetterCard(
        this,
        rect,
        letters[index] ?? '',
        color ?? LETTER_COLORS[0],
        this.layout.unitsPerCssPx,
        states[index] ?? 'open',
      );
      if (popIn) {
        card.popIn(index * POP_IN_STAGGER_MS);
      }
      return card;
    });
  }

  private drawSpeaker(): void {
    this.speaker?.destroy();
    this.speaker = new SpeakerButton(this, this.layout.speaker, this.layout.unitsPerCssPx);
  }

  /** Každý prst se vyhodnotí při dotyku; zvednutí prstu sezení uvolní pro další ťuknutí. */
  private listenForTaps(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const target = this.targetAt(pointer.worldX, pointer.worldY);
      if (target === null) {
        return;
      }
      const outcome = this.session.pointerDown(pointer.id, target);
      if (outcome === 'repeated') {
        this.speaker?.press();
      } else if (outcome === 'ignored' && this.isDimmedTap(target) && this.isOnlyFingerDown()) {
        this.cards[target.index]?.wobble();
      }
    });
    const release = (pointer: Phaser.Input.Pointer): void => this.session.pointerUp(pointer.id);
    this.input.on(Phaser.Input.Events.POINTER_UP, release);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, release);
  }

  /** Leží na obrazovce jen tento prst? Druhý prst naráz se nepočítá ani zhoupnutím. */
  private isOnlyFingerDown(): boolean {
    return this.input.manager.pointers.filter((pointer) => pointer.isDown).length <= 1;
  }

  /** Ťuklo dítě během kola na zešedlé písmeno (jen pro zhoupnutí karty)? */
  private isDimmedTap(target: TapTarget): target is { kind: 'letter'; index: number } {
    return (
      target.kind === 'letter' &&
      this.session.phase() === 'waiting' &&
      this.session.choiceStates()[target.index] === 'dimmed'
    );
  }

  /** Kterou ťukací plochu bod (herní jednotky) trefil, nebo `null`. */
  private targetAt(x: number, y: number): TapTarget | null {
    const index = this.layout.letters.findIndex((rect) => contains(rect, x, y));
    if (index >= 0) {
      return { kind: 'letter', index };
    }
    return contains(this.layout.speaker, x, y) ? { kind: 'speaker' } : null;
  }

  /** Otočení zařízení: stejné kolo v novém rozložení. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.layout = layoutLettersScreen(this.gameArea);
    this.drawSpeaker();
    this.drawCards(false);
    this.fadeBackDuringCelebration();
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
  }

  /** Po otočení během oslavy zůstanou ostatní karty ztlumené jako předtím. */
  private fadeBackDuringCelebration(): void {
    const phase = this.session.phase();
    if (phase !== 'celebrating' && phase !== 'confetti') {
      return;
    }
    const states = this.session.choiceStates();
    this.cards.forEach((card, index) => {
      if (states[index] !== 'found') {
        card.fadeBack(false);
      }
    });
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
