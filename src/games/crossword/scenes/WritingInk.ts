import Phaser from 'phaser';

import type { Stroke, StrokePoint } from '../../../shared/logic/strokes';
import { TEXT, colorNumber } from '../../../shared/logic/theme';
import { REJECTED_FADE_MS } from '../../../shared/logic/writingBox';

/** Tmavá čára jako psaní v Počítání (#41). */
const INK_COLOR = colorNumber(TEXT);
/** Tloušťka čáry jako díl strany políčka, v mezích CSS px. */
const INK_TO_CELL = 0.17;
const MIN_INK_CSS = 8;
const MAX_INK_CSS = 16;
/** Čára nad křížovkou i velkým obrázkem, pod oslavou a mapou. */
const INK_DEPTH = 5;
/** Přijaté písmeno: čára rychle zmizí, písmeno skočí do políčka. */
const ACCEPTED_FADE_MS = 140;
/** Nepřijatý zápis se zatřese o tolik CSS px na každou stranu. */
const SHAKE_CSS = 10;
const SHAKE_STEP_MS = 50;

/**
 * Čára psaní prstem v Křížovce (#222 AC2, AC4, AC5). Body jsou v CSS px
 * jako v sezení, kreslí se v herních jednotkách. Během tahu se domaluje
 * jen nový úsek (celý zápis se nepřekresluje), aby psaní běželo plynule.
 * Přijatá čára rychle zmizí, nepřijatá se zatřese a vybledne.
 */
export class WritingInk {
  private readonly ink: Phaser.GameObjects.Graphics;
  private readonly fading: Phaser.GameObjects.Graphics;
  /** Kolik tahů a bodů posledního tahu už je nakreslených. */
  private drawnStrokes = 0;
  private drawnPoints = 0;

  private unit: number;
  /** Tloušťka čáry v herních jednotkách. */
  private width: number;

  /** `unit`: herní jednotky na CSS px, `cellSide`: strana políčka v herních jednotkách. */
  constructor(
    private readonly scene: Phaser.Scene,
    unit: number,
    cellSide: number,
  ) {
    this.unit = unit;
    this.width = inkWidthFor(unit, cellSide);
    this.ink = scene.add.graphics().setDepth(INK_DEPTH);
    this.fading = scene.add.graphics().setDepth(INK_DEPTH).setAlpha(0);
  }

  /** Nové rozložení: herní jednotky na CSS px a strana políčka (herní jednotky). */
  relayout(unit: number, cellSide: number, strokes: readonly Stroke[]): void {
    this.unit = unit;
    this.width = inkWidthFor(unit, cellSide);
    this.redraw(strokes);
  }

  /** Domaluje, co v zápisu přibylo od posledního volání. */
  update(strokes: readonly Stroke[]): void {
    if (strokes.length < this.drawnStrokes) {
      this.redraw(strokes);
      return;
    }
    for (let index = Math.max(0, this.drawnStrokes - 1); index < strokes.length; index += 1) {
      const stroke = strokes[index] ?? [];
      const from = index === this.drawnStrokes - 1 ? this.drawnPoints : 0;
      this.drawPart(this.ink, stroke, from);
      this.drawnStrokes = index + 1;
      this.drawnPoints = stroke.length;
    }
  }

  /** Zápis se přijal: čára rychle zmizí. */
  accept(strokes: readonly Stroke[]): void {
    this.startFading(strokes);
    this.scene.tweens.add({
      targets: this.fading,
      alpha: 0,
      duration: ACCEPTED_FADE_MS,
      ease: 'Quad.easeIn',
      onComplete: () => this.fading.clear(),
    });
  }

  /** Zápis se nepřijal: čára se zatřese a vybledne. */
  reject(strokes: readonly Stroke[]): void {
    this.startFading(strokes);
    const shake = SHAKE_CSS * this.unit;
    this.scene.tweens.add({
      targets: this.fading,
      x: { from: -shake, to: shake },
      duration: SHAKE_STEP_MS,
      yoyo: true,
      repeat: Math.floor(REJECTED_FADE_MS / (2 * SHAKE_STEP_MS)) - 1,
      ease: 'Sine.easeInOut',
      onComplete: () => this.fading.setX(0),
    });
    this.scene.tweens.add({
      targets: this.fading,
      alpha: 0,
      duration: REJECTED_FADE_MS,
      ease: 'Quad.easeIn',
      onComplete: () => this.fading.clear(),
    });
  }

  /** Smaže rozepsanou čáru (zápis se zahodil). */
  clear(): void {
    this.redraw([]);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.fading);
    this.ink.destroy();
    this.fading.destroy();
  }

  /** Čára přejde do vrstvy, která zmizí; rozepsaná čára je prázdná. */
  private startFading(strokes: readonly Stroke[]): void {
    this.scene.tweens.killTweensOf(this.fading);
    this.fading.clear().setAlpha(1).setX(0);
    for (const stroke of strokes) {
      this.drawPart(this.fading, stroke, 0);
    }
    this.redraw([]);
  }

  private redraw(strokes: readonly Stroke[]): void {
    this.ink.clear();
    this.drawnStrokes = 0;
    this.drawnPoints = 0;
    this.update(strokes);
  }

  /**
   * Nakreslí tah od bodu `from` (navazuje na bod před ním). Kulatá tečka
   * na každém bodě dá hladkou čáru bez zubatých spojů.
   */
  private drawPart(graphics: Phaser.GameObjects.Graphics, stroke: Stroke, from: number): void {
    const points = stroke.slice(Math.max(0, from - 1)).map((point) => this.toWorld(point));
    const [first, ...rest] = points;
    if (first === undefined) {
      return;
    }
    const radius = this.width / 2;
    graphics.lineStyle(this.width, INK_COLOR, 1).fillStyle(INK_COLOR, 1);
    if (from === 0) {
      graphics.fillCircle(first.x, first.y, radius);
    }
    if (rest.length === 0) {
      return;
    }
    graphics.beginPath().moveTo(first.x, first.y);
    for (const point of rest) {
      graphics.lineTo(point.x, point.y);
    }
    graphics.strokePath();
    for (const point of rest) {
      graphics.fillCircle(point.x, point.y, radius);
    }
  }

  private toWorld(point: StrokePoint): StrokePoint {
    return { x: point.x * this.unit, y: point.y * this.unit };
  }
}

/** Tloušťka čáry v herních jednotkách podle strany políčka (herní jednotky). */
export function inkWidthFor(unit: number, cellSide: number): number {
  const cellCss = cellSide / unit;
  return Phaser.Math.Clamp(cellCss * INK_TO_CELL, MIN_INK_CSS, MAX_INK_CSS) * unit;
}
