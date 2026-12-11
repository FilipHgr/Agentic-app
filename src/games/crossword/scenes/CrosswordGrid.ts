import Phaser from 'phaser';

import { BLUE, FONT_FAMILY, TEXT, WHITE, colorNumber } from '../../../shared/logic/theme';
import type { CrosswordScreenLayout, Rect } from '../logic/crosswordLayout';
import type { CrosswordLetter, CrosswordPuzzle } from '../logic/crosswordPuzzle';
import { pictureTexture } from './crosswordTextures';

const CELL_FILL = colorNumber(WHITE);
const CELL_BORDER = colorNumber('#D1D1D6');
/** Políčka tajenky jsou od začátku žlutá (AC1). */
const SECRET_FILL = colorNumber('#FFF4CC');
const SECRET_BORDER = colorNumber('#FFC400');
/** Aktuální řádek a políčko (AC2). */
const ROW_BAND = colorNumber('#E5F0FF');
const CURRENT_BORDER = colorNumber(BLUE);
/** Rozzářený sloupec tajenky (AC5). */
const SECRET_GLOW = colorNumber('#FFD60A');
/** Řádky, na které ještě nedošlo, mají obrázek ztlumený. */
const LATER_PICTURE_ALPHA = 0.45;

const CORNER_SHARE = 0.16;
const LETTER_SIZE_SHARE = 0.62;
const BORDER_CSS = 1.5;
const CURRENT_BORDER_CSS = 4;
const BAND_PAD_CSS = 4;
const GLOW_SPREAD_CSS = 8;

/** Co mřížka ukazuje: vyplněná písmena, aktuální řádek a políčko. */
export interface GridState {
  readonly filled: ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>;
  /** Aktuální řádek a políčko; `null`, když nic není zvýrazněné (tajenka). */
  readonly current: { readonly row: number; readonly cell: number } | null;
  readonly secretLit: boolean;
}

/**
 * Křížovka na obrazovce (#220 AC1, AC2, AC5): malé obrázky u řádků,
 * políčka (tajenka žlutá), zvýrazněný řádek a políčko a písmena. Políčka
 * nejsou ťukací. Mřížka se kreslí celá znovu podle stavu (`paint`),
 * animace jen doplňují (poskočení písmene, rozzáření tajenky).
 */
