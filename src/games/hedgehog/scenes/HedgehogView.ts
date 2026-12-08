import Phaser from 'phaser';

import { colorNumber } from '../../../shared/logic/theme';
import type { HedgehogScreenLayout, Rect } from '../logic/hedgehogLayout';
import { APPLE_TEXTURE, BOWL_FRONT_TEXTURE, BOWL_TEXTURE, POSE_TEXTURES } from './hedgehogTextures';
import type { HedgehogPose } from './hedgehogTextures';

const BUBBLE_COLOR = colorNumber('#FFFFFF');
const BUBBLE_OUTLINE = colorNumber('#8A6A4A');
const DOT_EMPTY = colorNumber('#FFFFFF');
const DOT_OUTLINE = colorNumber('#B9A58E');
const DOT_FILLED = colorNumber('#E53935');
const DOT_FILLED_OUTLINE = colorNumber('#9E1B17');
/** Tloušťka obrysů v CSS px. */
const OUTLINE_CSS = 3;
/** Jablíčka v misce jako díl šířky misky. */
const BOWL_APPLE_SHARE = 0.5;
/** Přední okraj misky (díl výšky obrázku) a kolik z jablíčka schová. */
const BOWL_RIM_SHARE = 0.35;
const BOWL_APPLE_SINK = 0.25;
/** Hromádka v misce: dole nejvýš 3 jablíčka, zbytek na nich. */
const BOWL_BOTTOM_ROW = 3;
const BOWL_APPLE_STEP = 0.52;
/** Hloubky: zadní miska, jablíčka v ní, přední stěna misky. */
const BOWL_DEPTH = 1.4;
const BOWL_APPLE_DEPTH = 1.5;
const BOWL_FRONT_DEPTH = 2;

/**
 * Ježek s miskou a bublinou přání (#213 AC1): ježek v póze (čeká, papá,
 * raduje se), nad ním bublina s kolečky, která se plní s každým přijatým
 * jablkem, a v misce přijatá jablíčka. Ťuknutí na ježka ohlásí `onTap`.
 */
