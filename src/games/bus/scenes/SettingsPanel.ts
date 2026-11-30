import Phaser from 'phaser';

import { colorNumber } from '../../../shared/logic/theme';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import type { BusSettings } from '../logic/busSettings';
import { layoutBusSettings } from '../logic/busSettingsLayout';
import type { BusSettingsLayout } from '../logic/busSettingsLayout';
import { CONFIRM_BUTTON_STYLE, SETTINGS_PANEL_BACKGROUND } from '../logic/theme';
import { OPTION_BOUNCE_MS, OPTION_BOUNCE_SCALE, SettingsRowsView } from './SettingsRowsView';

/** Panel je nad vším ostatním, aby ťuknutí nepropadla do hry pod ním. */
export const PANEL_DEPTH = 100;
export const PANEL_FADE_MS = 150;

/** Co panel potřebuje od sezení hry. */
export interface SettingsPanelHost {
  /** Volby v otevřeném nastavení. */
  readonly choice: () => BusSettings | null;
  readonly choose: (change: Partial<BusSettings>) => void;
  readonly confirm: () => void;
}

/**
 * Nastavení hry Autobus pro rodiče (#206) ve stejném vzhledu jako ve
 * Znaménkách: řady „Do kolika“ a „Odpověď“ (`SettingsRowsView`) a zelené ✓.
 * Rozměry jsou v `busSettingsLayout.ts`, co je vybrané a co ✓ udělá, řídí
 * sezení hry.
 */
export class SettingsPanel {
  private readonly container: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    area: GameArea,
    private readonly host: SettingsPanelHost,
  ) {
    this.container = scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    this.fitTo(area);
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: PANEL_FADE_MS });
  }

  /** Po otočení nebo změně lišty se panel nakreslí podle nové plochy; volby zůstanou. */
  fitTo(area: GameArea): void {
    this.scene.tweens.killTweensOf(this.container.list);
    this.container.removeAll(true);
    // Neprůhledné pozadí stejné barvy jako stránka zachytí všechna ťuknutí.
    const backdrop = this.scene.add
      .rectangle(0, 0, area.width, area.height, colorNumber(SETTINGS_PANEL_BACKGROUND), 1)
      .setOrigin(0)
      .setInteractive();
    this.container.add(backdrop);
    const layout = layoutBusSettings(area);
    // Řady se kreslí do kontejneru panelu a zmizí s ním (i po otočení).
    new SettingsRowsView(
      this.scene,
      this.container,
      layout.rows,
      layout.optionLook,
      this.host.choice,
      this.host.choose,
    );
    this.container.add(this.createConfirm(layout.confirm));
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy();
  }

  private createConfirm(slot: BusSettingsLayout['confirm']): Phaser.GameObjects.Container {
    const { size } = slot;
    const half = size / 2;
    const background = this.scene.add
      .graphics()
      .fillStyle(colorNumber(CONFIRM_BUTTON_STYLE.fill), 1)
      .fillRoundedRect(-half, -half, size, size, size * CONFIRM_BUTTON_STYLE.cornerShare);
    const tick = this.scene.add
      .graphics()
      .lineStyle(size * CONFIRM_BUTTON_STYLE.tickShare, colorNumber(CONFIRM_BUTTON_STYLE.tick), 1)
      .beginPath()
      .moveTo(-size * 0.27, 0)
      .lineTo(-size * 0.07, size * 0.2)
      .lineTo(size * 0.28, -size * 0.18)
      .strokePath();
    const button = this.scene.add
      .container(slot.x, slot.y, [background, tick])
      .setSize(size, size)
      .setInteractive();
    // Krátké zhoupnutí jako u voleb, panel se zavře až po něm (jen jednou).
    let confirming = false;
    button.on('pointerdown', () => {
      if (confirming) {
        return;
      }
      confirming = true;
      this.scene.tweens.add({
        targets: button,
        scale: { from: 1, to: OPTION_BOUNCE_SCALE },
        duration: OPTION_BOUNCE_MS,
        yoyo: true,
        onComplete: () => this.host.confirm(),
      });
    });
    return button;
  }
}
