/**
 * Rozložení obrazovky Ježka (#213) podle herní plochy: nahoře řada
 * hvězdiček mezi domečkem a volným pravým rohem, pod ní ježek s miskou
 * a nad ježkem bublina s kolečky přání, vedle (na šířku) nebo pod nimi
 * (na výšku) košík s jablky. Míry se počítají z CSS px okna (AC7):
 * jablko aspoň 120 × 120 px, na nejmenších telefonech aspoň 80 × 80 px,
 * ježek aspoň 64 px a mezi dotykovými plochami aspoň 8 px.
 *
 * Velikost jablek, košíku i ježka se mezi koly nemění (počítá se pro
 * největší košík), mění se jen počet jablek a koleček.
 *
 * Cílová plocha (AC2): obdélník kolem ježka a misky zvětšený na každou
 * stranu o 60 CSS px; strana ke košíku je zkrácená přesně po hranu košíku.
 * Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { MAX_WISH } from './hedgehogLines';
import { MAX_BASKET_SIZE, basketSize } from './hedgehogWishes';

/** Hra přes celou volnou plochu okna, i na iPadu. */
export const HEDGEHOG_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

/** O kolik CSS px je cílová plocha větší než ježek s miskou na každou stranu (AC2). */
export const DROP_ZONE_MARGIN_CSS = 60;

/** Obdélník v herních jednotkách: levý horní roh a velikost. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface HedgehogScreenLayout {
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Bublina nad ježkem; dole v ní je ocásek k ježkovi. */
  readonly bubble: Rect;
  /** Výška těla bubliny bez ocásku. */
  readonly bubbleBodyHeight: number;
  /** Kolečka přání v bublině, zleva. */
  readonly dots: readonly Rect[];
  readonly hedgehog: Rect;
  readonly bowl: Rect;
  /** Košík i s nožkou pod jablky; jablka smí ležet přes něj. */
  readonly basket: Rect;
  /**
   * Kam se kreslí obrázek košíku (zadní díl s uchem pod jablky, přední
   * stěna přes spodní řadu jablek, aby jablka ležela v košíku). Je uvnitř
   * `basket`.
   */
  readonly basketImage: Rect;
  /** Místa jablek v košíku (přání + 2). */
  readonly apples: readonly Rect[];
  readonly dropZone: Rect;
  /** Herní jednotky na 1 CSS px: tloušťka čar, konfety, posuny animací. */
  readonly unitsPerCssPx: number;
}

/** Míry podle zařízení v CSS px. */
interface Sizes {
  /** Okraj volné plochy vlevo a vpravo. */
  readonly margin: number;
  readonly maxApple: number;
  readonly minHedgehog: number;
  readonly maxHedgehog: number;
  readonly dot: number;
}

const PHONE: Sizes = { margin: 4, maxApple: 132, minHedgehog: 96, maxHedgehog: 230, dot: 38 };
const TABLET: Sizes = { margin: 16, maxApple: 150, minHedgehog: 120, maxHedgehog: 320, dot: 56 };

/** Nejmenší jablko, které rozložení ještě zkusí (CSS px). */
const SMALLEST_APPLE = 64;
/** Mezera mezi jablky, mezi ježkem a miskou a od okraje dole (CSS px). */
const APPLE_GAP = 8;
const BASKET_PADDING = 2;
const ITEM_GAP = 8;
/** Mezera mezi ježkem s miskou a košíkem (CSS px). */
const GROUP_GAP = 16;
const EDGE_GAP = 4;
/** Ježek je na výšku: šířka ku výšce obrázků póz (nejširší je papání). */
const HEDGEHOG_WIDTH_SHARE = 0.8;
/** Miska vedle ježka: díl výšky ježka. */
const BOWL_WIDTH_SHARE = 0.55;
const BOWL_HEIGHT_SHARE = 0.38;
/** Šířka skupiny ježek + miska jako násobek výšky ježka (bez mezery). */
const GROUP_WIDTH_SHARE = HEDGEHOG_WIDTH_SHARE + BOWL_WIDTH_SHARE;
/** Bublina: tělo, ocásek a mezery koleček jako díl průměru kolečka. */
const BUBBLE_BODY_SHARE = 1.35;
const BUBBLE_TAIL_SHARE = 0.4;
const DOT_GAP_SHARE = 0.35;
const BUBBLE_SIDE_SHARE = 0.4;

const STARS_PER_ROW_LANDSCAPE = 10;
const STARS_PER_ROW_PORTRAIT = 5;
const STAR_SLOT_FILL = 0.8;
/** Na výšku jsou 2 řady hvězdiček v rohu, menší, aby zůstaly 4 px od okraje. */
const STAR_ROW_FILL = 0.76;
const MAX_STAR_CSS = 48;
/** Mezera mezi rohovým tlačítkem a hrou v CSS px. */
const CORNER_GAP_CSS = 4;