export class CrosswordGrid {
  private readonly band: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly cellsGraphics: Phaser.GameObjects.Graphics;
  private readonly pictures: Phaser.GameObjects.Image[];
  private readonly letters: Phaser.GameObjects.Text[][];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: CrosswordScreenLayout,
    private readonly puzzle: CrosswordPuzzle,
  ) {
    this.band = scene.add.graphics();
    this.glow = scene.add.graphics().setAlpha(0);
    this.cellsGraphics = scene.add.graphics();
    this.pictures = layout.rowPictures.map((rect, row) => {
      const picture = puzzle.rows[row]?.picture ?? 'cake';
      return scene.add
        .image(rect.left + rect.width / 2, rect.top + rect.height / 2, pictureTexture(picture))
        .setDisplaySize(rect.width, rect.height);
    });
    this.letters = layout.cells.map((row) =>
      row.map((rect) =>
        scene.add
          .text(rect.left + rect.width / 2, rect.top + rect.height / 2, '', {
            fontFamily: FONT_FAMILY,
            fontSize: `${Math.round(rect.height * LETTER_SIZE_SHARE)}px`,
            fontStyle: 'bold',
            color: TEXT,
          })
          .setOrigin(0.5, 0.5),
      ),
    );
    this.drawGlow();
  }

  /** Nakreslí mřížku podle stavu hry. */
  paint(state: GridState): void {
    const unit = this.layout.unitsPerCssPx;
    this.band.clear();
    const current = state.current;
    if (current !== null) {
      this.drawBand(current.row, unit);
    }
    this.cellsGraphics.clear();
    this.layout.cells.forEach((row, rowIndex) => {
      row.forEach((rect, cellIndex) => {
        const isCurrent = current?.row === rowIndex && current.cell === cellIndex;
        this.drawCell(rect, this.isSecret(rowIndex, cellIndex), isCurrent, unit);
        const letter = state.filled[rowIndex]?.[cellIndex] ?? null;
        this.letters[rowIndex]?.[cellIndex]?.setText(letter ?? '');
      });
    });
    this.pictures.forEach((picture, rowIndex) => {
      const later = current !== null && rowIndex > current.row;
      picture.setAlpha(later ? LATER_PICTURE_ALPHA : 1);
    });
    this.glow.setAlpha(state.secretLit ? 1 : 0);
  }

  /** Nové písmeno v políčku poskočí. */
  popLetter(row: number, cell: number): void {
    const text = this.letters[row]?.[cell];
    if (text === undefined) {
      return;
    }
    this.scene.tweens.killTweensOf(text);
    text.setScale(0.3);
    this.scene.tweens.add({ targets: text, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  /** Celé slovo je hotové: písmena řádku jedno po druhém poskočí. */
  bounceRow(row: number): void {
    this.letters[row]?.forEach((text, index) => {
      this.scene.tweens.add({
        targets: text,
        scale: 1.25,
        duration: 140,
        delay: index * 80,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    });
  }

  /** Sloupec tajenky se rozzáří a pulzuje (AC5). */
  lightSecret(): void {
    this.scene.tweens.killTweensOf(this.glow);
    this.glow.setAlpha(0);
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.4, to: 1 },
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Hlas říká písmeno tajenky v řádku `row`: písmeno poskočí. */
  bounceSecretLetter(row: number): void {
    const cell = this.puzzle.rows[row]?.secretIndex ?? 0;
    const text = this.letters[row]?.[cell];
    if (text === undefined) {
      return;
    }
    this.scene.tweens.add({
      targets: text,
      scale: 1.45,
      duration: 180,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Rozzáření tajenky skončí (nová křížovka). */
  dimSecret(): void {
    this.scene.tweens.killTweensOf(this.glow);
    this.glow.setAlpha(0);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.glow, ...this.letters.flat()]);
    this.band.destroy();
    this.glow.destroy();
    this.cellsGraphics.destroy();
    for (const picture of this.pictures) {
      picture.destroy();
    }
    for (const text of this.letters.flat()) {
      text.destroy();
    }
  }

  private isSecret(row: number, cell: number): boolean {
    return this.puzzle.rows[row]?.secretIndex === cell;
  }

  /** Světle modrý pruh za aktuálním řádkem (od malého obrázku po poslední políčko). */
  private drawBand(row: number, unit: number): void {
    const picture = this.layout.rowPictures[row];
    const cells = this.layout.cells[row] ?? [];
    const last = cells[cells.length - 1];
    if (picture === undefined || last === undefined) {
      return;
    }
    const pad = BAND_PAD_CSS * unit;
    const left = picture.left - pad;
    const right = last.left + last.width + pad;
    const height = picture.height + 2 * pad;
    this.band
      .fillStyle(ROW_BAND, 1)
      .fillRoundedRect(left, picture.top - pad, right - left, height, CORNER_SHARE * height);
  }

  private drawCell(rect: Rect, secret: boolean, current: boolean, unit: number): void {
    const radius = CORNER_SHARE * rect.width;
    const border = (current ? CURRENT_BORDER_CSS : BORDER_CSS) * unit;
    const color = current ? CURRENT_BORDER : secret ? SECRET_BORDER : CELL_BORDER;
    this.cellsGraphics
      .fillStyle(secret ? SECRET_FILL : CELL_FILL, 1)
      .fillRoundedRect(rect.left, rect.top, rect.width, rect.height, radius)
      .lineStyle(border, color, 1)
      .strokeRoundedRect(
        rect.left + border / 2,
        rect.top + border / 2,
        rect.width - border,
        rect.height - border,
        radius,
      );
  }

  /** Zlatá záře kolem políček tajenky (viditelná po 4. slově). */
  private drawGlow(): void {
    const grow = GLOW_SPREAD_CSS * this.layout.unitsPerCssPx;
    this.puzzle.rows.forEach((row, rowIndex) => {
      const rect = this.layout.cells[rowIndex]?.[row.secretIndex];
      if (rect === undefined) {
        return;
      }
      this.glow
        .fillStyle(SECRET_GLOW, 0.55)
        .fillRoundedRect(
          rect.left - grow,
          rect.top - grow,
          rect.width + 2 * grow,
          rect.height + 2 * grow,
          CORNER_SHARE * rect.width + grow,
        );
    });
  }
}
