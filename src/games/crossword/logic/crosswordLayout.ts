/**
 * Rozložení obrazovky Křížovky (#220 AC1, AC7, #222 AC1, AC2) podle herní
 * plochy: křížovka (políčka po řádcích, vlevo u každého řádku malý
 * obrázek), velký obrázek aktuálního slova (ťukací) a hvězdičky. Písmena
 * dítě píše prstem kamkoli mimo velký obrázek, domeček a hvězdičky
 * (`touchTargetAt`), nabídka dlaždic už není (#222 AC1), takže křížovka
 * zabere uvolněné místo. Rozložení nezávisí na aktuálním řádku, aby se
 * nic neposouvalo. Zkouší dvě uspořádání a na šířku vybere to s většími
 * políčky:
 * - nahoře řada hvězdiček mezi rohy, pod ní křížovka s velkým obrázkem
 *   vedle (na výšku nad ní),
 * - telefon na šířku: křížovka od horního okraje vedle domečku, vpravo od
 *   ní hvězdičky (pod kolečkem nastavení, #228) a pod nimi velký obrázek.
 *
 * Míry se počítají v CSS px okna: velký obrázek aspoň 64 × 64 px,
 * políčka a malé obrázky aspoň 44 px. Čistý TypeScript bez Phaseru.
 */

import { homeButtonInFreeArea } from '../../../shared/logic/homeButton';
import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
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
  /** Herní jednotky na 1 CSS px: tloušťka čar, písmo, posuny animací. */
  readonly unitsPerCssPx: number;
}

/**
 * Co prst na obrazovce trefil: velký obrázek, domeček, kolečko nastavení
 * (#228), hvězdičky, nebo plochu na psaní.
 */
export type CrosswordTouchTarget = 'picture' | 'home' | 'gear' | 'stars' | 'writing';

/** Míry podle zařízení v CSS px. */
interface Sizes {
  /** Okraj volné plochy vlevo, vpravo a dole. */
  readonly margin: number;
  readonly cellGap: number;
  readonly maxCell: number;
  readonly maxPicture: number;
  /** Mezera mezi křížovkou a velkým obrázkem. */
  readonly groupGap: number;
}

const PHONE: Sizes = {
  margin: 8,
  cellGap: 4,
  maxCell: 76,
  maxPicture: 170,
  groupGap: 12,
};
const TABLET: Sizes = {
  margin: 24,
  cellGap: 6,
  maxCell: 110,
  maxPicture: 260,
  groupGap: 28,
};

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
const MIN_TAP = 64;
/** Nejmenší políčko a malý obrázek (CSS px, AC7). */
const MIN_CELL = 44;
/** Velký obrázek roste s políčkem v tomto poměru. */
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
/**
 * O kolik CSS px se domeček a hvězdičky zvětší pro `touchTargetAt`: tah,
 * který začne těsně vedle nich, se nepočítá jako psaní (prst je mířil
 * na ně).
 */
const TOUCH_SLACK_CSS = 4;

/** Obdélník v CSS px vůči levému hornímu rohu herní plochy. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

interface Placed {
  readonly cell: number;
  readonly cells: Box[][];
  readonly rowPictures: Box[];
  readonly picture: Box;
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
}

const square = (left: number, top: number, side: number): Box => ({
  left,
  top,
  width: side,
  height: side,
});

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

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
 * Hvězdičky nahoře, křížovka s velkým obrázkem vpravo (na výšku nad ní).
 * `null`, když se nevejde ani s nejmenšími políčky.
 */
function headerLayout(screen: Screen, portrait: boolean): Placed | null {
  const { sizes } = screen;
  const content = contentBox(screen);
  for (let cell = sizes.maxCell; cell >= MIN_CELL; cell -= 1) {
    const picture = clamp(cell * PICTURE_TO_CELL, MIN_TAP, sizes.maxPicture);
    const grid = gridSize(screen, cell);
    const block = portrait
      ? { width: Math.max(grid.width, picture), height: picture + sizes.groupGap + grid.height }
      : { width: grid.width + sizes.groupGap + picture, height: Math.max(grid.height, picture) };
    if (block.width > content.width || block.height > content.height) {
      continue;
    }
    const top = content.top + (content.height - block.height) / 2;
    const centerX = content.left + content.width / 2;
    const blockLeft = centerX - block.width / 2;
    const gridLeft = portrait ? centerX - grid.width / 2 : blockLeft;
    const gridTop = portrait
      ? top + picture + sizes.groupGap
      : top + (block.height - grid.height) / 2;
    const pictureBox = portrait
      ? square(centerX - picture / 2, top, picture)
      : square(
          blockLeft + grid.width + sizes.groupGap,
          top + (block.height - picture) / 2,
          picture,
        );
    return { cell, ...placeGrid(screen, gridLeft, gridTop, cell), picture: pictureBox };
  }
  return null;
}

/**
 * Telefon na šířku: křížovka od horního okraje vpravo od domečku, vedle
 * ní pod kolečkem nastavení 2 řady hvězdiček a pod nimi velký obrázek. S `force` vrátí
 * aspoň nejmenší rozložení, i když se nevejde.
 */