/** Mřížka jablek v košíku a velikost ježka, které se vejdou. */
interface Fit {
  readonly apple: number;
  readonly columns: number;
  readonly rows: number;
  readonly hedgehog: number;
  /** Kolik CSS px košíku je vidět pod spodní řadou jablek. */
  readonly foot: number;
}

/**
 * Obrázek košíku (`basket.webp`, `basket-front.webp`): výška ku šířce
 * a kde je horní hrana přední stěny uprostřed (díl výšky od horního okraje).
 */
const BASKET_IMAGE_ASPECT = 0.946;
const BASKET_RIM_SHARE = 0.574;
/** Košík smí být nejvýš takhle splácnutý (výška ku šířce). */
const BASKET_MIN_ASPECT = 0.5;
/** Kolik ze spodní řady jablek schová přední stěna košíku (díl jablka). */
const APPLE_SINK_SHARE = 0.3;
const APPLE_MAX_SINK_SHARE = 0.5;
/** Nožky košíku pod jablky, které rozložení zkusí (díl jablka), od největší. */
const FOOT_SHARES = [0.8, 0.6, 0.4, 0.2, 0];
/** Na výšku je pod jablky místo hlavně pro ježka, košík jen malý. */
const PORTRAIT_FOOT_SHARES = [0.2, 0];

/** Obdélník v CSS px vůči levému hornímu rohu herní plochy. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

function basketWidth(apple: number, columns: number): number {
  return columns * apple + (columns - 1) * APPLE_GAP + 2 * BASKET_PADDING;
}

function basketHeight(apple: number, rows: number): number {
  return rows * apple + (rows - 1) * APPLE_GAP + 2 * BASKET_PADDING;
}

function bubbleHeight(sizes: Sizes): number {
  return sizes.dot * (BUBBLE_BODY_SHARE + BUBBLE_TAIL_SHARE);
}

/** Šířka bubliny pro `dots` koleček jako násobek průměru kolečka. */
function bubbleWidthShare(dots: number): number {
  return dots + (dots - 1) * DOT_GAP_SHARE + 2 * BUBBLE_SIDE_SHARE;
}

/** Šířka bubliny pro 5 koleček: podle ní je kolečko v každém kole stejně velké. */
const BUBBLE_WIDTH_SHARE = bubbleWidthShare(MAX_WISH);

/** Průměr kolečka v bublině: v úzkém sloupci menší, aby se bublina vešla. */
function dotFor(sizes: Sizes, columnWidth: number): number {
  return Math.min(sizes.dot, columnWidth / BUBBLE_WIDTH_SHARE);
}

/** Největší ježek ve sloupci široký `width` a vysoký `height` (s bublinou nad ním). */
function hedgehogFor(sizes: Sizes, width: number, height: number): number {
  return Math.min(
    sizes.maxHedgehog,
    (width - ITEM_GAP) / GROUP_WIDTH_SHARE,
    height - bubbleHeight(sizes) - ITEM_GAP,
  );
}

/** Jablko aspoň takhle velké (CSS px) má mít dítě všude, kde se vejde (AC7). */
const GOOD_APPLE = 120;
/** Ježek má být aspoň o tolik větší než jablko, když je místa dost. */
const HEDGEHOG_TO_APPLE = 1.2;

/** Všechny mřížky jablek a velikosti ježka, které se do plochy vejdou. */
function fitsIn(sizes: Sizes, play: Box, portrait: boolean): Fit[] {
  const count = MAX_BASKET_SIZE;
  const fits: Fit[] = [];
  for (let apple = sizes.maxApple; apple >= SMALLEST_APPLE; apple -= 0.5) {
    for (let columns = 1; columns <= count; columns += 1) {
      const rows = Math.ceil(count / columns);
      for (const share of portrait ? PORTRAIT_FOOT_SHARES : FOOT_SHARES) {
        const foot = share * apple;
        const width = basketWidth(apple, columns);
        const height = basketHeight(apple, rows) + foot;
        if (width > play.width || height > play.height) {
          continue;
        }
        const hedgehog = portrait
          ? hedgehogFor(sizes, play.width, play.height - height - GROUP_GAP)
          : hedgehogFor(sizes, play.width - width - GROUP_GAP, play.height);
        if (hedgehog >= sizes.minHedgehog) {
          fits.push({ apple, columns, rows, hedgehog, foot });
        }
      }
    }
  }
  return fits;
}

