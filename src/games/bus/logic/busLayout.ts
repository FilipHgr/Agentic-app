/**
 * Rozložení obrazovky Autobusu (#202 AC7) podle herní plochy. Nahoře řada
 * hvězdiček mezi domečkem a rohem kolečka, pod ní scéna s autobusem
 * a zastávkou, pod scénou velký příklad a číselník 0 až 10:
 *
 * - iPad (a zmenšené zobrazení): scéna přes celou šířku, pod ní příklad
 *   a dole číselník v jedné řadě,
 * - telefon na šířku: vlevo scéna a pod ní příklad, vpravo číselník
 *   4 × 3 pod rohem kolečka,
 * - telefon na výšku: hvězdičky ve 2 řadách po 5, nízká scéna s autobusem
 *   přes celou šířku, příklad a dole u palce číselník (3 sloupce, na
 *   nízkých telefonech 4).
 *
 * Míry se počítají z CSS px okna, aby tlačítka měla aspoň 64 px na každém
 * zařízení a mezi ťukacími plochami bylo aspoň 8 px. Zmenšené zobrazení
 * (okno mimo telefon i iPad) má rozložení iPadu v ploše 1024 × 768
 * zmenšené celé, jako ostatní hry. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { BUS_SEATS, solvedText } from './busStops';
import type { BusStop } from './busStops';
import { layoutStage } from './busStage';
import type { Point, Rect, StageLayout } from './busStage';

export type { Point, Rect } from './busStage';

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const BUS_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
export const MIN_TOUCH_CSS = 64;

/** Jak je číselník rozložený: jedna řada (iPad), nebo mřížka 4 nebo 3 sloupců (telefon). */
export type KeypadShape = 'row' | 'grid';

export interface KeyLayout {
  readonly value: number;
  readonly rect: Rect;
}

export interface BusScreenLayout {
  readonly keypadShape: KeypadShape;
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Scéna s ulicí, zastávkou a autobusem. */
  readonly stage: StageLayout;
  /** Řádek s příkladem; text je na středu. */
  readonly problem: Rect;
  /**
   * Největší písmo příkladu podle výšky řádku; skutečné písmo podle délky
   * příkladu dá `problemFontFor`.
   */
  readonly problemFontSize: number;
  /** Tlačítka 0 až 10. */
  readonly keys: readonly KeyLayout[];
  readonly keyFontSize: number;
  readonly keyCornerRadius: number;
  /** Herní jednotky na 1 CSS px: tloušťka čar, konfety, zatřesení. */
  readonly unitsPerCssPx: number;
}

/** Mezera mezi rohovým tlačítkem a hrou v CSS px. */
const CORNER_GAP_CSS = 4;
const STARS_PER_ROW_LANDSCAPE = 10;
const STARS_PER_ROW_PORTRAIT = 5;
const STAR_SLOT_FILL = 0.78;
const MAX_STAR_CSS = 48;

/** Šířka znaku příkladu jako díl písma (odhad z #65); rezerva 8 px z obou stran zvlášť. */
const PROBLEM_CHARACTER_EM = 0.6;

/** Šířka příkladu i s odpovědí jako násobek písma. */
function problemWidthEm(stop: BusStop): number {
  return [...solvedText(stop)].length * PROBLEM_CHARACTER_EM;
}
const TEXT_PADDING_CSS = 8;
/** Výška řádku příkladu jako násobek písma. */
const PROBLEM_LINE = 1.2;
/** Číslo v tlačítku jako díl výšky tlačítka. */
const KEY_LABEL_SHARE = 0.56;
const KEY_CORNER_SHARE = 0.22;
const GRID_COLUMNS = 4;

/** Míry v CSS px podle zařízení. */
interface Sizes {
  readonly margin: number;
  readonly maxKey: number;
  readonly keyGap: number;
  /** Mezera mezi scénou, příkladem a číselníkem. */
  readonly gap: number;
  readonly maxFont: number;
  /** Nejvýš tolik výšky volného sloupce dostane příklad. */
  readonly problemShare: number;
}

const TABLET: Sizes = {
  margin: 24,
  maxKey: 96,
  keyGap: 12,
  gap: 16,
  maxFont: 96,
  problemShare: 0.24,
};
const PHONE_LANDSCAPE: Sizes = {
  margin: 8,
  maxKey: 72,
  keyGap: 8,
  gap: 8,
  maxFont: 56,
  problemShare: 0.28,
};
const PHONE_PORTRAIT: Sizes = {
  margin: 8,
  maxKey: 88,
  keyGap: 12,
  gap: 12,
  maxFont: 72,
  problemShare: 0.3,
};

/** Scéna na výšku nejvýš takhle vysoká proti šířce; zbytek místa se rozdělí kolem. */
const PORTRAIT_STAGE_MAX_ASPECT = 0.5;
/** Číselník na výšku má 3 sloupce, jen když zbude scéna aspoň takhle vysoká proti šířce. */
const PORTRAIT_STAGE_MIN_ASPECT = 0.45;
const PORTRAIT_ROOMY_COLUMNS = 3;

