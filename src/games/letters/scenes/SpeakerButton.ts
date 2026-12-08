import Phaser from 'phaser';

import { BLUE, WHITE, colorNumber } from '../../../shared/logic/theme';
import type { Rect } from '../logic/lettersLayout';

const BUTTON_FILL = colorNumber(BLUE);
const ICON_COLOR = colorNumber(WHITE);
const SHADOW = 0x000000;
const SHADOW_ALPHA = 0.12;
const SHADOW_OFFSET_CSS = 4;

/**
 * Velké kulaté tlačítko s reproduktorem (#214 AC5): ťuknutí znovu řekne
 * hledané písmeno. Ikona je nakreslená (reproduktor a dvě vlnky), žádný
 * text. Když hlas mluví, tlačítko se nadechne a vlnky zablikají.
 */
export class SpeakerButton {
  private readonly container: Phaser.GameObjects.Container;
  private readonly waves: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    rect: Rect,
    unit: number,
  ) {
    const radius = Math.min(rect.width, rect.height) / 2;
    const shadow = scene.add
      .graphics()
      .fillStyle(SHADOW, SHADOW_ALPHA)
      .fillCircle(0, SHADOW_OFFSET_CSS * unit, radius);
    const body = scene.add.graphics().fillStyle(BUTTON_FILL, 1).fillCircle(0, 0, radius);
    const icon = scene.add.graphics();
    drawSpeaker(icon, radius);
    this.waves = scene.add.graphics();
    drawWaves(this.waves, radius);
    this.container = scene.add
      .container(rect.left + rect.width / 2, rect.top + rect.height / 2, [
        shadow,
        body,
        icon,
        this.waves,
      ])
      .setDepth(1);
  }

  /** Ťuknutí: tlačítko se krátce zmáčkne. */
  press(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.setScale(1);
    this.scene.tweens.add({
      targets: this.container,
      scale: 0.9,
      duration: 80,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Hlas říká hledané písmeno: tlačítko se nadechne a vlnky zablikají. */
  pulse(): void {
    this.scene.tweens.killTweensOf(this.waves);
    this.waves.setAlpha(1);
    this.scene.tweens.add({
      targets: this.waves,
      alpha: 0.3,
      duration: 260,
      yoyo: true,
      repeat: 2,
    });
    this.scene.tweens.add({
      targets: this.container,
      scale: 1.08,
      duration: 200,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.container, this.waves]);
    this.container.destroy();
  }
}

/** Reproduktor: obdélníček a kužel, mírně vlevo od středu tlačítka. */
function drawSpeaker(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const unit = radius / 10;
  const shift = -2.2 * unit;
  graphics.fillStyle(ICON_COLOR, 1);
  graphics.fillRoundedRect(shift - 3.4 * unit, -1.9 * unit, 2.6 * unit, 3.8 * unit, 0.6 * unit);
  graphics.fillPoints(
    [
      new Phaser.Geom.Point(shift - 1.2 * unit, -1.9 * unit),
      new Phaser.Geom.Point(shift + 2.4 * unit, -4.6 * unit),
      new Phaser.Geom.Point(shift + 2.4 * unit, 4.6 * unit),
      new Phaser.Geom.Point(shift - 1.2 * unit, 1.9 * unit),
    ],
    true,
  );
}

/** Dvě zvukové vlnky vpravo od reproduktoru. */
function drawWaves(graphics: Phaser.GameObjects.Graphics, radius: number): void {
  const unit = radius / 10;
  const centerX = 0.6 * unit;
  graphics.lineStyle(1.1 * unit, ICON_COLOR, 1);
  for (const wave of [2.6, 4.8]) {
    graphics.beginPath();
    graphics.arc(
      centerX,
      0,
      wave * unit,
      Phaser.Math.DegToRad(-50),
      Phaser.Math.DegToRad(50),
      false,
    );
    graphics.strokePath();
  }
}