/** Ježek o 15 % menší než největší možný je pořád „stejně velký“. */
const HEDGEHOG_TOLERANCE = 0.85;

/** Ze dvou mřížek ta s větším ježkem, při stejném ježkovi s většími jablky a košíkem. */
function biggerHedgehog(best: Fit, fit: Fit): Fit {
  if (fit.hedgehog !== best.hedgehog) {
    return fit.hedgehog > best.hedgehog ? fit : best;
  }
  return biggerApples(best, fit);
}

/** Ze dvou mřížek ta s většími jablky, pak s větším košíkem, pak s větším ježkem. */
function biggerApples(best: Fit, fit: Fit): Fit {
  if (fit.apple !== best.apple) {
    return fit.apple > best.apple ? fit : best;
  }
  if (fit.foot !== best.foot) {
    return fit.foot > best.foot ? fit : best;
  }
  return fit.hedgehog > best.hedgehog ? fit : best;
}

/** Co největší ježek; mezi skoro stejně velkými ježky větší jablka a košík. */
function biggestHedgehog(fits: Fit[]): Fit | undefined {
  const [first] = fits;
  if (first === undefined) {
    return undefined;
  }
  const largest = fits.reduce(biggerHedgehog, first);
  return fits
    .filter((fit) => fit.hedgehog >= HEDGEHOG_TOLERANCE * largest.hedgehog)
    .reduce(biggerApples, largest);
}

/** Mřížky jablek a ježka v rovnováze, nebo `undefined`, když žádná není. */
function balancedFit(fits: Fit[]): Fit | undefined {
  const good = fits.filter((fit) => fit.apple >= GOOD_APPLE);
  const balanced = good.filter((fit) => fit.hedgehog >= HEDGEHOG_TO_APPLE * fit.apple);
  if (balanced.length > 0) {
    const apple = balanced.reduce(biggerApples).apple;
    return biggestHedgehog(balanced.filter((fit) => fit.apple === apple));
  }
  return biggestHedgehog(good);
}

/**
 * Jablka a ježek v rovnováze: když je místa dost, co největší jablka
 * s ježkem aspoň o pětinu větším; jinak jablka aspoň 120 px a co největší
 * ježek; v nejmenších oknech co největší jablka. Košík je raději široký
 * (aspoň tolik sloupců jako řad), úzký a vysoký vypadá jako koš na papír.
 */
function bestFit(sizes: Sizes, play: Box, portrait: boolean): Fit {
  const fits = fitsIn(sizes, play, portrait);
  const [first] = fits;
  if (first === undefined) {
    // Nesmyslně malé okno: aspoň něco, hra se nezastaví.
    return { apple: SMALLEST_APPLE, columns: 4, rows: 2, hedgehog: sizes.minHedgehog, foot: 0 };
  }
  const wide = fits.filter((fit) => fit.columns >= fit.rows);
  const best = balancedFit(wide) ?? balancedFit(fits) ?? fits.reduce(biggerApples, first);
  return withTallerBasket(fits, best);
}

/** O kolik smí být jablka a ježek menší, aby byl vidět víc košíku. */
const BASKET_TRADE_APPLE = 0.88;
const BASKET_TRADE_HEDGEHOG = 0.85;
/** Pod tuhle velikost jablka (CSS px) se kvůli košíku nezmenšuje. */
const BASKET_TRADE_MIN_APPLE = 80;

/**
 * V nízkých oknech by byl košík pod jablky jen tenký proužek. Mřížka se
 * stejným tvarem a o kousek menšími jablky a ježkem, pod kterou je vidět
 * víc košíku, je lepší; jablka ale nikdy neklesnou pod 120 px (kde to šlo)
 * ani pod 80 px.
 */
function withTallerBasket(fits: Fit[], best: Fit): Fit {
  const smallest = Math.max(
    BASKET_TRADE_APPLE * best.apple,
    Math.min(best.apple, best.apple >= GOOD_APPLE ? GOOD_APPLE : BASKET_TRADE_MIN_APPLE),
  );
  const candidates = fits.filter(
    (fit) =>
      fit.columns === best.columns &&
      fit.apple >= smallest &&
      fit.hedgehog >= BASKET_TRADE_HEDGEHOG * best.hedgehog,
  );
  return candidates.reduce((chosen, fit) => {
    const chosenShare = chosen.foot / chosen.apple;
    const share = fit.foot / fit.apple;
    if (share !== chosenShare) {
      return share > chosenShare ? fit : chosen;
    }
    return biggerApples(chosen, fit);
  }, best);
}

