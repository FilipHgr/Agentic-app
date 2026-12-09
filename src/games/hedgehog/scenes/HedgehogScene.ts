import Phaser from 'phaser';

import { isSharedAudioUnlocked, sharedToneContext } from '../../../shared/audio/sharedAudio';
import { createTonePlayer } from '../../../shared/audio/tonePlayer';
import { GAME_HOST_KEY, isGameHost } from '../../../shared/logic/gameHost';
import type { GameHost } from '../../../shared/logic/gameHost';
import { gameAreaFor } from '../../../shared/logic/viewportLayout';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import { ABOVE_MAP_DEPTH } from '../../../shared/logic/mapDepths';
import { Confetti } from '../../../shared/ui/Confetti';
import { MapCardScreen } from '../../../shared/ui/MapCardScreen';
import { MapStarRow } from '../../../shared/ui/MapStarRow';
import { RudyMoments } from '../../../shared/ui/rudyMoments';
import { followCanvasResolution } from '../../../shared/ui/sharpCanvas';
import { GAME_AREA_KEY } from '../../../shared/ui/viewport';
import {
  HEDGEHOG_GAME_AREA_FIT,
  isInDropZone,
  layoutHedgehogScreen,
} from '../logic/hedgehogLayout';
import type { HedgehogScreenLayout, Rect } from '../logic/hedgehogLayout';
import { createHedgehogSession } from '../logic/hedgehogSession';
import type { HedgehogChange, HedgehogRudy, HedgehogSession } from '../logic/hedgehogSession';
import { HEDGEHOG_SOUNDS } from '../logic/hedgehogSounds';
import { HedgehogView } from './HedgehogView';
import {
  APPLE_TEXTURE,
  BASKET_FRONT_TEXTURE,
  BASKET_TEXTURE,
  MEADOW_COLOR,
  MEADOW_TEXTURE,
  MEADOW_URL,
  loadHedgehogTextures,
} from './hedgehogTextures';
import { createHedgehogVoicePlayer } from './hedgehogVoicePlayer';
import type { HedgehogVoicePlayer } from './hedgehogVoicePlayer';

/** Jak dlouho letí hvězdička od ježka do řady. */
const STAR_FLIGHT_MS = 600;
/** Kolik prstů naráz hra sleduje (dvě jablka dvěma prsty, AC3). */
const EXTRA_POINTERS = 2;
/** Zvednuté jablko je o kousek větší a nad ostatními. */
const DRAGGED_SCALE = 1.12;
const DRAG_DEPTH = 10;
const APPLE_DEPTH = 4;
const RETURN_MS = 420;
const INTO_BOWL_MS = 260;
/** Jak dlouho se jablko sesype na uvolněné místo v košíku. */
const SETTLE_MS = 360;
/** O kolik jablka (díl výšky) leží každá vyšší řada níž, na jablkách pod sebou. */
const HEAP_DROP_SHARE = 0.3;
const HEAP_DEPTH_STEP = 0.1;

/** Jablko na obrazovce: obrázek, jeho místo v košíku a prst, který ho drží. */
interface AppleSprite {
  readonly image: Phaser.GameObjects.Image;
  slot: Rect;
  pointerId: number | null;
}

/**
 * Jediná scéna hry Ježek (#213). Scéna jen kreslí a animuje; co se ve hře
 * děje (přání, přijetí jablek, papání, hvězdičky, oslava, opakování
 * přání, uložení), řídí sezení `hedgehogSession.ts`. Na louce sedí ježek
 * s miskou (`HedgehogView`), nad ním bublina s kolečky přání a vedle (na
 * výšku pod ním) košík s jablky. Dítě jablko táhne prstem (pointer
 * události, víc prstů naráz); kde ho pustí, porovná scéna s cílovou
 * plochou z rozložení. Hvězdičky, konfety, Rudy a karta se společnou
 * mapou postupu po 10. hvězdičce (#217) jsou sdílené. Na
 * obrazovce není žádný text, ježek mluví nahrávkami. Obrázky hry se
 * stáhnou v `preload`, tedy až po otevření hry.
 */
