/**
 * Rozložení obrazovky Křížovky (#220 AC1, AC7) podle herní plochy:
 * křížovka (políčka po řádcích, vlevo u každého řádku malý obrázek),
 * velký obrázek aktuálního slova (ťukací) a pod křížovkou nabídka
 * dlaždic s písmeny. Rozložení nezávisí na aktuálním řádku ani na počtu
 * dlaždic v nabídce (velikosti se počítají pro největší nabídku křížovky),
 * aby se nic neposouvalo. Zkouší dvě uspořádání:
 * - nahoře řada hvězdiček mezi rohy, pod ní křížovka s velkým obrázkem
 *   vedle (na výšku nad ní) a dole dlaždice (iPad, telefon na výšku
 *   a vyšší telefon na šířku),
 * - nízký telefon na šířku: křížovka od horního okraje vedle domečku,
 *   vpravo od ní hvězdičky a velký obrázek, dole dlaždice.
 *
 * Míry se počítají v CSS px okna: dlaždice a velký obrázek aspoň
 * 64 × 64 px, políčka a malé obrázky aspoň 44 px, mezi ťukacími plochami
 * aspoň 8 px. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { largestOffer } from './crosswordPuzzle';
import type { CrosswordPuzzle } from './crosswordPuzzle';

/** Hra přes celou volnou plochu okna, i na iPadu. */
export const CROSSWORD_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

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

export interface CrosswordScreenLayout {
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Políčka po řádcích (jen písmena slova), v řádku zleva. */
  readonly cells: ReadonlyArray<readonly Rect[]>;
  /** Malý obrázek u každého řádku (vlevo od křížovky), není ťukací. */
  readonly rowPictures: readonly Rect[];
  /** Velký obrázek aktuálního slova (ťukací). */
  readonly picture: Rect;
  /** Ťukací plochy dlaždic nabídky zleva (na výšku po řádcích). */
  readonly tiles: readonly Rect[];
  /** Herní jednotky na 1 CSS px: tloušťka čar, písmo, posuny animací. */
  readonly unitsPerCssPx: number;
}

/** Míry podle zařízení v CSS px. */
interface Sizes {
  /** Okraj volné plochy vlevo, vpravo a dole. */
  readonly margin: number;
  readonly cellGap: number;
  readonly maxCell: number;
  readonly tileGap: number;
  readonly maxTile: number;
  readonly maxPicture: number;
  /** Mezera mezi křížovkou, velkým obrázkem a dlaždicemi. */
  readonly groupGap: number;
}

const PHONE: Sizes = {
  margin: 8,
  cellGap: 4,
  maxCell: 56,
  tileGap: 12,
  maxTile: 84,
  maxPicture: 150,
  groupGap: 12,
};
const TABLET: Sizes = {
  margin: 24,
  cellGap: 6,
  maxCell: 84,
  tileGap: 18,
  maxTile: 116,
  maxPicture: 230,
  groupGap: 28,
};

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
const MIN_TAP = 64;
/** Nejmenší políčko a malý obrázek (CSS px, AC7). */
const MIN_CELL = 44;
/** Dlaždice a velký obrázek rostou s políčkem v tomto poměru. */
const TILE_TO_CELL = 1.45;
const PICTURE_TO_CELL = 2.4;

const STAR_COUNT = 10;
const STARS_PER_ROW_LANDSCAPE = 10;
const STARS_PER_ROW_PORTRAIT = 5;
const STAR_SLOT_FILL = 0.8;
/** Na výšku (a vedle křížovky) jsou 2 řady hvězdiček, menší, aby zůstaly 4 px od okraje. */
const STAR_ROW_FILL = 0.76;
const MAX_STAR_CSS = 48;
/** Hvězdičky vedle křížovky na nízkém telefonu. */
const SIDE_STAR_CSS = 36;
/** Mezera mezi rohovým tlačítkem a hrou v CSS px. */
const CORNER_GAP_CSS = 4;