/**
 * Jablka kola v mřížce nahoře v košíku: plné řady zdola (spodní řada leží
 * v košíku), neúplná řada navrchu hromádky a na středu.
 */
function applesIn(basket: Box, fit: Fit, count: number): Box[] {
  const step = fit.apple + APPLE_GAP;
  const gridBottom = basket.top + basket.height - fit.foot - BASKET_PADDING;
  const apples: Box[] = [];
  for (let index = 0; index < count; index += 1) {
    const rowFromBottom = Math.floor(index / fit.columns);
    const inRow = Math.min(fit.columns, count - rowFromBottom * fit.columns);
    const rowWidth = inRow * fit.apple + (inRow - 1) * APPLE_GAP;
    const left = basket.left + (basket.width - rowWidth) / 2 + (index % fit.columns) * step;
    const top = gridBottom - fit.apple - rowFromBottom * step;
    apples.push({ left, top, width: fit.apple, height: fit.apple });
  }
  return apples;
}

/**
 * Obrázek košíku: spodní okraj na spodku košíku, přední stěna schová
 * spodek spodní řady jablek. Když by byl košík moc splácnutý, je vyšší
 * (stěna schová víc), nejvýš ale `APPLE_MAX_SINK_SHARE` jablka; košík je
 * vždy široký jako hromádka, aby žádné jablko nevisélo vedle něj.
 */
function basketImageIn(basket: Box, fit: Fit): Box {
  const bottom = basket.top + basket.height;
  const frontShare = 1 - BASKET_RIM_SHARE;
  const width = basket.width;
  const sunk = (fit.foot + BASKET_PADDING + APPLE_SINK_SHARE * fit.apple) / frontShare;
  const maxHeight = (fit.foot + BASKET_PADDING + APPLE_MAX_SINK_SHARE * fit.apple) / frontShare;
  const height = Math.min(
    Math.max(sunk, Math.min(width * BASKET_MIN_ASPECT, maxHeight)),
    width * BASKET_IMAGE_ASPECT,
    basket.height,
  );
  return {
    left: basket.left + (basket.width - width) / 2,
    top: bottom - height,
    width,
    height,
  };
}

