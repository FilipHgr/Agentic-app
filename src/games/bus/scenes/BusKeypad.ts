import Phaser from 'phaser';

import { colorNumber, FONT_FAMILY } from '../../../shared/logic/theme';
import type { BusScreenLayout, KeyLayout } from '../logic/busLayout';
import { KEY_STYLE } from '../logic/theme';

/** O kolik stupňů se zhoupne tlačítko, když se ťuknutí nepočítá. */
const SWAY_DEGREES = 6;
/** Jak dlouho je tlačítko po chybě šedé. */
const WRONG_LOOK_MS = 450;

type KeyLook = 'idle' | 'correct' | 'wrong';

interface KeyButton {
  readonly value: number;
  readonly container: Phaser.GameObjects.Container;
  readonly background: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly rect: KeyLayout['rect'];
}

/**
 * Číselník 0 až 10 pod příkladem (#202 AC2). Tlačítka jsou jako
 * v Počítání: světle modrá s modrými číslicemi, po správné odpovědi
 * zelené, po chybě chvíli šedá (nikdy červená, chyba netrestá). Než se
 * ukáže příklad, je číselník pobledlý.
 */
export class BusKeypad {
  private readonly keys: KeyButton[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: BusScreenLayout,
    onTap: (value: number) => void,
  ) {
    this.keys = layout.keys.map((key) => this.createKey(key, onTap));
  }

  destroy(): void {
    for (const key of this.keys) {
      this.scene.tweens.killTweensOf(key.container);
      key.container.destroy();
    }
  }

  /** Jde odpovídat (příklad je vidět), nebo je číselník pobledlý? */
  setEnabled(enabled: boolean): void {
    for (const key of this.keys) {
      key.container.setAlpha(enabled ? 1 : KEY_STYLE.disabledAlpha);
    }
  }

  setVisible(visible: boolean): void {
    for (const key of this.keys) {
      key.container.setVisible(visible);
    }
  }

  /** Všechna tlačítka znovu modrá (nový příklad). */
  resetLooks(): void {
    for (const key of this.keys) {
      this.paint(key, 'idle');
    }
  }

  /** Správné číslo zezelená a poskočí. */
  markCorrect(value: number): void {
    const key = this.keys.find((candidate) => candidate.value === value);
    if (!key) {
      return;
    }
    this.paint(key, 'correct');
    this.scene.tweens.add({
      targets: key.container,
      scale: 1.15,
      duration: 150,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Ťuknutí, které se nepočítá: tlačítko se tiše zhoupne (bez tónu). */
  sway(value: number): void {
    const key = this.keys.find((candidate) => candidate.value === value);
    if (!key || this.scene.tweens.isTweening(key.container)) {
      return;
    }
    key.container.angle = 0;
    this.scene.tweens.add({
      targets: key.container,
      angle: SWAY_DEGREES,
      duration: 80,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        key.container.angle = 0;
      },
    });
  }

  /** Špatné číslo na chvíli zešedne a zatřese se; nic se nebere. */
  markWrong(value: number, unit: number): void {
    const key = this.keys.find((candidate) => candidate.value === value);
    if (!key) {
      return;
    }
    this.paint(key, 'wrong');
    const x = key.rect.left + key.rect.width / 2;
    this.scene.tweens.killTweensOf(key.container);
    key.container.x = x;
    this.scene.tweens.add({
      targets: key.container,
      x: x + 6 * unit,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        key.container.x = x;
      },
    });
    this.scene.time.delayedCall(WRONG_LOOK_MS, () => {
      if (key.container.active) {
        this.paint(key, 'idle');
      }
    });
  }

  private createKey(key: KeyLayout, onTap: (value: number) => void): KeyButton {
    const { rect } = key;
    const background = this.scene.add.graphics();
    const label = this.scene.add
      .text(0, 0, String(key.value), {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(this.layout.keyFontSize)}px`,
        fontStyle: KEY_STYLE.fontWeight,
        color: KEY_STYLE.digit,
      })
      .setOrigin(0.5);
    const container = this.scene.add.container(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      [background, label],
    );
    container.setSize(rect.width, rect.height).setInteractive();
    container.on('pointerdown', () => onTap(key.value));
    const button = { value: key.value, container, background, label, rect };
    this.paint(button, 'idle');
    return button;
  }

  private paint(key: KeyButton, look: KeyLook): void {
    const { width, height } = key.rect;
    const unit = this.layout.unitsPerCssPx;
    const fill =
      look === 'correct'
        ? KEY_STYLE.correctFill
        : look === 'wrong'
          ? KEY_STYLE.wrongFill
          : KEY_STYLE.fill;
    const digit =
      look === 'correct'
        ? KEY_STYLE.correctDigit
        : look === 'wrong'
          ? KEY_STYLE.wrongDigit
          : KEY_STYLE.digit;
    const border = look === 'idle' ? KEY_STYLE.border : fill;
    const borderWidth = KEY_STYLE.borderWidth * unit;
    const radius = this.layout.keyCornerRadius;
    key.background
      .clear()
      .fillStyle(colorNumber(fill), 1)
      .fillRoundedRect(-width / 2, -height / 2, width, height, radius)
      .lineStyle(borderWidth, colorNumber(border), 1)
      .strokeRoundedRect(
        -width / 2 + borderWidth / 2,
        -height / 2 + borderWidth / 2,
        width - borderWidth,
        height - borderWidth,
        radius - borderWidth / 2,
      );
    key.label.setColor(digit);
  }
}
