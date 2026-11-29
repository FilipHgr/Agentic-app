import type Phaser from 'phaser';

import { FONT_FAMILY } from '../../../shared/logic/theme';
import { CHANGE_RISE_LINES } from '../logic/busLayout';
import type { BusScreenLayout, Point, TextArea } from '../logic/busLayout';
import { CHANGE_SYMBOL_MS } from '../logic/busTimeline';
import { CALLOUT_STYLE } from '../logic/theme';

/** Kdo prošel dveřmi: vystoupil („−1“), nebo nastoupil („+1“). */
export type PassengerChange = 'left' | 'boarded';

/** Jak dlouho symbol vyskakuje (zvětší se z malého). */
const POP_MS = 160;
/** Odkdy (díl doby symbolu) začne symbol blednout. */
const FADE_FROM_SHARE = 0.45;
/** Jak dlouho naskočí zelené číslo odpovědi. */
const ANSWER_POP_MS = 260;

/**
 * Symboly nad autobusem (#205): při každém vystupujícím vyskočí nad dveřmi
 * „−1“ v teplé barvě, při každém nastupujícím zelené „+1“; symbol
 * vystoupá o kus řádku a do `CHANGE_SYMBOL_MS` zmizí. Když vyskočí další
 * dřív, předchozí hned zmizí, takže je vidět vždy jen jeden. Symbol
 * i číslo naskočí ze zmenšení bez překmitu, aby i s obrysem zůstaly ve
 * své ploše a nesáhly na okna. Po správné odpovědi
 * je nad autobusem velké zelené číslo, odkud letí hvězdička. Všechno je
 * v plochách z rozložení (`layout.change`, `layout.answer`), které končí
 * nad okny s cestujícími, takže nikoho z počítaných nezakryjí.
 */
export class BusCallouts {
  private readonly symbols: Phaser.GameObjects.Text[] = [];
  private answer: Phaser.GameObjects.Text | null = null;
  private visible = true;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: BusScreenLayout,
  ) {}

  destroy(): void {
    this.removeSymbols();
    this.hideAnswer();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const symbol of this.symbols) {
      symbol.setVisible(visible);
    }
    this.answer?.setVisible(visible);
  }

  /** „−1“ nebo „+1“ vyskočí nad dveřmi, vystoupá a zmizí. */
  showChange(change: PassengerChange): void {
    const area = this.layout.change;
    const lineHeight = area.box.height / (1 + CHANGE_RISE_LINES);
    const centerX = area.box.left + area.box.width / 2;
    const startY = area.box.top + area.box.height - lineHeight / 2;
    const endY = area.box.top + lineHeight / 2;
    this.removeSymbols();
    const symbol = this.text(
      change === 'left' ? CALLOUT_STYLE.leftSymbol : CALLOUT_STYLE.boardedSymbol,
      change === 'left' ? CALLOUT_STYLE.leftColor : CALLOUT_STYLE.boardedColor,
      area,
      { x: centerX, y: startY },
    ).setScale(0.4);
    this.symbols.push(symbol);
    this.scene.tweens.add({ targets: symbol, scale: 1, duration: POP_MS, ease: 'Quad.easeOut' });
    this.scene.tweens.add({
      targets: symbol,
      y: endY,
      duration: CHANGE_SYMBOL_MS,
      ease: 'Sine.easeOut',
    });
    this.scene.tweens.add({
      targets: symbol,
      alpha: 0,
      delay: CHANGE_SYMBOL_MS * FADE_FROM_SHARE,
      duration: CHANGE_SYMBOL_MS * (1 - FADE_FROM_SHARE),
      onComplete: () => this.forget(symbol),
    });
  }

  /**
   * Správná odpověď: velké zelené číslo nad autobusem. S `animate`
   * naskočí, jinak je tam hned (po otočení zařízení).
   */
  showAnswer(value: number, animate: boolean): void {
    this.hideAnswer();
    const area = this.layout.answer;
    this.answer = this.text(String(value), CALLOUT_STYLE.answerColor, area, this.answerPoint());
    if (animate) {
      this.answer.setScale(0.3);
      this.scene.tweens.add({
        targets: this.answer,
        scale: 1,
        duration: ANSWER_POP_MS,
        ease: 'Quad.easeOut',
      });
    }
  }

  hideAnswer(): void {
    if (this.answer) {
      this.scene.tweens.killTweensOf(this.answer);
      this.answer.destroy();
      this.answer = null;
    }
  }

  /** Střed zeleného čísla (odtud letí hvězdička). */
  answerPoint(): Point {
    const box = this.layout.answer.box;
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  private text(label: string, color: string, area: TextArea, at: Point): Phaser.GameObjects.Text {
    const fontSize = Math.round(area.fontSize);
    return this.scene.add
      .text(at.x, at.y, label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${fontSize}px`,
        fontStyle: CALLOUT_STYLE.fontWeight,
        color,
        stroke: CALLOUT_STYLE.outline,
        strokeThickness: Math.max(2, Math.round(fontSize * CALLOUT_STYLE.outlineShare)),
      })
      .setOrigin(0.5)
      .setVisible(this.visible);
  }

  /** Předchozí symbol hned zmizí, aby nad dveřmi byl vidět vždy jen jeden. */
  private removeSymbols(): void {
    for (const symbol of this.symbols) {
      this.scene.tweens.killTweensOf(symbol);
      symbol.destroy();
    }
    this.symbols.length = 0;
  }

  private forget(symbol: Phaser.GameObjects.Text): void {
    const index = this.symbols.indexOf(symbol);
    if (index >= 0) {
      this.symbols.splice(index, 1);
    }
    symbol.destroy();
  }
}
