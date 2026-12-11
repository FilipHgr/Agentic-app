import Phaser from 'phaser';

import { WHITE, colorNumber } from '../../../shared/logic/theme';
import type { Rect } from '../logic/crosswordLayout';
import type { CrosswordPicture } from '../logic/crosswordPuzzle';
import { pictureTexture } from './crosswordTextures';

const CARD_FILL = colorNumber(WHITE);
const CARD_BORDER = colorNumber('#B8D6FF');
const SHADOW = 0x000000;
const SHADOW_ALPHA = 0.1;
/** Dort tajenky má zlatou záři. */
const CAKE_GLOW = colorNumber('#FFD60A');

const CORNER_SHARE = 0.18;
const PICTURE_SHARE = 0.86;
const BORDER_CSS = 3;
const SHADOW_OFFSET_CSS = 4;
const GLOW_SPREAD_CSS = 10;

/**
 * Velký obrázek aktuálního slova (#220 AC3): bílá karta s obrázkem,
 * ťuknutí zopakuje slovo i potřebné písmeno. Když hlas říká slovo, karta
 * se nadechne. Po tajence ukáže dort se zlatou září (AC5).
 */
export class WordPicture {
  private readonly container: Phaser.GameObjects.Container;
  private readonly image: Phaser.GameObjects.Image;
  private readonly glow: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rect: Rect,
    picture: CrosswordPicture,
    unit: number,
  ) {
    const { width, height } = rect;
    const radius = CORNER_SHARE * Math.min(width, height);
    const grow = GLOW_SPREAD_CSS * unit;
    this.glow = scene.add
      .graphics()
      .fillStyle(CAKE_GLOW, 0.5)
      .fillRoundedRect(
        -width / 2 - grow,
        -height / 2 - grow,
        width + 2 * grow,
        height + 2 * grow,
        radius + grow,
      )
      .setAlpha(0);
    const border = BORDER_CSS * unit;
    const card = scene.add
      .graphics()
      .fillStyle(SHADOW, SHADOW_ALPHA)
      .fillRoundedRect(-width / 2, -height / 2 + SHADOW_OFFSET_CSS * unit, width, height, radius)
      .fillStyle(CARD_FILL, 1)
      .fillRoundedRect(-width / 2, -height / 2, width, height, radius)
      .lineStyle(border, CARD_BORDER, 1)
      .strokeRoundedRect(
        -width / 2 + border / 2,
        -height / 2 + border / 2,
        width - border,
        height - border,
        radius,
      );
    this.image = scene.add.image(0, 0, pictureTexture(picture));
    this.fitImage();
    this.container = scene.add
      .container(rect.left + width / 2, rect.top + height / 2, [this.glow, card, this.image])
      .setDepth(1);
  }

  /** Ukáže obrázek slova (`popIn`: s poskočením, nový řádek). */
  show(picture: CrosswordPicture, popIn: boolean): void {
    this.image.setTexture(pictureTexture(picture));
    this.fitImage();
    this.scene.tweens.killTweensOf([this.container, this.glow]);
    this.glow.setAlpha(0);
    this.container.setScale(1);
    if (popIn) {
      this.container.setScale(0.6);
      this.scene.tweens.add({
        targets: this.container,
        scale: 1,
        duration: 320,
        ease: 'Back.easeOut',
      });
    }
  }

  /** Dort tajenky: poskočí a zlatě zazáří. */
  showCake(picture: CrosswordPicture): void {
    this.show(picture, true);
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.3, to: 1 },
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Ťuknutí: karta se krátce zmáčkne. */
  press(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.setScale(1);
    this.scene.tweens.add({
      targets: this.container,
      scale: 0.92,
      duration: 80,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Hlas říká slovo: karta se nadechne. */
  pulse(): void {
    if (this.scene.tweens.isTweening(this.container)) {
      return;
    }
    this.scene.tweens.add({
      targets: this.container,
      scale: 1.05,
      duration: 220,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.container, this.glow]);
    this.container.destroy();
  }

  /** Obrázek se vejde do karty se zachovaným poměrem stran. */
  private fitImage(): void {
    const side = Math.min(this.rect.width, this.rect.height) * PICTURE_SHARE;
    const frame = this.image.frame;
    const scale = side / Math.max(frame.width, frame.height, 1);
    this.image.setScale(scale);
  }
}
