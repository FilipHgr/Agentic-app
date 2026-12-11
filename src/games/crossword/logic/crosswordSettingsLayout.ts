/**
 * Rozložení nastavení Křížovky pro rodiče (#228 AC2): karty všech
 * křížovek jazyka v mřížce (obrázek tajenky a pod ním tajenka velkými
 * písmeny) a ✓, které nastavení zavře bez výběru (AC4). Zkouší dvě
 * uspořádání a vybere to s většími kartami:
 * - mřížka pod rohy (domeček, kolečko) a ✓ dole na středu,
 * - mřížka mezi rohy přes celou výšku a ✓ vpravo dole pod kolečkem
 *   (hlavně telefon na šířku).
 * Karty mají aspoň 64 px; kdyby se ani tak nevešly, mřížka se posouvá
 * prstem (`maxScroll`). Míry se počítají v CSS px okna a na konci se
 * převedou na herní jednotky plochy. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import type { Rect } from './crosswordLayout';

/** Popisek s tajenkou pod obrázkem; `x` a `y` je střed jeho pruhu. */
export interface SettingsCardLabel {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fontSize: number;
}

/** Karta křížovky s pořadím `index` (od 0), v herních jednotkách při posunu 0. */
export interface SettingsCard {
  readonly index: number;
  readonly card: Rect;
  readonly picture: Rect;
  readonly label: SettingsCardLabel;
}

export interface CrosswordSettingsLayout {
  /** Karty v pořadí křížovek, po řádcích zleva doprava. */
  readonly cards: readonly SettingsCard[];
  /** Viditelná část mřížky; karty mimo ni jsou schované, dokud se mřížka neposune. */
  readonly viewport: Rect;
  /** O kolik herních jednotek jde mřížka posunout nahoru; 0 = vejde se celá. */
  readonly maxScroll: number;
  /** ✓ (zavře nastavení bez výběru); `x` a `y` je střed. */
  readonly confirm: { readonly x: number; readonly y: number; readonly size: number };
  /** Zaoblení a okraje karet v herních jednotkách. */
  readonly cardLook: {
    readonly cornerRadius: number;
    readonly borderWidth: number;
    readonly selectedBorderWidth: number;
  };
}

/** Míry podle zařízení v CSS px. */
interface Sizes {
  /** Okraj volné plochy. */
  readonly margin: number;
  /** Mezera mezi kartami (aspoň 8 px pro prst). */
  readonly cardGap: number;
  readonly maxCard: number;
  /** ✓ dole na středu. */
  readonly confirmSize: number;
  /** Mezera mezi mřížkou a ✓. */
  readonly confirmGap: number;
}

const PHONE: Sizes = { margin: 8, cardGap: 8, maxCard: 132, confirmSize: 80, confirmGap: 12 };
const TABLET: Sizes = { margin: 24, cardGap: 16, maxCard: 200, confirmSize: 96, confirmGap: 24 };

/** Nejužší karta (CSS px): ťukací plocha pro dětský prst. */
const MIN_CARD = 64;
/** Mezera mezi rohovým tlačítkem a obsahem v CSS px (aspoň 8 px od ťukacích ploch). */
const CORNER_GAP_CSS = 8;

/** Části karty jako díl její šířky: okraj kolem obrázku, obrázek a pruh s tajenkou. */
const CARD_PADDING_SHARE = 0.06;
const LABEL_BAND_SHARE = 0.28;
/** Výška karty jako násobek šířky. */
const CARD_HEIGHT_SHARE = 1 - CARD_PADDING_SHARE + LABEL_BAND_SHARE;
/** Písmo tajenky jako díl výšky pruhu. */
const LABEL_FONT_SHARE = 0.6;

const CORNER_SHARE = 0.1;
const BORDER_CSS = 2;
const SELECTED_BORDER_CSS = 4;

/** Obdélník v CSS px vůči levému hornímu rohu herní plochy. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Jedno uspořádání: kde je mřížka a kde ✓ (střed a strana, CSS px). */
interface Arrangement {
  readonly grid: Box;
  readonly confirm: { readonly x: number; readonly y: number; readonly size: number };
}

/** Mřížka karet v uspořádání: sloupce a šířka karty. */
interface GridChoice {
  readonly arrangement: Arrangement;
  readonly columns: number;
  readonly cardWidth: number;
}

/** Herní jednotky na 1 CSS px (ve zmenšeném zobrazení se kreslí jako na iPadu). */
function unitsPerCssPxOf(area: GameArea): number {
  return area.mode !== 'scaled' ? 1 / area.scale : 1;
}

/** Mřížka pod rohy, ✓ dole na středu. */
function stackedArrangement(width: number, height: number, sizes: Sizes, corner: number) {
  const top = corner + CORNER_GAP_CSS;
  const confirmTop = height - sizes.margin - sizes.confirmSize;
  return {
    grid: {
      left: sizes.margin,
      top,
      width: width - 2 * sizes.margin,
      height: confirmTop - sizes.confirmGap - top,
    },
    confirm: { x: width / 2, y: confirmTop + sizes.confirmSize / 2, size: sizes.confirmSize },
  };
}

/** Mřížka mezi rohy přes celou výšku, ✓ vpravo dole pod kolečkem velké jako kolečko. */
function sideArrangement(
  width: number,
  height: number,
  sizes: Sizes,
  gear: { readonly inset: number; readonly hitSize: number },
) {
  const corner = gear.inset + gear.hitSize;
  const left = corner + CORNER_GAP_CSS;
  const size = gear.hitSize;
  return {
    grid: {
      left,
      top: sizes.margin,
      width: width - 2 * left,
      height: height - 2 * sizes.margin,
    },
    confirm: {
      x: width - gear.inset - size / 2,
      y: height - sizes.margin - size / 2,
      size,
    },
  };
}