/** Strana čtverce v horních rozích (domeček, kolečko) i s mezerou, v CSS px. */
function cornerSizeCss(phone: boolean): number {
  const { sizes, inset } = gearSizingFor(phone);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řada hvězdiček mezi rohy; na výšku 2 řady po 5. */
function starRow(width: number, unit: number, corner: number, portrait: boolean) {
  const available = width - 2 * corner;
  const perRow = portrait ? STARS_PER_ROW_PORTRAIT : STARS_PER_ROW_LANDSCAPE;
  const rows = portrait ? 2 : 1;
  const slot = available / perRow;
  const rowHeight = corner / rows;
  const starSize = Math.min(slot * STAR_SLOT_FILL, rowHeight * STAR_SLOT_FILL, MAX_STAR_CSS * unit);
  const stars: Point[] = [];
  for (let index = 0; index < STARS_PER_ROW_LANDSCAPE; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    stars.push({ x: corner + (column + 0.5) * slot, y: (row + 0.5) * rowHeight });
  }
  return { stars, starSize, detailScale: unit };
}

/** Strana tlačítka: chtěná, v malé ploše menší, nikdy pod 64 px; nahoru na celé jednotky. */
function keySize(wanted: number, fits: number, unit: number): number {
  return Math.ceil(Math.max(MIN_TOUCH_CSS * unit, Math.min(wanted, fits)));
}

/** Tlačítka 0 až 10 v jedné řadě na středu `centerX`, horní hranou v `top`. */
function keyRow(size: number, gap: number, centerX: number, top: number): KeyLayout[] {
  const count = BUS_SEATS + 1;
  const left = centerX - (count * size + (count - 1) * gap) / 2;
  return Array.from({ length: count }, (_, value) => ({
    value,
    rect: { left: left + value * (size + gap), top, width: size, height: size },
  }));
}

/** Tlačítka 0 až 10 v mřížce 4 sloupců zleva shora; poslední neúplná řada na středu. */
function keyGrid(
  size: number,
  gap: number,
  left: number,
  top: number,
  columns = GRID_COLUMNS,
): KeyLayout[] {
  const count = BUS_SEATS + 1;
  const fullWidth = columns * size + (columns - 1) * gap;
  return Array.from({ length: count }, (_, value) => {
    const row = Math.floor(value / columns);
    const column = value % columns;
    const inRow = Math.min(columns, count - row * columns);
    const rowWidth = inRow * size + (inRow - 1) * gap;
    const rowLeft = left + (fullWidth - rowWidth) / 2;
    return {
      value,
      rect: {
        left: rowLeft + column * (size + gap),
        top: top + row * (size + gap),
        width: size,
        height: size,
      },
    };
  });
}

function gridWidth(size: number, gap: number, columns = GRID_COLUMNS): number {
  return columns * size + (columns - 1) * gap;
}

function gridHeight(size: number, gap: number, columns = GRID_COLUMNS): number {
  const rows = Math.ceil((BUS_SEATS + 1) / columns);
  return rows * size + (rows - 1) * gap;
}

/**
 * Největší písmo příkladu: podle zařízení a dílu výšky volného místa
 * `height`. Šířku řádku hlídá až `problemFontFor` podle délky příkladu.
 */
function problemFont(sizes: Sizes, height: number, unit: number): number {
  return Math.min(sizes.maxFont * unit, (height * sizes.problemShare) / PROBLEM_LINE);
}

interface Common {
  readonly width: number;
  readonly height: number;
  readonly unit: number;
  readonly corner: number;
  readonly sizes: Sizes;
}

/** iPad: scéna přes šířku, pod ní příklad a dole číselník v jedné řadě. */
function tabletLayout({ width, height, unit, corner, sizes }: Common) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const count = BUS_SEATS + 1;
  const key = keySize(
    sizes.maxKey * unit,
    (width - 2 * margin - (count - 1) * keyGap) / count,
    unit,
  );
  const keysTop = height - margin - key;
  const columnWidth = width - 2 * margin;
  const free = keysTop - gap - corner;
  const font = problemFont(sizes, free, unit);
  const problemHeight = font * PROBLEM_LINE;
  const problemTop = keysTop - gap - problemHeight;
  const scene = {
    left: margin,
    top: corner,
    width: columnWidth,
    height: problemTop - gap - corner,
  };
  return {
    keypadShape: 'row' as const,
    scene,
    problem: { left: margin, top: problemTop, width: columnWidth, height: problemHeight },
    problemFontSize: font,
    keys: keyRow(key, keyGap, width / 2, keysTop),
    key,
  };
}