/** Obdélník v CSS px vůči levému hornímu rohu herní plochy. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Placed {
  readonly cells: Box[][];
  readonly rowPictures: Box[];
  readonly picture: Box;
  readonly tiles: Box[];
  /** Hvězdičky jen u uspořádání vedle křížovky; jinak řada nahoře. */
  readonly sideStars?: { readonly stars: Point[]; readonly starSize: number };
}

/** Co rozložení potřebuje vědět o obrazovce (vše v CSS px). */
interface Screen {
  readonly width: number;
  readonly height: number;
  readonly sizes: Sizes;
  readonly corner: number;
  readonly puzzle: CrosswordPuzzle;
  readonly tileCount: number;
  /** Největší nabídka křížovky: podle ní se počítá místo pro dlaždice. */
  readonly maxTiles: number;
}

const square = (left: number, top: number, side: number): Box => ({
  left,
  top,
  width: side,
  height: side,
});

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function tileSideFor(sizes: Sizes, cell: number): number {
  return clamp(cell * TILE_TO_CELL, MIN_TAP, sizes.maxTile);
}

/** Šířka a výška křížovky i se sloupcem malých obrázků. */
function gridSize(screen: Screen, cell: number) {
  const gap = screen.sizes.cellGap;
  const columns = screen.puzzle.columns;
  const rows = screen.puzzle.rows.length;
  return {
    width: cell + 2 * gap + columns * cell + (columns - 1) * gap,
    height: rows * cell + (rows - 1) * gap,
  };
}

/** Políčka a malé obrázky s levým horním rohem křížovky v (`left`, `top`). */
function placeGrid(screen: Screen, left: number, top: number, cell: number) {
  const gap = screen.sizes.cellGap;
  const firstColumn = left + cell + 2 * gap;
  const step = cell + gap;
  const rowPictures: Box[] = [];
  const cells = screen.puzzle.rows.map((row, rowIndex) => {
    const rowTop = top + rowIndex * step;
    rowPictures.push(square(left, rowTop, cell));
    return row.letters.map((_, index) =>
      square(firstColumn + (row.startColumn + index) * step, rowTop, cell),
    );
  });
  return { cells, rowPictures };
}

/** Kolik dlaždic je nejvýš v jedné řadě nabídky. */
function tilesPerRow(screen: Screen, portrait: boolean): number {
  return portrait && screen.maxTiles > 3 ? Math.ceil(screen.maxTiles / 2) : screen.maxTiles;
}

/** Místo pro největší nabídku: šířka a výška. */
function tilesSize(screen: Screen, tile: number, perRow: number) {
  const rows = Math.ceil(screen.maxTiles / perRow);
  const gap = screen.sizes.tileGap;
  return {
    width: perRow * tile + (perRow - 1) * gap,
    height: rows * tile + (rows - 1) * gap,
  };
}

/** Dlaždice nabídky v řadách na středu `centerX`, první řada nahoře v `top`. */
function placeTiles(screen: Screen, centerX: number, top: number, tile: number, perRow: number) {
  const gap = screen.sizes.tileGap;
  const rows = Math.max(1, Math.ceil(screen.tileCount / perRow));
  const tiles: Box[] = [];
  let remaining = screen.tileCount;
  for (let row = 0; row < rows; row += 1) {
    const inRow = Math.ceil(remaining / (rows - row));
    const width = inRow * tile + (inRow - 1) * gap;
    const left = centerX - width / 2;
    for (let index = 0; index < inRow; index += 1) {
      tiles.push(square(left + index * (tile + gap), top + row * (tile + gap), tile));
    }
    remaining -= inRow;
  }
  return tiles;
}

/** Volná plocha pod rohy (domeček, hvězdičky). */
function contentBox(screen: Screen): Box {
  const { sizes, corner } = screen;
  const top = corner + CORNER_GAP_CSS;
  return {
    left: sizes.margin,
    top,
    width: screen.width - 2 * sizes.margin,
    height: screen.height - top - sizes.margin,
  };
}

