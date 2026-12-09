/**
 * Barvy v panelu nástrojů (#88 AC4, #96 AC3) se zástupným vzhledem A3:
 * světle modrý čtverec s kolečkem barvy, označená barva má silný modrý
 * okraj. Od #219 je v kroku barev 14 barev (12 a za nimi zlatá
 * a stříbrná) a 15. a 16. místo těla 4 × 4 zůstává prázdné.
 * Barva, kterou hra nezná, by se ukázala jako prázdné místo. Od #116 ukazuje sadu barev nástroje
 * (čísla barev v pořadí míst) a označené je nejvýš jedno místo.
 * Zlatá a stříbrná (#219 AC6) mají přes kolečko lesklý odlesk; kreslí se
 * jen při označení výběru, ne každý snímek.
 * Dotyky sem nechodí: kam dotyk patří, rozhoduje scéna přes
 * `touchTargetAt`, co je vybrané, logika palety (`palette.ts`).
 */

import Phaser from 'phaser';

import { colorNumber } from '../../../shared/logic/theme';
import type { LayoutRect } from '../logic/coloringLayout';
import { COLOR_BUTTON_STYLE, METAL_SHEEN_STYLE } from '../logic/theme';
import { colorButtonFill } from '../logic/toolIcons';
import type { ColorButtonFill } from '../logic/toolIcons';
import { drawEmptySlot } from './emptySlot';

interface ColorButton {
  readonly graphics: Phaser.GameObjects.Graphics;
  readonly rect: LayoutRect;
}

export class PaletteView {
  private buttons: ColorButton[] = [];
  /** CSS px na herní jednotku; okraje tlačítek se zadávají v CSS px. */
  private cssScale = 1;

  constructor(private readonly scene: Phaser.Scene) {}

  /**
   * Postaví tlačítka barev do panelu `parent` na místa `rects`; na místě k
   * je barva `colors[k]` (sada nástroje, #116).
   */
  place(
    rects: readonly LayoutRect[],
    colors: readonly number[],
    marked: readonly boolean[],
    cssScale: number,
    parent: Phaser.GameObjects.Container,
  ): void {
    this.destroy();
    this.cssScale = cssScale;
    this.buttons = rects.map((rect) => {
      const graphics = this.scene.add.graphics({ x: rect.left, y: rect.top });
      parent.add(graphics);
      return { graphics, rect };
    });
    this.mark(colors, marked);
  }

  /** Překreslí tlačítka s barvami `colors` a označením míst podle `marked`. */
  mark(colors: readonly number[], marked: readonly boolean[]): void {
    this.buttons.forEach((button, place) => {
      button.graphics.clear();
      const color = colors[place] ?? -1;
      const fill = colorButtonFill(color);
      drawButton(button.graphics, button.rect, fill, marked[place] === true, this.cssScale);
    });
  }

  destroy(): void {
    for (const button of this.buttons) {
      button.graphics.destroy();
    }
    this.buttons = [];
  }
}

/** Jedno tlačítko barvy v jeho vlastních souřadnicích (levý horní roh 0, 0). */
function drawButton(
  button: Phaser.GameObjects.Graphics,
  rect: LayoutRect,
  fill: ColorButtonFill | undefined,
  isMarked: boolean,
  cssScale: number,
): void {
  if (fill === undefined) {
    // Místo pro barvu z navazujícího úkolu: zatím jen slabý obrys.
    drawEmptySlot(button, rect, cssScale);
    return;
  }
  const style = COLOR_BUTTON_STYLE;
  const borderWidth = (isMarked ? style.selectedBorderWidthCss : style.borderWidthCss) / cssScale;
  const borderColor = isMarked ? style.selectedBorderColor : style.borderColor;
  const radius = Math.min(rect.width, rect.height) * style.cornerRadiusShare;
  const inset = borderWidth / 2;

  button.fillStyle(colorNumber(style.background), 1);
  button.fillRoundedRect(0, 0, rect.width, rect.height, radius);
  button.lineStyle(borderWidth, colorNumber(borderColor), 1);
  button.strokeRoundedRect(
    inset,
    inset,
    rect.width - borderWidth,
    rect.height - borderWidth,
    Math.max(0, radius - inset),
  );
  const centerX = rect.width / 2;
  const centerY = rect.height / 2;
  const swatchRadius = (Math.min(rect.width, rect.height) * style.swatchShare) / 2;
  button.fillStyle(colorNumber(fill.hex), 1);
  button.fillCircle(centerX, centerY, swatchRadius);
  if (fill.kind === 'metal') {
    drawMetalSheen(button, centerX, centerY, swatchRadius);
  }
}

/** Směr odlesku: vlevo nahoru (osa y míří dolů). */
const SHEEN_ANGLE = (-3 * Math.PI) / 4;

/** Kolik bodů má oblouk srpku stínu. */
const ARC_POINTS = 12;

/**
 * Lesklý odlesk kovu (#219 AC6) přes kolečko se středem `centerX`,
 * `centerY` a poloměrem `radius`: tmavší srpek vpravo dole, světlá skvrna
 * vlevo nahoře a světlý obrys po okraji. Všechno leží uvnitř kolečka.
 */
function drawMetalSheen(
  button: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  radius: number,
): void {
  const style = METAL_SHEEN_STYLE;
  const shade = circleSegment(
    centerX,
    centerY,
    radius,
    SHEEN_ANGLE + Math.PI,
    style.shadeFromShare,
  );
  button.fillStyle(colorNumber(style.shadeColor), style.shadeAlpha);
  button.fillPoints(shade, true);
  const glowShift = (radius * style.glowOffsetShare) / Math.SQRT2;
  button.fillStyle(colorNumber(style.highlightColor), style.glowAlpha);
  button.fillCircle(centerX - glowShift, centerY - glowShift, radius * style.glowRadiusShare);
  const rimWidth = radius * style.rimWidthShare;
  button.lineStyle(rimWidth, colorNumber(style.highlightColor), style.rimAlpha);
  button.strokeCircle(centerX, centerY, radius - rimWidth / 2);
}

/**
 * Úseč kolečka za tětivou kolmou na směr `angle` ve vzdálenosti
 * `fromShare` poloměru od středu (1 je okraj): oblouk a tětiva ho uzavře.
 */
function circleSegment(
  centerX: number,
  centerY: number,
  radius: number,
  angle: number,
  fromShare: number,
): Phaser.Math.Vector2[] {
  const half = Math.acos(Math.min(1, fromShare));
  return Array.from({ length: ARC_POINTS + 1 }, (_, index) => {
    const theta = angle - half + (2 * half * index) / ARC_POINTS;
    return new Phaser.Math.Vector2(
      centerX + radius * Math.cos(theta),
      centerY + radius * Math.sin(theta),
    );
  });
}
