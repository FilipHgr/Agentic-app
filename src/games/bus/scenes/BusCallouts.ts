import type Phaser from 'phaser';

import { FONT_FAMILY } from '../../../shared/logic/theme';
import type { BusScreenLayout, Point, Rect, TextArea } from '../logic/busLayout';
import type { ShownCounts } from '../logic/busSession';
import { CALLOUT_STYLE, changeLabel } from '../logic/theme';

/** Kdo prošel dveřmi: vystoupil („−N“), nebo nastoupil („+N“). */
export type PassengerChange = 'left' | 'boarded';

/** Jak dlouho číslo zastávky naskočí (zvětší se z malého). */
const POP_MS = 320;
/** Jak dlouho čísla zastávky blednou, když autobus odjíždí. */
const FADE_OUT_MS = 300;
/** Jak dlouho naskočí zelené číslo odpovědi. */
const ANSWER_POP_MS = 260;

/**
 * Čísla nad autobusem (#205, #209): s prvním vystupujícím naskočí nad
 * dveřmi „−N“ v teplé barvě za celou zastávku, s prvním nastupujícím
 * zelené „+N“. U smíšené zastávky stojí obě vedle sebe („−2  +3“), jinak
 * je jediné číslo na středu nad dveřmi. Čísla zůstanou vidět, dokud autobus
 * neodjede, i při odpovídání, a pak krátce vyblednou. Po správné odpovědi
 * je v řádku nad nimi (v nízkém okně daleko vlevo) velké zelené číslo,
 * odkud letí hvězdička. Všechno je v plochách z rozložení
 * (`layout.change`, `layout.answer`), které končí nad okny s cestujícími,
 * takže nikoho z počítaných nezakryjí. Čísla naskočí ze zmenšení bez
 * překmitu, aby i s obrysem zůstala ve své ploše.
 */
export class BusCallouts {
  private readonly counts = new Map<PassengerChange, Phaser.GameObjects.Text>();
  private answer: Phaser.GameObjects.Text | null = null;
  private visible = true;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: BusScreenLayout,
  ) {}

  destroy(): void {
    this.hideCounts();
    this.hideAnswer();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const count of this.counts.values()) {
      count.setVisible(visible);
    }
    this.answer?.setVisible(visible);
  }

  /**
   * Ukáže čísla zastávky podle sezení. `mixed`: zastávka, kde lidé
   * vystupují i nastupují, takže čísla mají místo vedle sebe hned od
   * prvního. Nové číslo s `animate` naskočí, už ukázané zůstane, jak je.
   */
  showCounts(shown: ShownCounts, mixed: boolean, animate: boolean): void {
    this.showCount('left', shown.left, mixed, animate);
    this.showCount('boarded', shown.boarded, mixed, animate);
  }

  /** Autobus odjíždí: čísla zastávky krátce vyblednou a zmizí. */
  fadeOutCounts(): void {
    for (const count of this.counts.values()) {
      this.scene.tweens.killTweensOf(count);
      this.scene.tweens.add({
        targets: count,
        alpha: 0,
        duration: FADE_OUT_MS,
        onComplete: () => count.destroy(),
      });
    }
    this.counts.clear();
  }

  /** Čísla zastávky hned zmizí (překreslení scény). */
  hideCounts(): void {
    for (const count of this.counts.values()) {
      this.scene.tweens.killTweensOf(count);
      count.destroy();
    }
    this.counts.clear();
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
      this.pop(this.answer, 0.3, ANSWER_POP_MS);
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
    return centerOf(this.layout.answer.box);
  }

  private showCount(
    kind: PassengerChange,
    count: number | null,
    mixed: boolean,
    animate: boolean,
  ): void {
    if (count === null || this.counts.has(kind)) {
      return;
    }
    const slots = this.layout.change;
    const box = mixed ? slots.pair[kind === 'left' ? 0 : 1] : slots.single;
    const color = kind === 'left' ? CALLOUT_STYLE.leftColor : CALLOUT_STYLE.boardedColor;
    const label = this.text(
      changeLabel(kind, count),
      color,
      { box, fontSize: slots.fontSize },
      centerOf(box),
    );
    this.counts.set(kind, label);
    if (animate) {
      this.pop(label, 0.4, POP_MS);
    }
  }

  private pop(target: Phaser.GameObjects.Text, fromScale: number, duration: number): void {
    target.setScale(fromScale);
    this.scene.tweens.add({ targets: target, scale: 1, duration, ease: 'Quad.easeOut' });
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
}

function centerOf(box: Rect): Point {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