/**
 * Hvězdičky nahoře, křížovka s velkým obrázkem vpravo (na výšku nad ní),
 * pod nimi dlaždice. `null`, když se nevejde ani s nejmenšími políčky.
 */
function headerLayout(screen: Screen, portrait: boolean): Placed | null {
  const { sizes } = screen;
  const content = contentBox(screen);
  const perRow = tilesPerRow(screen, portrait);
  for (let cell = sizes.maxCell; cell >= MIN_CELL; cell -= 1) {
    const tile = tileSideFor(sizes, cell);
    const picture = clamp(cell * PICTURE_TO_CELL, MIN_TAP, sizes.maxPicture);
    const grid = gridSize(screen, cell);
    const tiles = tilesSize(screen, tile, perRow);
    const upper = portrait
      ? { width: Math.max(grid.width, picture), height: picture + sizes.groupGap + grid.height }
      : { width: grid.width + sizes.groupGap + picture, height: Math.max(grid.height, picture) };
    const width = Math.max(upper.width, tiles.width);
    const height = upper.height + sizes.groupGap + tiles.height;
    if (width > content.width || height > content.height) {
      continue;
    }
    const top = content.top + (content.height - height) / 2;
    const centerX = content.left + content.width / 2;
    const upperLeft = centerX - upper.width / 2;
    const gridLeft = portrait ? centerX - grid.width / 2 : upperLeft;
    const gridTop = portrait
      ? top + picture + sizes.groupGap
      : top + (upper.height - grid.height) / 2;
    const pictureBox = portrait
      ? square(centerX - picture / 2, top, picture)
      : square(
          upperLeft + grid.width + sizes.groupGap,
          top + (upper.height - picture) / 2,
          picture,
        );
    return {
      ...placeGrid(screen, gridLeft, gridTop, cell),
      picture: pictureBox,
      tiles: placeTiles(screen, centerX, top + upper.height + sizes.groupGap, tile, perRow),
    };
  }
  return null;
}

/**
 * Nízký telefon na šířku: křížovka od horního okraje vpravo od domečku,
 * vedle ní nahoře 2 řady hvězdiček a pod nimi velký obrázek, dole
 * dlaždice. S `force` vrátí aspoň nejmenší rozložení, i když se nevejde.
 */
function sideLayout(screen: Screen, force: boolean): Placed | null {
  const { sizes } = screen;
  const perRow = screen.maxTiles;
  for (let cell = sizes.maxCell; cell >= MIN_CELL; cell -= 1) {
    const tile = tileSideFor(sizes, cell);
    const grid = gridSize(screen, cell);
    const tiles = tilesSize(screen, tile, perRow);
    const used = grid.height + sizes.groupGap + tiles.height;
    const spare = screen.height - 2 * sizes.margin - used;
    const gridLeft = screen.corner + CORNER_GAP_CSS;
    const columnLeft = gridLeft + grid.width + sizes.groupGap;
    const columnWidth = screen.width - sizes.margin - columnLeft;
    const starSize = Math.min(
      (columnWidth / STARS_PER_ROW_PORTRAIT) * STAR_SLOT_FILL,
      SIDE_STAR_CSS,
    );
    const starRowHeight = starSize / STAR_ROW_FILL;
    const gridTop = sizes.margin + Math.max(0, spare) / 2;
    const tilesTop = gridTop + grid.height + sizes.groupGap;
    const pictureTop = sizes.margin + 2 * starRowHeight + sizes.groupGap;
    const pictureBottom = tilesTop - sizes.groupGap;
    const picture = Math.min(sizes.maxPicture, columnWidth, pictureBottom - pictureTop);
    const fits = spare >= 0 && picture >= MIN_TAP && tiles.width <= screen.width - 2 * sizes.margin;
    if (!fits && !(force && cell === MIN_CELL)) {
      continue;
    }
    const side = Math.max(MIN_TAP, picture);
    const stars: Point[] = [];
    const slot = columnWidth / STARS_PER_ROW_PORTRAIT;
    for (let index = 0; index < STAR_COUNT; index += 1) {
      const row = Math.floor(index / STARS_PER_ROW_PORTRAIT);
      const column = index % STARS_PER_ROW_PORTRAIT;
      stars.push({
        x: columnLeft + (column + 0.5) * slot,
        y: sizes.margin + (row + 0.5) * starRowHeight,
      });
    }
    return {
      ...placeGrid(screen, gridLeft, gridTop, cell),
      picture: square(
        columnLeft + (columnWidth - side) / 2,
        pictureTop + (pictureBottom - pictureTop - side) / 2,
        side,
      ),
      tiles: placeTiles(screen, screen.width / 2, tilesTop, tile, perRow),
      sideStars: { stars, starSize },
    };
  }
  return null;
}