export class HedgehogScene extends Phaser.Scene {
  private session!: HedgehogSession;
  private gameArea: GameArea = gameAreaFor(undefined, HEDGEHOG_GAME_AREA_FIT);
  private layout: HedgehogScreenLayout = layoutHedgehogScreen(this.gameArea, 1);
  private background: Phaser.GameObjects.Image | null = null;
  private basket: Phaser.GameObjects.Image[] = [];
  private view: HedgehogView | null = null;
  private apples: AppleSprite[] = [];
  private voice!: HedgehogVoicePlayer;
  private host: GameHost | undefined;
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
    fit: HEDGEHOG_GAME_AREA_FIT,
    host: () => this.host,
    source: () => ({
      shownMove: () => this.session.shownMap(),
      mapProgress: () => this.session.mapProgress(),
      tap: () => this.session.tapMap(),
    }),
  });
  private rudy!: RudyMoments;

  constructor() {
    super('hedgehog');
  }

  preload(): void {
    this.progressMap.preload();
    loadHedgehogTextures(this);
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
    this.showMeadowBackdrop();
    this.rudy = new RudyMoments(this);
    this.voice = createHedgehogVoicePlayer((callback) => {
      this.time.delayedCall(0, callback);
    });
    this.layout = layoutHedgehogScreen(this.gameArea, 1);
    this.drawBackground();
    this.starRow.create();
    this.view = new HedgehogView(this, this.layout, () => this.session.tapHedgehog());
    this.listenForDrags();

    this.session = createHedgehogSession({
      storage: host?.storage,
      random: Math.random,
      voice: this.voice,
      sounds: {
        play: (name) => this.tones.play(HEDGEHOG_SOUNDS[name]),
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

  /** Okraje stránky kolem plátna jsou louka (karta s mapou je na chvíli ztmaví). */
  private showMeadowBackdrop(): void {
    this.host?.setPageBackdrop?.({ color: MEADOW_COLOR, imageUrl: MEADOW_URL });
  }

  /**
   * Safari odemkne zvuk až chvíli po ťuknutí v menu, kdy už hra běží (#216).
   * Jakmile je odemčený, sezení přehraje přání, které se nepovedlo pustit.
   */
  override update(): void {
    if (isSharedAudioUnlocked()) {
      this.session.audioReady();
    }
  }

  /** Rudy oslaví po 10. hvězdičce přímo na obrazovce (#186), bez hlasu jako v Autobusu. */
  private sessionRudy(): HedgehogRudy {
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
    return isGameArea(stored) ? stored : gameAreaFor(undefined, HEDGEHOG_GAME_AREA_FIT);
  }

  private onSessionChange(change: HedgehogChange): void {
    switch (change.kind) {
      case 'roundStarted':
        this.startRound();
        break;
      case 'wishSpoken':
        this.view?.pulseBubble();
        break;
      case 'appleGrabbed':
        this.liftApple(change.apple);
        break;
      case 'appleAccepted':
        this.dropIntoBowl(change.apple, change.count);
        break;
      case 'appleReturned':
        // Sezení mohlo jablko vrátit i z prstu (začátek oslavy, #217): prst ho už netáhne.
        this.releaseFromFinger(change.apple);
        this.rollBack(change.apple);
        break;
      case 'appleRefused':
        this.view?.shakeHead();
        this.rollBack(change.apple);
        break;
      case 'eatingStarted':
        this.view?.eat();
        break;
      case 'starAdded':
        this.view?.cheer();
        if (this.view) {
          this.starRow.flyToRow(this.view.starOrigin, () => undefined);
        }
        break;
      case 'celebrationStarted':
        this.view?.setPose('happy');
        this.confetti.throw(this.gameArea, this.layout.unitsPerCssPx);
        break;
      case 'celebrationEnded':
        this.starRow.stopMapFlight();
        this.starRow.paint();
        break;
      case 'mapShown':
        this.progressMap.show(this.starRow);
        break;
      case 'mapHidden':
        this.confetti.forget();
        this.progressMap.hide();
        this.showMeadowBackdrop();
        break;
    }
  }

  /** Louka přes celou herní plochu (jako CSS `cover`). */
  private drawBackground(): void {
    this.background?.destroy();
    const image = this.add.image(0, 0, MEADOW_TEXTURE).setDepth(-1);
    const { width, height } = this.gameArea;
    image.setScale(Math.max(width / image.width, height / image.height));
    image.setPosition(width / 2, height / 2);
    this.background = image;
  }

  /**
   * Košík: zadní díl s uchem pod jablky a přední stěna přes ně, takže
   * spodní řada jablek leží v košíku. Zvednuté jablko je nad oběma.
   */
  private drawBasket(): void {
    for (const image of this.basket) {
      image.destroy();
    }
    const { basketImage } = this.layout;
    const centerX = basketImage.left + basketImage.width / 2;
    const centerY = basketImage.top + basketImage.height / 2;
    this.basket = [
      { texture: BASKET_TEXTURE, depth: APPLE_DEPTH - 1 },
      { texture: BASKET_FRONT_TEXTURE, depth: APPLE_DEPTH + 1 },
    ].map(({ texture, depth }) =>
      this.add
        .image(centerX, centerY, texture)
        .setDisplaySize(basketImage.width, basketImage.height)
        .setDepth(depth),
    );
  }

  /** Nové kolo: nové rozložení pro přání, plný košík a prázdná bublina. */
  private startRound(): void {
    this.layout = layoutHedgehogScreen(this.gameArea, this.session.wish());
    this.view?.startRound(this.layout);
    this.drawBasket();
    this.drawApples(true);
  }

  /** Jablka podle sezení: v košíku na svém místě, v misce schovaná. */
  private drawApples(popIn: boolean): void {
    for (const apple of this.apples) {
      this.tweens.killTweensOf(apple.image);
      apple.image.destroy();
    }
    const states = this.session.apples();
    this.apples = this.layout.apples.map((slot, index) => {
      const image = this.add.image(0, 0, APPLE_TEXTURE).setDepth(APPLE_DEPTH);
      const sprite: AppleSprite = { image, slot, pointerId: null };
      // Ťukací plocha je celý čtverec místa jablka (nastaví `placeInSlot`).
      image.setInteractive(new Phaser.Geom.Rectangle(), Phaser.Geom.Rectangle.Contains);
      this.placeInSlot(sprite);
      image.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) =>
        this.onApplePressed(index, pointer),
      );
      image.setVisible(states[index] !== 'bowl');
      if (popIn) {
        const scale = image.scale;
        image.setScale(0);
        this.tweens.add({
          targets: image,
          scale,
          duration: 280,
          delay: index * 50,
          ease: 'Back.easeOut',
        });
      }
      return sprite;
    });
    this.settleApples(false);
  }

  /**
   * Hromádka v košíku se sesype: jablka, která nejsou v misce, obsadí místa
   * od spodní řady (pořadí zůstane), aby žádné nevisélo ve vzduchu.
   * Držené jablko jen dostane nové místo, kam se případně vrátí.
   */
  private settleApples(animate: boolean): void {
    const states = this.session.apples();
    const slots = this.layout.apples;
    const remaining = this.apples
      .filter((_, index) => states[index] !== 'bowl')
      .sort((first, second) => slots.indexOf(first.slot) - slots.indexOf(second.slot));
    remaining.forEach((sprite, position) => {
      const slot = slots[position];
      if (slot === undefined || slot === sprite.slot) {
        return;
      }
      sprite.slot = slot;
      if (sprite.pointerId !== null || states[this.apples.indexOf(sprite)] === 'dragged') {
        return;
      }
      if (!animate) {
        this.placeInSlot(sprite);
        return;
      }
      const rest = this.restingPoint(slot);
      this.tweens.killTweensOf(sprite.image);
      this.aimHitArea(sprite);
      sprite.image.setCrop();
      this.tweens.add({
        targets: sprite.image,
        x: rest.x,
        y: rest.y,
        duration: SETTLE_MS,
        ease: 'Bounce.easeOut',
        onComplete: () => {
          sprite.image.setDepth(this.restingDepth(slot));
          this.tuckIntoBasket(sprite.image);
        },
      });
    });
  }

  private placeInSlot(sprite: AppleSprite): void {
    const { image, slot } = sprite;
    const rest = this.restingPoint(slot);
    image.setAngle(0).setDepth(this.restingDepth(slot));
    image.setScale(restingScale(image, slot));
    image.setPosition(rest.x, rest.y);
    this.aimHitArea(sprite);
    this.tuckIntoBasket(image);
  }

  /** Kolikátá řada odspodu je místo jablka (0 = spodní řada v košíku). */
  private rowOf(slot: Rect): number {
    const tops = new Set(this.layout.apples.map((other) => Math.round(other.top)));
    return [...tops].filter((top) => top > Math.round(slot.top)).length;
  }

  /**
   * Kde jablko v košíku leží: vyšší řady jsou na obrázku posunuté dolů na
   * jablka pod sebou, aby hromádka nevisela ve vzduchu. Ťukací čtverce
   * zůstanou na místech z rozložení a nepřekrývají se.
   */
  private restingPoint(slot: Rect): { x: number; y: number } {
    const drop = this.rowOf(slot) * HEAP_DROP_SHARE * slot.height;
    return { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 + drop };
  }

  /** Vyšší řady hromádky jsou za jablky pod sebou. */
  private restingDepth(slot: Rect): number {
    return APPLE_DEPTH - this.rowOf(slot) * HEAP_DEPTH_STEP;
  }

  /** Ťukací plocha jablka je přesně čtverec jeho místa v rozložení. */
  private aimHitArea(sprite: AppleSprite): void {
    const { image, slot } = sprite;
    const scale = restingScale(image, slot);
    const side = Math.max(image.width, image.height);
    const drop = (this.restingPoint(slot).y - (slot.top + slot.height / 2)) / scale;
    image.input?.hitArea.setTo(
      (image.width - side) / 2,
      (image.height - side) / 2 - drop,
      side,
      side,
    );
  }

  /**
   * Jablko v košíku je vidět jen nad předním okrajem košíku: část pod ním
   * schová přední stěna, a co by vykukovalo ze šikmé stěny ven, se ořízne.
   */
  private tuckIntoBasket(image: Phaser.GameObjects.Image): void {
    const rim = basketRimAt(this.layout.basketImage, image.x, image.displayWidth);
    const top = image.y - image.displayHeight / 2;
    const visible = (rim - top) / image.scaleY;
    if (visible >= image.height) {
      image.setCrop();
      return;
    }
    image.setCrop(0, 0, image.width, Math.max(0, visible));
  }

  private onApplePressed(index: number, pointer: Phaser.Input.Pointer): void {
    const sprite = this.apples[index];
    if (!sprite || sprite.pointerId !== null) {
      return;
    }
    // Tahá se jen prstem, který jablko chytil; ostatní prsty můžou chytit další.
    sprite.pointerId = pointer.id;
    if (!this.session.grab(index)) {
      sprite.pointerId = null;
    }
  }

  /** Pohyb a puštění prstů sleduje celá scéna, aby jablko nezůstalo viset. */
  private listenForDrags(): void {
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => this.session.touch());
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      const sprite = this.appleHeldBy(pointer.id);
      sprite?.image.setPosition(pointer.worldX, pointer.worldY);
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, (pointer: Phaser.Input.Pointer) =>
      this.onPointerReleased(pointer, pointer.wasCanceled),
    );
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, (pointer: Phaser.Input.Pointer) =>
      this.onPointerReleased(pointer, true),
    );
    this.input.on(Phaser.Input.Events.GAME_OUT, () => this.cancelAllDrags());
  }

  private appleHeldBy(pointerId: number): AppleSprite | undefined {
    return this.apples.find((apple) => apple.pointerId === pointerId);
  }

  private onPointerReleased(pointer: Phaser.Input.Pointer, canceled: boolean): void {
    const sprite = this.appleHeldBy(pointer.id);
    if (!sprite) {
      return;
    }
    sprite.pointerId = null;
    const index = this.apples.indexOf(sprite);
    if (canceled) {
      this.session.cancelDrag(index);
      return;
    }
    const inZone = isInDropZone({ x: pointer.worldX, y: pointer.worldY }, this.layout.dropZone);
    this.session.release(index, inZone);
  }

  /** Prst sjel z obrazovky: všechna držená jablka se vrátí do košíku. */
  private cancelAllDrags(): void {
    this.apples.forEach((sprite, index) => {
      if (sprite.pointerId !== null) {
        sprite.pointerId = null;
        this.session.cancelDrag(index);
      }
    });
  }

  private liftApple(index: number): void {
    const sprite = this.apples[index];
    if (!sprite) {
      return;
    }
    this.tweens.killTweensOf(sprite.image);
    const scale = Math.min(
      sprite.slot.width / sprite.image.width,
      sprite.slot.height / sprite.image.height,
    );
    sprite.image.setDepth(DRAG_DEPTH).setAngle(0).setCrop();
    this.tweens.add({ targets: sprite.image, scale: scale * DRAGGED_SCALE, duration: 90 });
  }

  /** Přijaté jablko zapadne do misky, kolečko v bublině se vyplní. */
  private dropIntoBowl(index: number, count: number): void {
    const sprite = this.apples[index];
    this.settleApples(true);
    this.view?.setFilled(count - 1, false);
    if (!sprite || !this.view) {
      this.view?.setFilled(count, true);
      return;
    }
    const target = this.view.bowlPoint;
    this.tweens.killTweensOf(sprite.image);
    this.tweens.add({
      targets: sprite.image,
      x: target.x,
      y: target.y,
      scale: sprite.image.scale * 0.4,
      duration: INTO_BOWL_MS,
      ease: 'Quad.easeIn',
      onComplete: () => {
        sprite.image.setVisible(false).setDepth(APPLE_DEPTH);
        this.view?.setFilled(this.session.fed(), true);
      },
    });
  }

  /** Nepřijaté jablko se odkutálí zpátky na své místo v košíku. */
  private releaseFromFinger(index: number): void {
    const sprite = this.apples[index];
    if (sprite) {
      sprite.pointerId = null;
    }
  }

  private rollBack(index: number): void {
    const sprite = this.apples[index];
    if (!sprite) {
      return;
    }
    const { image, slot } = sprite;
    this.tweens.killTweensOf(image);
    const rest = this.restingPoint(slot);
    const turns = rest.x < image.x ? -360 : 360;
    this.aimHitArea(sprite);
    this.tweens.add({
      targets: image,
      x: rest.x,
      y: rest.y,
      scale: restingScale(image, slot),
      angle: turns,
      duration: RETURN_MS,
      ease: 'Quad.easeOut',
      onComplete: () => {
        image.setAngle(0).setDepth(this.restingDepth(slot));
        this.tuckIntoBasket(image);
      },
    });
  }

  /** Otočení zařízení: stejné kolo v novém rozložení, držená jablka se vrátí. */
  private onGameAreaChanged(): void {
    this.gameArea = this.readGameArea();
    this.cancelAllDrags();
    this.layout = layoutHedgehogScreen(this.gameArea, this.session.wish());
    this.drawBackground();
    this.view?.relayout(this.layout, this.session.fed());
    this.drawBasket();
    this.drawApples(false);
    this.starRow.redraw();
    this.progressMap.relayout();
    this.rudy.relayout();
  }
}