export class HedgehogView {
  private readonly hedgehog: Phaser.GameObjects.Image;
  private readonly bowl: Phaser.GameObjects.Image;
  private readonly bowlFront: Phaser.GameObjects.Image;
  private readonly bubble: Phaser.GameObjects.Graphics;
  private readonly hitZone: Phaser.GameObjects.Zone;
  private dots: Phaser.GameObjects.Arc[] = [];
  private bowlApples: Phaser.GameObjects.Image[] = [];
  private filled = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private layout: HedgehogScreenLayout,
    onTap: () => void,
  ) {
    this.bowl = scene.add.image(0, 0, BOWL_TEXTURE).setDepth(BOWL_DEPTH);
    this.bowlFront = scene.add.image(0, 0, BOWL_FRONT_TEXTURE).setDepth(BOWL_FRONT_DEPTH);
    this.hedgehog = scene.add.image(0, 0, POSE_TEXTURES.wait).setOrigin(0.5, 1).setDepth(1);
    this.bubble = scene.add.graphics().setDepth(1);
    this.hitZone = scene.add.zone(0, 0, 1, 1).setOrigin(0).setInteractive();
    this.hitZone.on(Phaser.Input.Events.POINTER_DOWN, () => {
      this.wiggle();
      onTap();
    });
    this.relayout(layout, 0);
  }

  /** Nové rozložení (otočení, nové kolo): stejná póza a stejně plných koleček. */
  relayout(layout: HedgehogScreenLayout, filled: number): void {
    this.layout = layout;
    const { hedgehog, bowl } = layout;
    this.scene.tweens.killTweensOf(this.hedgehog);
    this.placeHedgehog();
    fitInto(this.bowl, bowl);
    fitInto(this.bowlFront, bowl);
    this.hitZone.setPosition(hedgehog.left, hedgehog.top).setSize(hedgehog.width, hedgehog.height);
    this.hitZone.input?.hitArea.setTo(0, 0, hedgehog.width, hedgehog.height);
    this.drawBubble();
    this.setFilled(filled, false);
  }

  /** Nové kolo: prázdná kolečka, prázdná miska, ježek čeká. */
  startRound(layout: HedgehogScreenLayout): void {
    this.setPose('wait');
    this.relayout(layout, 0);
    this.scene.tweens.add({
      targets: this.dots,
      scale: { from: 0, to: 1 },
      duration: 260,
      ease: 'Back.easeOut',
      delay: this.scene.tweens.stagger(60, {}),
    });
  }

  /** Kolik koleček je vyplněných a kolik jablíček je v misce. */
  setFilled(count: number, animate: boolean): void {
    this.filled = count;
    this.dots.forEach((dot, index) => {
      const on = index < count;
      dot.setFillStyle(on ? DOT_FILLED : DOT_EMPTY);
      dot.setStrokeStyle(this.outline(), on ? DOT_FILLED_OUTLINE : DOT_OUTLINE);
    });
    this.drawBowlApples();
    const last = this.dots[count - 1];
    if (animate && last) {
      this.scene.tweens.killTweensOf(last);
      last.setScale(1);
      this.scene.tweens.add({ targets: last, scale: 1.35, duration: 140, yoyo: true });
    }
  }

  /** Místo, kam jablko zapadne: střed předního okraje misky. */
  get bowlPoint(): { x: number; y: number } {
    return { x: this.bowl.x, y: this.bowlRimY() };
  }

  /** Odkud vyletí hvězdička: hlava ježka. */
  get starOrigin(): { x: number; y: number } {
    const { hedgehog } = this.layout;
    return { x: hedgehog.left + hedgehog.width / 2, y: hedgehog.top + hedgehog.height * 0.3 };
  }

  setPose(pose: HedgehogPose): void {
    this.hedgehog.setTexture(POSE_TEXTURES[pose]);
    this.placeHedgehog();
  }

  /** Papání: póza s jablkem a žvýkání. */
  eat(): void {
    this.scene.tweens.killTweensOf(this.hedgehog);
    this.setPose('eat');
    this.scene.tweens.add({
      targets: this.hedgehog,
      scaleY: this.hedgehog.scaleY * 0.94,
      duration: 160,
      yoyo: true,
      repeat: 3,
    });
  }

  /** Radost: póza s rukama nahoře a poskočení. */
  cheer(): void {
    this.scene.tweens.killTweensOf(this.hedgehog);
    this.setPose('happy');
    this.scene.tweens.add({
      targets: this.hedgehog,
      y: this.hedgehog.y - this.layout.hedgehog.height * 0.08,
      duration: 180,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }

  /** Jablko navíc: ježek vlídně zavrtí hlavou (AC3). */
  shakeHead(): void {
    // Přerušené žvýkání nebo poskočení nesmí nechat ježka splácnutého.
    this.scene.tweens.killTweensOf(this.hedgehog);
    this.placeHedgehog();
    this.scene.tweens.add({
      targets: this.hedgehog,
      angle: { from: -7, to: 7 },
      duration: 140,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => this.hedgehog.setAngle(0),
    });
  }

  /** Kolečka v bublině při přání jedno po druhém poskočí. */
  pulseBubble(): void {
    this.dots.forEach((dot, index) => {
      // Rozběhnuté poskočení z nového kola by si zapamatovalo nulovou velikost.
      this.scene.tweens.killTweensOf(dot);
      dot.setScale(1);
      this.scene.tweens.add({
        targets: dot,
        scale: 1.2,
        duration: 150,
        yoyo: true,
        delay: index * 90,
      });
    });
  }

  /** Ťuknutí na ježka: malé poskočení. */
  private wiggle(): void {
    // Vždy z klidové velikosti, aby rychlé ťukání ježka nezvětšovalo.
    this.scene.tweens.killTweensOf(this.hedgehog);
    this.placeHedgehog();
    this.scene.tweens.add({
      targets: this.hedgehog,
      scaleX: this.hedgehog.scaleX * 1.05,
      scaleY: this.hedgehog.scaleY * 0.95,
      duration: 110,
      yoyo: true,
    });
  }

  private placeHedgehog(): void {
    const { hedgehog } = this.layout;
    this.hedgehog.setAngle(0);
    fitInto(this.hedgehog, hedgehog);
    this.hedgehog.setPosition(hedgehog.left + hedgehog.width / 2, hedgehog.top + hedgehog.height);
  }

  private outline(): number {
    return OUTLINE_CSS * this.layout.unitsPerCssPx;
  }

  /** Bublina s ocáskem k ježkovi a prázdná kolečka. */
  private drawBubble(): void {
    const { bubble, hedgehog, bubbleBodyHeight, dots } = this.layout;
    const body = Math.min(bubbleBodyHeight, bubble.height);
    const radius = body / 2;
    const tailX = Phaser.Math.Clamp(
      hedgehog.left + hedgehog.width / 2,
      bubble.left + radius,
      bubble.left + bubble.width - radius,
    );
    const tailWidth = body * 0.5;
    const graphics = this.bubble;
    graphics.clear();
    graphics.fillStyle(BUBBLE_COLOR, 1).lineStyle(this.outline(), BUBBLE_OUTLINE, 1);
    graphics.fillRoundedRect(bubble.left, bubble.top, bubble.width, body, radius);
    graphics.strokeRoundedRect(bubble.left, bubble.top, bubble.width, body, radius);
    const tail = [
      new Phaser.Math.Vector2(tailX - tailWidth / 2, bubble.top + body - this.outline()),
      new Phaser.Math.Vector2(tailX, bubble.top + bubble.height),
      new Phaser.Math.Vector2(tailX + tailWidth / 2, bubble.top + body - this.outline()),
    ];
    graphics.fillPoints(tail, true);
    graphics.strokeLineShape(new Phaser.Geom.Line(tail[0]?.x, tail[0]?.y, tailX, tail[1]?.y));
    graphics.strokeLineShape(new Phaser.Geom.Line(tailX, tail[1]?.y, tail[2]?.x, tail[2]?.y));
    this.clearDots();
    this.dots = dots.map((dot) =>
      this.scene.add
        .circle(dot.left + dot.width / 2, dot.top + dot.height / 2, dot.width / 2, DOT_EMPTY)
        .setStrokeStyle(this.outline(), DOT_OUTLINE)
        .setDepth(1),
    );
  }

  private clearDots(): void {
    for (const dot of this.dots) {
      this.scene.tweens.killTweensOf(dot);
      dot.destroy();
    }
    this.dots = [];
  }

  /** Přední okraj misky na obrazovce. */
  private bowlRimY(): number {
    const top = this.bowl.y - this.bowl.displayHeight / 2;
    return top + this.bowl.displayHeight * BOWL_RIM_SHARE;
  }

  /**
   * Přijatá jablíčka leží v misce na hromádce: dole vedle sebe nejvýš tři,
   * další na nich. Přední stěna misky schová jen jejich spodek.
   */
  private drawBowlApples(): void {
    this.clearBowlApples();
    const size = this.bowl.displayWidth * BOWL_APPLE_SHARE;
    const step = size * BOWL_APPLE_STEP;
    const bottomCenterY = this.bowlRimY() + size * BOWL_APPLE_SINK - size / 2;
    const rows = [
      Math.min(BOWL_BOTTOM_ROW, this.filled),
      Math.max(0, this.filled - BOWL_BOTTOM_ROW),
    ];
    rows.forEach((inRow, row) => {
      for (let column = 0; column < inRow; column += 1) {
        const x = this.bowl.x + (column - (inRow - 1) / 2) * step;
        const y = bottomCenterY - row * size * 0.5;
        const apple = this.scene.add
          .image(x, y, APPLE_TEXTURE)
          .setDepth(BOWL_APPLE_DEPTH - row * 0.01);
        apple.setScale(size / apple.height);
        this.bowlApples.push(apple);
      }
    });
  }

  private clearBowlApples(): void {
    for (const apple of this.bowlApples) {
      apple.destroy();
    }
    this.bowlApples = [];
  }
}

/** Obrázek celý v obdélníku (bez deformace), na jeho středu. */
function fitInto(image: Phaser.GameObjects.Image, rect: Rect): void {
  const scale = Math.min(rect.width / image.width, rect.height / image.height);
  image.setScale(scale);
  image.setPosition(rect.left + rect.width / 2, rect.top + rect.height / 2);
}