/** Telefon na šířku: vlevo scéna a příklad, vpravo pod rohem kolečka číselník 4 × 3. */
function phoneLandscapeLayout({ width, height, unit, corner, sizes }: Common) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const rows = Math.ceil((BUS_SEATS + 1) / GRID_COLUMNS);
  const key = keySize(
    sizes.maxKey * unit,
    (height - corner - margin - (rows - 1) * keyGap) / rows,
    unit,
  );
  const keysWidth = gridWidth(key, keyGap);
  const keysLeft = width - margin - keysWidth;
  const keysTop = Math.max(corner, height - margin - gridHeight(key, keyGap));
  const columnWidth = keysLeft - 2 * gap - margin;
  const columnHeight = height - margin - corner;
  const font = problemFont(sizes, columnHeight, unit);
  const problemHeight = font * PROBLEM_LINE;
  const problemTop = height - margin - problemHeight;
  const scene = {
    left: margin,
    top: corner,
    width: columnWidth,
    height: problemTop - gap - corner,
  };
  return {
    keypadShape: 'grid' as const,
    scene,
    problem: { left: margin, top: problemTop, width: columnWidth, height: problemHeight },
    problemFontSize: font,
    keys: keyGrid(key, keyGap, keysLeft, keysTop),
    key,
  };
}

/**
 * Telefon na výšku: scéna, pod ní příklad a dole u palce číselník. Na
 * vyšších telefonech má číselník 3 sloupce s většími tlačítky, když nad ním
 * zbude místo na scénu aspoň `PORTRAIT_STAGE_MIN_ASPECT` šířky; jinak 4
 * sloupce.
 */
function phonePortraitLayout(common: Common) {
  const roomy = phonePortraitWithColumns(common, PORTRAIT_ROOMY_COLUMNS);
  const columnWidth = common.width - 2 * common.sizes.margin * common.unit;
  return roomy.scene.height >= columnWidth * PORTRAIT_STAGE_MIN_ASPECT
    ? roomy
    : phonePortraitWithColumns(common, GRID_COLUMNS);
}

function phonePortraitWithColumns({ width, height, unit, corner, sizes }: Common, columns: number) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const columnWidth = width - 2 * margin;
  const key = keySize(sizes.maxKey * unit, (columnWidth - (columns - 1) * keyGap) / columns, unit);
  const keysHeight = gridHeight(key, keyGap, columns);
  const keysTop = height - margin - keysHeight;
  const free = keysTop - gap - corner;
  const font = problemFont(sizes, free, unit);
  const problemHeight = font * PROBLEM_LINE;
  const stageRoom = free - problemHeight - gap;
  const stageHeight = Math.min(stageRoom, columnWidth * PORTRAIT_STAGE_MAX_ASPECT);
  // Scéna a příklad jsou spolu na středu volného místa nad číselníkem.
  const stageTop = corner + (stageRoom - stageHeight) / 2;
  const problemTop = stageTop + stageHeight + gap;
  return {
    keypadShape: 'grid' as const,
    scene: { left: margin, top: stageTop, width: columnWidth, height: stageHeight },
    problem: { left: margin, top: problemTop, width: columnWidth, height: problemHeight },
    problemFontSize: font,
    keys: keyGrid(key, keyGap, (width - gridWidth(key, keyGap, columns)) / 2, keysTop, columns),
    key,
  };
}

/**
 * Herní jednotky na CSS px: na telefonu a iPadu přes celé okno podle
 * plochy, ve zmenšeném zobrazení 1 (rozložení iPadu v ploše 1024 × 768).
 */
function unitsPerCss(area: GameArea): number {
  return area.mode === 'scaled' ? 1 : 1 / area.scale;
}

/** Rozložení obrazovky pro herní plochu `area`. */
export function layoutBusScreen(area: GameArea): BusScreenLayout {
  const unit = unitsPerCss(area);
  const phone = isPhoneMode(area.mode);
  const portrait = area.mode === 'phonePortrait';
  const sizes = portrait ? PHONE_PORTRAIT : phone ? PHONE_LANDSCAPE : TABLET;
  // Domeček a kolečko jsou stránky, v CSS px okna i ve zmenšeném zobrazení.
  const corner = cornerSizeCss(phone) / area.scale;
  const common: Common = { width: area.width, height: area.height, unit, corner, sizes };
  const screen = portrait
    ? phonePortraitLayout(common)
    : phone
      ? phoneLandscapeLayout(common)
      : tabletLayout(common);
  return {
    keypadShape: screen.keypadShape,
    stars: starRow(area.width, unit, corner, portrait),
    stage: layoutStage(screen.scene, unit, phone ? 'inFront' : 'beside'),
    problem: screen.problem,
    problemFontSize: screen.problemFontSize,
    keys: screen.keys,
    keyFontSize: screen.key * KEY_LABEL_SHARE,
    keyCornerRadius: screen.key * KEY_CORNER_SHARE,
    unitsPerCssPx: unit,
  };
}

/**
 * Písmo příkladu zastávky `stop`: co největší, ale celý příklad i s odpovědí
 * se vejde do řádku. Krátký „3 − 1 = ?“ je tak na úzkém telefonu větší než
 * nejdelší „10 − 5 + 5 = ?“; mezi zastávkami se to nepozná, příklad
 * přijde vždy znovu po zavření dveří.
 */
export function problemFontFor(layout: BusScreenLayout, stop: BusStop): number {
  const padding = 2 * TEXT_PADDING_CSS * layout.unitsPerCssPx;
  return Math.min(layout.problemFontSize, (layout.problem.width - padding) / problemWidthEm(stop));
}