function sideLayout(screen: Screen, force: boolean): Placed | null {
  const { sizes } = screen;
  for (let cell = sizes.maxCell; cell >= MIN_CELL; cell -= 1) {
    const grid = gridSize(screen, cell);
    const spare = screen.height - 2 * sizes.margin - grid.height;
    const gridLeft = screen.corner + CORNER_GAP_CSS;
    const columnLeft = gridLeft + grid.width + sizes.groupGap;
    const columnWidth = screen.width - sizes.margin - columnLeft;
    const starSize = Math.min(
      (columnWidth / STARS_PER_ROW_PORTRAIT) * STAR_SLOT_FILL,
      SIDE_STAR_CSS,
    );
    const starRowHeight = starSize / STAR_ROW_FILL;
    const gridTop = sizes.margin + Math.max(0, spare) / 2;
    // Hvězdičky až pod kolečkem nastavení v pravém horním rohu (#228 AC1).
    const starsTop = screen.corner;
    const pictureTop = starsTop + 2 * starRowHeight + sizes.groupGap;
    const pictureBottom = screen.height - sizes.margin;
    const picture = Math.min(sizes.maxPicture, columnWidth, pictureBottom - pictureTop);
    const fits = spare >= 0 && picture >= MIN_TAP;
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
        y: starsTop + (row + 0.5) * starRowHeight,
      });
    }
    return {
      cell,
      ...placeGrid(screen, gridLeft, gridTop, cell),
      picture: square(
        columnLeft + (columnWidth - side) / 2,
        pictureTop + (pictureBottom - pictureTop - side) / 2,
        side,
      ),
      sideStars: { stars, starSize },
    };
  }
  return null;
}

/** Na šířku vyhraje uspořádání s většími políčky (při shodě hvězdičky nahoře). */
function landscapeLayout(screen: Screen): Placed | null {
  const header = headerLayout(screen, false);
  const side = sideLayout(screen, false);
  if (header === null || (side !== null && side.cell > header.cell)) {
    return side ?? sideLayout(screen, true);
  }
  return header;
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

/** Herní jednotky na 1 CSS px (ve zmenšeném zobrazení se kreslí jako na iPadu). */
function unitsPerCssPxOf(area: GameArea): number {
  return area.mode !== 'scaled' ? 1 / area.scale : 1;
}

/** Rozložení obrazovky pro herní plochu `area` a křížovku. */
export function layoutCrosswordScreen(
  area: GameArea,
  puzzle: CrosswordPuzzle,
): CrosswordScreenLayout {
  const unit = unitsPerCssPxOf(area);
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
  };
  const placed = portrait
    ? (headerLayout(screen, true) ?? sideLayout(screen, true))
    : landscapeLayout(screen);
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
    unitsPerCssPx: unit,
  };
}

function contains(rect: Rect, x: number, y: number, grow = 0): boolean {
  return (
    x >= rect.left - grow &&
    x <= rect.left + rect.width + grow &&
    y >= rect.top - grow &&
    y <= rect.top + rect.height + grow
  );
}

/** Obdélník kolem všech hvězdiček v herních jednotkách. */
function starsRect(layout: CrosswordScreenLayout): Rect | null {
  const { stars, starSize } = layout.stars;
  if (stars.length === 0) {
    return null;
  }
  const xs = stars.map((star) => star.x);
  const ys = stars.map((star) => star.y);
  const left = Math.min(...xs) - starSize / 2;
  const top = Math.min(...ys) - starSize / 2;
  return {
    left,
    top,
    width: Math.max(...xs) + starSize / 2 - left,
    height: Math.max(...ys) + starSize / 2 - top,
  };
}

/**
 * Plocha pro prst kolečka nastavení vpravo nahoře v herních jednotkách
 * (#228 AC1), zrcadlově k domečku vlevo nahoře.
 */
function gearInFreeArea(area: GameArea): Rect {
  const { sizes, inset } = gearSizingFor(isPhoneMode(area.mode));
  const unitsPerCss = 1 / area.scale;
  const size = sizes.hitSize * unitsPerCss;
  return {
    left: area.width - (inset + sizes.hitSize) * unitsPerCss,
    top: inset * unitsPerCss,
    width: size,
    height: size,
  };
}

/**
 * Co bod (`x`, `y` v herních jednotkách) trefil (#222 AC2): velký obrázek,
 * domeček, kolečko nastavení (#228), hvězdičky, nebo plochu na psaní
 * (všechno ostatní, i políčka a malé obrázky křížovky).
 */
export function touchTargetAt(
  layout: CrosswordScreenLayout,
  area: GameArea,
  x: number,
  y: number,
): CrosswordTouchTarget {
  if (contains(layout.picture, x, y)) {
    return 'picture';
  }
  const slack = TOUCH_SLACK_CSS * layout.unitsPerCssPx;
  const home = homeButtonInFreeArea(area);
  if (
    contains({ left: home.left, top: home.top, width: home.size, height: home.size }, x, y, slack)
  ) {
    return 'home';
  }
  if (contains(gearInFreeArea(area), x, y, slack)) {
    return 'gear';
  }
  const stars = starsRect(layout);
  if (stars !== null && contains(stars, x, y, slack)) {
    return 'stars';
  }
  return 'writing';
}
