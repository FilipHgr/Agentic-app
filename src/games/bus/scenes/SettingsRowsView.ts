import Phaser from 'phaser';

import { FONT_FAMILY, colorNumber } from '../../../shared/logic/theme';
import { drawPencilIcon } from '../../../shared/ui/pencilIcon';
import { settingsChange } from '../logic/busSettings';
import type { BusSettings } from '../logic/busSettings';
import type {
  BusSettingsLayout,
  SettingsOptionSlot,
  SettingsRow,
  SettingsRowKind,
  SettingsRowLabel,
} from '../logic/busSettingsLayout';
import { SETTINGS_LABEL_COLOR, SETTINGS_OPTION_STYLE } from '../logic/theme';

/** Zhoupnutí volby po ťuknutí. */
export const OPTION_BOUNCE_SCALE = 1.08;
export const OPTION_BOUNCE_MS = 90;

interface OptionView {
  readonly kind: SettingsRowKind;
  readonly change: Partial<BusSettings>;
  readonly slot: SettingsOptionSlot;
  readonly button: Phaser.GameObjects.Container;
  readonly background: Phaser.GameObjects.Graphics;
  /** Obsah volby, který se přebarví podle výběru (symboly nebo tužka). */
  readonly paint: (selected: boolean) => void;
}

/**
 * Řady nastavení Autobusu (#206) s popisky a volbami: „Do kolika“ (10, 20)
 * a „Odpověď“ (číselník „123“, psaní tužka). Vybrané volby jsou plně modré
 * jako v Počítání. Kreslí je panel nastavení i průvodce nastavením (#207),
 * který řady navíc ztlumí a vypne (`setRowStyle`).
 */
export class SettingsRowsView {
  private readonly options: OptionView[] = [];
  private readonly labels = new Map<SettingsRowKind, Phaser.GameObjects.Text>();
  private readonly tappable = new Set<SettingsRowKind>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly container: Phaser.GameObjects.Container,
    rows: readonly SettingsRow[],
    private readonly optionLook: BusSettingsLayout['optionLook'],
    private readonly choice: () => BusSettings | null,
    private readonly choose: (change: Partial<BusSettings>) => void,
  ) {
    for (const row of rows) {
      this.tappable.add(row.kind);
      const label = this.createLabel(row.label);
      this.labels.set(row.kind, label);
      container.add(label);
      for (const slot of row.options) {
        const option = this.createOption(row.kind, slot);
        if (option) {
          this.options.push(option);
        }
      }
    }
    this.repaint();
  }

  /** Průhlednost řady a jestli na ni jde ťuknout (průvodce ztlumí ostatní řady). */
  setRowStyle(kind: SettingsRowKind, opacity: number, tappable: boolean): void {
    this.labels.get(kind)?.setAlpha(opacity);
    for (const option of this.options.filter((candidate) => candidate.kind === kind)) {
      option.button.setAlpha(opacity);
    }
    if (tappable) {
      this.tappable.add(kind);
    } else {
      this.tappable.delete(kind);
    }
  }

  private createLabel(label: SettingsRowLabel): Phaser.GameObjects.Text {
    const alignRight = label.align === 'right';
    return this.scene.add
      .text(alignRight ? label.x + label.width / 2 : label.x, label.y, label.text, {
        fontFamily: FONT_FAMILY,
        fontSize: `${label.fontSize}px`,
        color: SETTINGS_LABEL_COLOR,
      })
      .setOrigin(alignRight ? 1 : 0.5, 0.5);
  }

  /** Volba řady; hodnota, která do řady nepatří, se nenakreslí. */
  private createOption(kind: SettingsRowKind, slot: SettingsOptionSlot): OptionView | null {
    const change = settingsChange(kind, slot.value);
    if (change === null) {
      return null;
    }
    const background = this.scene.add.graphics();
    const button = this.scene.add.container(slot.x, slot.y, [background]);
    const paint = this.addContent(button, slot);
    button.setSize(slot.width, slot.height).setInteractive();
    button.on('pointerdown', () => {
      // Ztlumená řada průvodce nereaguje; ťuknutí bere jako ťuknutí jinam.
      if (!this.tappable.has(kind)) {
        return;
      }
      this.choose(change);
      this.repaint();
      this.scene.tweens.add({
        targets: button,
        scale: { from: 1, to: OPTION_BOUNCE_SCALE },
        duration: OPTION_BOUNCE_MS,
        yoyo: true,
      });
    });
    this.container.add(button);
    return { kind, change, slot, button, background, paint };
  }

  /** Symboly (číslo, „123“), nebo tužka uprostřed volby; vrátí přebarvení podle výběru. */
  private addContent(
    button: Phaser.GameObjects.Container,
    slot: SettingsOptionSlot,
  ): (selected: boolean) => void {
    if (slot.symbols.length === 0) {
      // Tužka ve dvou barvách jako v Počítání: ukáže se ta podle výběru.
      const unselected = drawPencilIcon(
        this.scene,
        SETTINGS_OPTION_STYLE.unselected.content,
        slot.pencilSize,
      );
      const selected = drawPencilIcon(
        this.scene,
        SETTINGS_OPTION_STYLE.selected.content,
        slot.pencilSize,
      );
      button.add([unselected, selected]);
      return (isSelected) => {
        selected.setVisible(isSelected);
        unselected.setVisible(!isSelected);
      };
    }
    const label = this.scene.add
      .text(0, 0, [...slot.symbols], {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(slot.fontSize)}px`,
        fontStyle: 'bold',
        align: 'center',
      })
      .setOrigin(0.5);
    button.add(label);
    return (isSelected) =>
      label.setColor(
        isSelected
          ? SETTINGS_OPTION_STYLE.selected.content
          : SETTINGS_OPTION_STYLE.unselected.content,
      );
  }

  /** Vybrané volby plně modře s bílým obsahem, ostatní světle modře. */
  repaint(): void {
    const choice = this.choice();
    const { cornerRadius, borderWidth } = this.optionLook;
    for (const option of this.options) {
      const selected =
        choice !== null &&
        (option.change.maxNumber === undefined || option.change.maxNumber === choice.maxNumber) &&
        (option.change.answerInput === undefined ||
          option.change.answerInput === choice.answerInput);
      const look = selected ? SETTINGS_OPTION_STYLE.selected : SETTINGS_OPTION_STYLE.unselected;
      const { width, height } = option.slot;
      // Okraj se kreslí dovnitř, aby se velikost volby nezměnila.
      const inset = borderWidth / 2;
      option.background
        .clear()
        .fillStyle(colorNumber(look.fill), 1)
        .fillRoundedRect(-width / 2, -height / 2, width, height, cornerRadius)
        .lineStyle(borderWidth, colorNumber(look.border), 1)
        .strokeRoundedRect(
          -width / 2 + inset,
          -height / 2 + inset,
          width - borderWidth,
          height - borderWidth,
          cornerRadius - inset,
        );
      option.paint(selected);
    }
  }
}