/** Strana čtverce v horních rozích (domeček) i s mezerou, v CSS px. */
function cornerSizeCss(phone: boolean): number {
  const { sizes, inset } = gearSizingFor(phone);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řada hvězdiček mezi rohy (na výšku 2 řady po 5), v CSS px. */
function starRow(width: number, corner: number, portrait: boolean) {
  const available = width - 2 * corner;
  const perRow = portrait ? STARS_PER_ROW_PORTRAIT : STARS_PER_ROW_LANDSCAPE;
  const rows = portrait ? 2 : 1;
  const slot = available / perRow;
  const rowHeight = corner / rows;
  const starSize = Math.min(slot * STAR_SLOT_FILL, rowHeight * STAR_ROW_FILL, MAX_STAR_CSS);
  const stars: Point[] = [];
  for (let index = 0; index < STAR_COUNT; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    stars.push({ x: corner + (column + 0.5) * slot, y: (row + 0.5) * rowHeight });
  }
  return { stars, starSize };
}

/** Rozložení obrazovky pro herní plochu `area`, křížovku a počet dlaždic nabídky. */
export function layoutCrosswordScreen(
  area: GameArea,
  puzzle: CrosswordPuzzle,
  tileCount: number,
): CrosswordScreenLayout {
  const fullWindow = area.mode !== 'scaled';
  // Ve zmenšeném zobrazení se kreslí jako na iPadu v herních jednotkách.
  const unit = fullWindow ? 1 / area.scale : 1;
  const phone = isPhoneMode(area.mode);
  const width = area.width / unit;
  const height = area.height / unit;
  const portrait = height > width;
  const screen: Screen = {
    width,
    height,
    sizes: phone ? PHONE : TABLET,
    corner: cornerSizeCss(phone),
    puzzle,
    tileCount,
    maxTiles: Math.max(tileCount, largestOffer(puzzle)),
  };
  const placed =
    headerLayout(screen, portrait) ??
    (portrait ? null : sideLayout(screen, false)) ??
    sideLayout(screen, true);
  const toUnits = (box: Box): Rect => ({
    left: box.left * unit,
    top: box.top * unit,
    width: box.width * unit,
    height: box.height * unit,
  });
  const stars = placed?.sideStars ?? starRow(width, screen.corner, portrait);
  return {
    stars: {
      stars: stars.stars.map((star) => ({ x: star.x * unit, y: star.y * unit })),
      starSize: stars.starSize * unit,
      detailScale: unit,
    },
    cells: (placed?.cells ?? []).map((row) => row.map(toUnits)),
    rowPictures: (placed?.rowPictures ?? []).map(toUnits),
    picture: toUnits(placed?.picture ?? square(0, 0, MIN_TAP)),
    tiles: (placed?.tiles ?? []).map(toUnits),
    unitsPerCssPx: unit,
  };
}