/** Velikost jablka ležícího na místě `slot`. */
function restingScale(image: Phaser.GameObjects.Image, slot: Rect): number {
  return Math.min(slot.width / image.width, slot.height / image.height);
}

/** Horní hrana přední stěny košíku: uprostřed a u kraje (díl výšky obrázku). */
const BASKET_RIM_CENTER_SHARE = 0.574;
const BASKET_RIM_SIDE_SHARE = 0.468;
/** Přední okraj (pletený provaz) je silný asi takový díl výšky obrázku. */
const BASKET_RIM_ROPE_SHARE = 0.05;

/**
 * Kde končí viditelná část jablka široké `width` na místě `x`: pod
 * provazem předního okraje košíku, u kraje košíku výš, protože okraj
 * je oblouk.
 */
function basketRimAt(basket: Rect, x: number, width: number): number {
  const halfWidth = basket.width / 2;
  const center = basket.left + halfWidth;
  const outer = Math.min(1, (Math.abs(x - center) + width / 2) / halfWidth);
  const arc = Math.sqrt(1 - outer * outer);
  const share = BASKET_RIM_SIDE_SHARE + (BASKET_RIM_CENTER_SHARE - BASKET_RIM_SIDE_SHARE) * arc;
  return basket.top + basket.height * (share + BASKET_RIM_ROPE_SHARE);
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