/** Nejširší karta, se kterou se `count` karet vejde do `grid` v `columns` sloupcích. */
function cardWidthFor(grid: Box, count: number, columns: number, sizes: Sizes): number {
  const rows = Math.ceil(count / columns);
  const byWidth = (grid.width - (columns - 1) * sizes.cardGap) / columns;
  const byHeight = (grid.height - (rows - 1) * sizes.cardGap) / rows / CARD_HEIGHT_SHARE;
  return Math.min(sizes.maxCard, byWidth, byHeight);
}

/** Nejlepší mřížka bez posouvání v uspořádání; `null`, když karty nemají ani 64 px. */
function bestFit(arrangement: Arrangement, count: number, sizes: Sizes): GridChoice | null {
  let best: GridChoice | null = null;
  for (let columns = 1; columns <= count; columns += 1) {
    const cardWidth = cardWidthFor(arrangement.grid, count, columns, sizes);
    if (cardWidth >= MIN_CARD && (best === null || cardWidth > best.cardWidth)) {
      best = { arrangement, columns, cardWidth };
    }
  }
  return best;
}

/** Posouvaná mřížka: co nejvíc sloupců karet aspoň 64 px přes šířku uspořádání. */
function scrollingGrid(arrangement: Arrangement, sizes: Sizes): GridChoice {
  const { width } = arrangement.grid;
  const columns = Math.max(1, Math.floor((width + sizes.cardGap) / (MIN_CARD + sizes.cardGap)));
  const cardWidth = Math.max(
    MIN_CARD,
    Math.min(sizes.maxCard, (width - (columns - 1) * sizes.cardGap) / columns),
  );
  return { arrangement, columns, cardWidth };
}

/** Karta s obrázkem a pruhem tajenky (CSS px). */
function cardAt(index: number, left: number, top: number, width: number) {
  const padding = width * CARD_PADDING_SHARE;
  const pictureSide = width - 2 * padding;
  const band = width * LABEL_BAND_SHARE;
  return {
    index,
    card: { left, top, width, height: width * CARD_HEIGHT_SHARE },
    picture: { left: left + padding, top: top + padding, width: pictureSide, height: pictureSide },
    label: {
      x: left + width / 2,
      y: top + padding + pictureSide + band / 2,
      width: pictureSide,
      height: band,
      fontSize: band * LABEL_FONT_SHARE,
    },
  };
}

/** Rozložení nastavení pro herní plochu `area` a `count` křížovek jazyka. */
export function layoutCrosswordSettings(area: GameArea, count: number): CrosswordSettingsLayout {
  const unit = unitsPerCssPxOf(area);
  const phone = isPhoneMode(area.mode);
  const sizes = phone ? PHONE : TABLET;
  const { sizes: gearSizes, inset } = gearSizingFor(phone);
  const width = area.width / unit;
  const height = area.height / unit;
  const corner = inset + gearSizes.hitSize;
  const cards = Math.max(0, Math.floor(count));

  const stacked = stackedArrangement(width, height, sizes, corner);
  const side = sideArrangement(width, height, sizes, { inset, hitSize: gearSizes.hitSize });
  const stackedFit = bestFit(stacked, cards, sizes);
  const sideFit = bestFit(side, cards, sizes);
  const portrait = height > width;
  const fallback = portrait || stacked.grid.width >= side.grid.width ? stacked : side;
  const choice =
    stackedFit !== null && (sideFit === null || stackedFit.cardWidth >= sideFit.cardWidth)
      ? stackedFit
      : (sideFit ?? scrollingGrid(fallback, sizes));

  const { arrangement, columns, cardWidth } = choice;
  const grid = arrangement.grid;
  const rows = Math.ceil(cards / columns);
  const cardHeight = cardWidth * CARD_HEIGHT_SHARE;
  const usedWidth =
    Math.min(cards, columns) * cardWidth + (Math.min(cards, columns) - 1) * sizes.cardGap;
  const contentHeight = rows * cardHeight + Math.max(0, rows - 1) * sizes.cardGap;
  const left = grid.left + (grid.width - usedWidth) / 2;
  const top = grid.top + Math.max(0, (grid.height - contentHeight) / 2);
  const placed = Array.from({ length: cards }, (_, index) =>
    cardAt(
      index,
      left + (index % columns) * (cardWidth + sizes.cardGap),
      top + Math.floor(index / columns) * (cardHeight + sizes.cardGap),
      cardWidth,
    ),
  );

  const toUnits = (box: Box): Rect => ({
    left: box.left * unit,
    top: box.top * unit,
    width: box.width * unit,
    height: box.height * unit,
  });
  return {
    cards: placed.map((card) => ({
      index: card.index,
      card: toUnits(card.card),
      picture: toUnits(card.picture),
      label: {
        x: card.label.x * unit,
        y: card.label.y * unit,
        width: card.label.width * unit,
        height: card.label.height * unit,
        fontSize: card.label.fontSize * unit,
      },
    })),
    viewport: toUnits(grid),
    maxScroll: Math.max(0, contentHeight - grid.height) * unit,
    confirm: {
      x: arrangement.confirm.x * unit,
      y: arrangement.confirm.y * unit,
      size: arrangement.confirm.size * unit,
    },
    cardLook: {
      cornerRadius: cardWidth * CORNER_SHARE * unit,
      borderWidth: BORDER_CSS * unit,
      selectedBorderWidth: SELECTED_BORDER_CSS * unit,
    },
  };
}
