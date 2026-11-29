import type Phaser from 'phaser';

import { FONT_FAMILY } from '../../../shared/logic/theme';
import { problemText } from '../logic/busStops';
import type { BusStop } from '../logic/busStops';
import type { Point, Rect } from '../logic/busLayout';
import { PROBLEM_STYLE } from '../logic/theme';

/**
 * Příklad pod autobusem (#202 AC2): „5 − 2 = ?“, „3 + 2 = ?“ nebo
 * „5 − 2 + 1 = ?“. Otazník je šedý, po správné odpovědi je na jeho místě
 * zelené číslo. Příklad je velký a na středu svého řádku.
 */
export class BusProblemView {
  private readonly terms: Phaser.GameObjects.Text;
  private readonly answer: Phaser.GameObjects.Text;
  private readonly centerX: number;

  constructor(
    private readonly scene: Phaser.Scene,
    rect: Rect,
    fontSize: number,
    stop: BusStop,
  ) {
    const style = {
      fontFamily: FONT_FAMILY,
      fontSize: `${Math.round(fontSize)}px`,
      fontStyle: PROBLEM_STYLE.fontWeight,
      color: PROBLEM_STYLE.color,
    };
    const centerY = rect.top + rect.height / 2;
    this.centerX = rect.left + rect.width / 2;
    // Bez „?“: číslo odpovědi je zvlášť, aby mohlo zezelenat.
    this.terms = scene.add
      .text(0, centerY, problemText(stop).slice(0, -1), style)
      .setOrigin(0, 0.5);
    this.answer = scene.add
      .text(0, centerY, '?', { ...style, color: PROBLEM_STYLE.questionMarkColor })
      .setOrigin(0, 0.5);
    this.center();
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.terms, this.answer]);
    this.terms.destroy();
    this.answer.destroy();
  }

  setVisible(visible: boolean): void {
    this.terms.setVisible(visible);
    this.answer.setVisible(visible);
  }

  /** Příklad se objeví s malým poskočením. */
  popIn(): void {
    for (const text of [this.terms, this.answer]) {
      text.setAlpha(0);
      this.scene.tweens.add({ targets: text, alpha: 1, duration: 250 });
    }
  }

  /** Správná odpověď: zelené číslo místo otazníku. */
  showAnswer(value: number): void {
    this.answer.setText(String(value)).setColor(PROBLEM_STYLE.answerColor);
    this.center();
  }

  /** Kde je odpověď (odtud letí hvězdička). */
  answerCenter(): Point {
    return { x: this.answer.x + this.answer.width / 2, y: this.answer.y };
  }

  private center(): void {
    const width = this.terms.width + this.answer.width;
    this.terms.x = this.centerX - width / 2;
    this.answer.x = this.terms.x + this.terms.width;
  }
}
