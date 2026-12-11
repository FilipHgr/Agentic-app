import Phaser from 'phaser';

import { BLUE, FONT_FAMILY, colorNumber } from '../../../shared/logic/theme';
import type { Rect } from '../logic/crosswordLayout';

/** Dlaždice písmene jako tlačítka čísel ostatních her (Apple styl, A3). */
const TILE_FILL = colorNumber('#E5F0FF');
const TILE_BORDER = colorNumber('#B8D6FF');
const SHADOW = 0x000000;
const SHADOW_ALPHA = 0.08;
/** Pulzující nápověda: zlatá záře kolem dlaždice. */
const HINT_GLOW = colorNumber('#FFD60A');

const CORNER_SHARE = 0.2;
const LETTER_SIZE_SHARE = 0.62;
const BORDER_CSS = 2;
const SHADOW_OFFSET_CSS = 3;
const GLOW_SPREAD_CSS = 8;
const SHAKE_CSS = 9;
const HINT_SCALE = 1.08;

/**
 * Jedna dlaždice nabídky s velkým modrým písmenem (#220 AC2, AC4). Je to
 * kontejner se středem uprostřed dlaždice, aby šla zatřást, pulzovat
 * a zmizet kolem středu. Co dlaždice ukazuje, řídí sezení.
 */
export class LetterTile {
  private readonly container: Phaser.GameObjects.Container;
  private readonly glow: Phaser.GameObjects.Graphics;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private gone = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rect: Rect,
    letter: string,
    private readonly unit: number,
  ) {
    const { width, height } = rect;
    const radius = CORNER_SHARE * Math.min(width, height);
    this.glow = scene.add.graphics().setAlpha(0);
    for (const [spread, alpha] of [
      [GLOW_SPREAD_CSS, 0.35],
      [GLOW_SPREAD_CSS / 2, 0.6],
    ] as const) {
      const grow = spread * unit;
      this.glow
        .fillStyle(HINT_GLOW, alpha)
        .fillRoundedRect(
          -width / 2 - grow,
          -height / 2 - grow,
          width + 2 * grow,
          height + 2 * grow,
          radius + grow,
        );
    }
    const border = BORDER_CSS * unit;
    const face = scene.add
      .graphics()
      .fillStyle(SHADOW, SHADOW_ALPHA)
      .fillRoundedRect(-width / 2, -height / 2 + SHADOW_OFFSET_CSS * unit, width, height, radius)
      .fillStyle(TILE_FILL, 1)
      .fillRoundedRect(-width / 2, -height / 2, width, height, radius)
      .lineStyle(border, TILE_BORDER, 1)
      .strokeRoundedRect(
        -width / 2 + border / 2,
        -height / 2 + border / 2,
        width - border,
        height - border,
        radius,
      );
    const label = scene.add
      .text(0, 0, letter, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(height * LETTER_SIZE_SHARE)}px`,
        fontStyle: 'bold',
        color: BLUE,
      })
      .setOrigin(0.5, 0.5);
    this.container = scene.add
      .container(rect.left + width / 2, rect.top + height / 2, [this.glow, face, label])
      .setDepth(1);
  }

  /** Střed dlaždice v herních jednotkách. */
  get center(): { x: number; y: number } {
    return { x: this.rect.left + this.rect.width / 2, y: this.rect.top + this.rect.height / 2 };
  }

  /** Dlaždice se objeví s malým poskočením. */
  popIn(delayMs: number): void {
    this.container.setScale(0);
    this.scene.tweens.add({
      targets: this.container,
      scale: 1,
      duration: 280,
      delay: delayMs,
      ease: 'Back.easeOut',
    });
  }

  /** Správné písmeno: dlaždice se krátce zmáčkne. */
  press(): void {
    this.stopHint();
    this.scene.tweens.killTweensOf(this.container);
    this.container.setScale(1);
    this.scene.tweens.add({
      targets: this.container,
      scale: 0.88,
      duration: 80,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Písmeno už slovo nepotřebuje: dlaždice se zmenší a zmizí. */
  vanish(animate = true): void {
    if (this.gone) {
      return;
    }
    this.gone = true;
    this.stopHint();
    this.scene.tweens.killTweensOf(this.container);
    if (!animate) {
      this.container.setVisible(false);
      return;
    }
    this.scene.tweens.add({
      targets: this.container,
      scale: 0,
      alpha: 0,
      duration: 220,
      delay: 90,
      ease: 'Back.easeIn',
      onComplete: () => this.container.setVisible(false),
    });
  }

  /** Špatné písmeno: dlaždice se jemně zatřese a zůstane v nabídce. */
  shake(): void {
    const restX = this.center.x;
    this.scene.tweens.add({
      targets: this.container,
      x: { from: restX - SHAKE_CSS * this.unit, to: restX + SHAKE_CSS * this.unit },
      duration: 70,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => this.container.setX(restX),
    });
  }

  /** Nápověda po 2 chybách: dlaždice pulzuje se zlatou září, dokud na ni dítě neťukne. */
  hint(): void {
    if (this.gone || this.hintTween !== null) {
      return;
    }
    this.glow.setAlpha(1);
    this.hintTween = this.scene.tweens.add({
      targets: this.container,
      scale: HINT_SCALE,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  destroy(): void {
    this.stopHint();
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy();
  }

  private stopHint(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.glow.setAlpha(0);
    this.container.setScale(1);
  }
}