/** Strana čtverce v horních rozích (domeček) i s mezerou, v CSS px. */
function cornerSizeCss(phone: boolean): number {
  const { sizes, inset } = gearSizingFor(phone);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řada hvězdiček mezi rohy (na výšku 2 řady po 5), v herních jednotkách. */
function starRow(width: number, corner: number, unit: number, portrait: boolean) {
  const available = width - 2 * corner;
  const perRow = portrait ? STARS_PER_ROW_PORTRAIT : STARS_PER_ROW_LANDSCAPE;
  const rows = portrait ? 2 : 1;
  const slot = available / perRow;
  const rowHeight = corner / rows;
  const starSize = Math.min(slot * STAR_SLOT_FILL, rowHeight * STAR_ROW_FILL, MAX_STAR_CSS * unit);
  const stars: Point[] = [];
  for (let index = 0; index < STARS_PER_ROW_LANDSCAPE; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    stars.push({ x: corner + (column + 0.5) * slot, y: (row + 0.5) * rowHeight });
  }
  return { stars, starSize, detailScale: unit };
}

/** Kolečka přání na středu těla bubliny. */
function dotsIn(bubble: Box, bodyHeight: number, dot: number, wish: number): Box[] {
  const gap = DOT_GAP_SHARE * dot;
  const rowWidth = wish * dot + (wish - 1) * gap;
  const left = bubble.left + (bubble.width - rowWidth) / 2;
  const top = bubble.top + (bodyHeight - dot) / 2;
  return Array.from({ length: wish }, (_, index) => ({
    left: left + index * (dot + gap),
    top,
    width: dot,
    height: dot,
  }));
}

/** Ježek, miska a bublina nad ježkem; skupina na středu sloupce `column`. */
function hedgehogGroup(sizes: Sizes, column: Box, side: number, dotCount: number) {
  const bowlWidth = BOWL_WIDTH_SHARE * side;
  const bowlHeight = BOWL_HEIGHT_SHARE * side;
  const hedgehogWidth = HEDGEHOG_WIDTH_SHARE * side;
  const groupWidth = hedgehogWidth + ITEM_GAP + bowlWidth;
  const groupHeight = bubbleHeight(sizes) + ITEM_GAP + side;
  const left = column.left + (column.width - groupWidth) / 2;
  const top = column.top + (column.height - groupHeight) / 2;
  const hedgehogTop = top + bubbleHeight(sizes) + ITEM_GAP;
  const hedgehog: Box = { left, top: hedgehogTop, width: hedgehogWidth, height: side };
  const bowl: Box = {
    left: left + hedgehogWidth + ITEM_GAP,
    top: hedgehogTop + side - bowlHeight,
    width: bowlWidth,
    height: bowlHeight,
  };
  // Bublina je jen tak široká, kolik koleček ježek chce.
  const width = dotFor(sizes, column.width) * bubbleWidthShare(dotCount);
  const centered = left + hedgehogWidth / 2 - width / 2;
  const bubbleLeft = Math.max(column.left, Math.min(centered, column.left + column.width - width));
  const bubble: Box = { left: bubbleLeft, top, width, height: bubbleHeight(sizes) };
  return { hedgehog, bowl, bubble };
}

/** Obdélník kolem ježka a misky zvětšený o `margin`, strana ke košíku zkrácená po košík. */
function dropZoneOf(hedgehog: Box, bowl: Box, basket: Box, margin: number, portrait: boolean): Box {
  const left = Math.min(hedgehog.left, bowl.left) - margin;
  const top = Math.min(hedgehog.top, bowl.top) - margin;
  let right = Math.max(hedgehog.left + hedgehog.width, bowl.left + bowl.width) + margin;
  let bottom = Math.max(hedgehog.top + hedgehog.height, bowl.top + bowl.height) + margin;
  if (portrait) {
    bottom = Math.min(bottom, basket.top);
  } else {
    right = Math.min(right, basket.left);
  }
  return { left, top, width: right - left, height: bottom - top };
}

/** Rozložení obrazovky pro herní plochu `area` a přání `wish` (1 až 5). */
export function layoutHedgehogScreen(area: GameArea, wish: number): HedgehogScreenLayout {
  const fullWindow = area.mode !== 'scaled';
  // Ve zmenšeném zobrazení se kreslí jako na iPadu v herních jednotkách.
  const unit = fullWindow ? 1 / area.scale : 1;
  const phone = isPhoneMode(area.mode);
  const sizes = phone ? PHONE : TABLET;
  const width = area.width / unit;
  const height = area.height / unit;
  const portrait = height > width;
  const corner = cornerSizeCss(phone);
  const play: Box = {
    left: sizes.margin,
    top: corner + CORNER_GAP_CSS,
    width: width - 2 * sizes.margin,
    height: height - corner - CORNER_GAP_CSS - EDGE_GAP,
  };
  const fit = bestFit(sizes, play, portrait);
  const basketW = basketWidth(fit.apple, fit.columns);
  const basketH = basketHeight(fit.apple, fit.rows) + fit.foot;

  let basket: Box;
  let column: Box;
  if (portrait) {
    basket = {
      left: play.left + (play.width - basketW) / 2,
      top: play.top + play.height - basketH,
      width: basketW,
      height: basketH,
    };
    column = { ...play, height: play.height - basketH - GROUP_GAP };
  } else {
    basket = {
      left: play.left + play.width - basketW,
      top: play.top + (play.height - basketH) / 2,
      width: basketW,
      height: basketH,
    };
    column = { ...play, width: play.width - basketW - GROUP_GAP };
  }
  const dotCount = Math.min(MAX_WISH, Math.max(1, Math.round(wish)));
  const count = basketSize(dotCount);
  const { hedgehog, bowl, bubble } = hedgehogGroup(sizes, column, fit.hedgehog, dotCount);
  const zone = dropZoneOf(hedgehog, bowl, basket, DROP_ZONE_MARGIN_CSS, portrait);

  const toUnits = (box: Box): Rect => ({
    left: box.left * unit,
    top: box.top * unit,
    width: box.width * unit,
    height: box.height * unit,
  });
  return {
    stars: starRow(area.width, corner * unit, unit, portrait),
    bubble: toUnits(bubble),
    bubbleBodyHeight: BUBBLE_BODY_SHARE * sizes.dot * unit,
    dots: dotsIn(bubble, BUBBLE_BODY_SHARE * sizes.dot, dotFor(sizes, column.width), dotCount).map(
      toUnits,
    ),
    hedgehog: toUnits(hedgehog),
    bowl: toUnits(bowl),
    basket: toUnits(basket),
    basketImage: toUnits(basketImageIn(basket, fit)),
    apples: applesIn(basket, fit, count).map(toUnits),
    dropZone: toUnits(zone),
    unitsPerCssPx: unit,
  };
}

/** Leží bod (herní jednotky) v cílové ploše? Hrana se počítá dovnitř. */
export function isInDropZone(point: Point, zone: Rect): boolean {
  return (
    point.x >= zone.left &&
    point.x <= zone.left + zone.width &&
    point.y >= zone.top &&
    point.y <= zone.top + zone.height
  );
}
