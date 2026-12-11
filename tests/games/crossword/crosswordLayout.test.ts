import { describe, expect, it } from 'vitest';

import {
  CROSSWORD_GAME_AREA_FIT,
  layoutCrosswordScreen,
} from '../../../src/games/crossword/logic/crosswordLayout';
import type {
  CrosswordScreenLayout,
  Rect,
} from '../../../src/games/crossword/logic/crosswordLayout';
import { crosswordFor, offerFor } from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordPuzzle } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import {
  HOME_SCREEN_WINDOWS,
  LAYOUT_RULES,
  MIN_TAP_GAP,
  MIN_TAP_SIDE,
} from '../../shared/layoutRules';
import type { LayoutItem, LayoutScene } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  freeAreaOf,
  gapBetween,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';
import { seededRandom } from './crosswordFakes';

/**
 * Testy k #220 AC7 (a AC1 pro tvar křížovky na obrazovce): rozložení
 * Křížovky na iPadu na šířku a na telefonu na šířku i na výšku, ve všech
 * oknech testů rozložení, pro obě křížovky (cs 6 sloupců, en 5 sloupců)
 * a každý počet dlaždic, který se v nich vyskytne (4–6). Pravidla se
 * ověřují v cyklu (jeden test na pravidlo), popis případu je v `expect`:
 * - dlaždice písmen, velký obrázek slova a domeček aspoň 64 × 64 px,
 * - mezi dotykovými plochami aspoň 8 px,
 * - políčka křížovky a malé obrázky v řádcích nejsou dotykové a mají
 *   aspoň 44 px,
 * - nic se nepřekrývá a vše se vejde do okna (aspoň 4 px od okraje),
 * - políčka tvoří mřížku: tajenka leží v jednom sloupci, řádky jdou shora
 *   dolů, malý obrázek je u svého řádku.
 *
 * Navržené rozhraní (`src/games/crossword/logic/crosswordLayout.ts`):
 * `layoutCrosswordScreen(area, puzzle, tileCount)` vrátí `stars` (body
 * a velikost hvězdiček), `cells` (políčka po řádcích, v řádku zleva, jen
 * písmena slova), `rowPictures` (malý obrázek u každého řádku),
 * `picture` (velký obrázek aktuálního slova, ťukací) a `tiles`
 * (`tileCount` ťukacích ploch dlaždic zleva), vše v herních jednotkách.
 * Rozložení nezávisí na tom, který řádek je aktuální.
 */

const DEVICE_WINDOWS: readonly TestWindow[] = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

/** Nejmenší políčko a malý obrázek v řádku (CSS px, AC7). */
const MIN_CELL_SIDE = 44;
const TOLERANCE = 0.01;

interface Screen {
  readonly label: string;
  readonly window: TestWindow;
  readonly area: GameArea;
  readonly puzzle: CrosswordPuzzle;
  readonly tileCount: number;
  readonly layout: CrosswordScreenLayout;
}

/** Počty dlaždic, které se v křížovce jazyka vyskytnou (podle nabídek řádků). */
function tileCountsOf(puzzle: CrosswordPuzzle): number[] {
  const counts = puzzle.rows.map((_, row) => offerFor(puzzle, row, seededRandom(1)).length);
  return [...new Set(counts)].sort();
}

const SCREENS: readonly Screen[] = DEVICE_WINDOWS.flatMap((window) =>
  LANGUAGES.flatMap((language) => {
    const puzzle = crosswordFor(language);
    const area = gameAreaFor(viewportOf(window), CROSSWORD_GAME_AREA_FIT);
    return tileCountsOf(puzzle).map((tileCount) => ({
      label: `${window.name}, ${language}, ${tileCount} dlaždic`,
      window,
      area,
      puzzle,
      tileCount,
      layout: layoutCrosswordScreen(area, puzzle, tileCount),
    }));
  }),
);

function cssOf(rect: Rect, area: GameArea): Box {
  return {
    left: area.offsetX + rect.left * area.scale,
    right: area.offsetX + (rect.left + rect.width) * area.scale,
    top: area.offsetY + rect.top * area.scale,
    bottom: area.offsetY + (rect.top + rect.height) * area.scale,
  };
}

function homeBoxOf(window: TestWindow): Box {
  const home = homeButtonFor(viewportOf(window));
  return {
    left: home.left,
    right: home.left + home.hitSize,
    top: home.top,
    bottom: home.top + home.hitSize,
  };
}

function wordOf(puzzle: CrosswordPuzzle, row: number): string {
  return (puzzle.rows[row]?.letters ?? []).join('');
}

/** Ťukací plochy v CSS px: dlaždice písmen a velký obrázek. */
function controlsOf(screen: Screen): Array<{ name: string; box: Box }> {
  return [
    ...screen.layout.tiles.map((tile, index) => ({
      name: `dlaždice ${index + 1}`,
      box: cssOf(tile, screen.area),
    })),
    { name: 'velký obrázek', box: cssOf(screen.layout.picture, screen.area) },
  ];
}

/** Políčka a malé obrázky v CSS px (nejsou dotykové). */
function gridItemsOf(screen: Screen): Array<{ name: string; box: Box }> {
  const { layout, area, puzzle } = screen;
  return [
    ...layout.cells.flatMap((row, rowIndex) =>
      row.map((cell, cellIndex) => ({
        name: `políčko ${cellIndex + 1} v ${wordOf(puzzle, rowIndex)}`,
        box: cssOf(cell, area),
      })),
    ),
    ...layout.rowPictures.map((picture, rowIndex) => ({
      name: `malý obrázek ${wordOf(puzzle, rowIndex)}`,
      box: cssOf(picture, area),
    })),
  ];
}

function sceneOf(screen: Screen): LayoutScene {
  const { layout, area, window } = screen;
  const size = layout.stars.starSize;
  const stars: LayoutItem[] = layout.stars.stars.map((star, index) => ({
    name: `hvězdička ${index + 1}`,
    box: cssOf(
      { left: star.x - size / 2, top: star.y - size / 2, width: size, height: size },
      area,
    ),
  }));
  return {
    label: screen.label,
    free: freeAreaOf(window),
    items: [
      { name: 'domeček', reserved: true, box: homeBoxOf(window) },
      ...stars,
      ...gridItemsOf(screen),
      ...controlsOf(screen).map((control): LayoutItem => ({ ...control, tappable: true })),
    ],
  };
}

const SCENES = SCREENS.map(sceneOf);

describe('#220 AC7: rozložení dodrží společná pravidla v každém okně', () => {
  for (const [name, rule] of Object.entries(LAYOUT_RULES)) {
    it(name, () => {
      for (const scene of SCENES) {
        expect(rule(scene), scene.label).toEqual([]);
      }
    });
  }

  it('dlaždice písmen a velký obrázek mají aspoň 64 × 64 px', () => {
    for (const screen of SCREENS) {
      for (const { name, box } of controlsOf(screen)) {
        const label = `${screen.label}: ${name}`;
        expect(box.right - box.left, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
        expect(box.bottom - box.top, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
      }
    }
  });

  it('domeček má aspoň 64 × 64 px a je aspoň 8 px od každé dlaždice i velkého obrázku', () => {
    for (const screen of SCREENS) {
      const home = homeBoxOf(screen.window);
      expect(home.right - home.left, screen.label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
      expect(home.bottom - home.top, screen.label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
      for (const { name, box } of controlsOf(screen)) {
        expect(gapBetween(home, box), `${screen.label}: domeček a ${name}`).toBeGreaterThanOrEqual(
          MIN_TAP_GAP - TOLERANCE,
        );
      }
    }
  });

  it('políčka křížovky a malé obrázky v řádcích mají aspoň 44 × 44 px', () => {
    for (const screen of SCREENS) {
      for (const { name, box } of gridItemsOf(screen)) {
        const label = `${screen.label}: ${name}`;
        expect(box.right - box.left, label).toBeGreaterThanOrEqual(MIN_CELL_SIDE - TOLERANCE);
        expect(box.bottom - box.top, label).toBeGreaterThanOrEqual(MIN_CELL_SIDE - TOLERANCE);
      }
    }
  });

  it('na obrazovce je tolik dlaždic, kolik má nabídka, 10 hvězdiček a políčko pro každé písmeno', () => {
    for (const screen of SCREENS) {
      expect(screen.layout.tiles, screen.label).toHaveLength(screen.tileCount);
      expect(screen.layout.stars.stars, screen.label).toHaveLength(10);
      expect(
        screen.layout.cells.map((row) => row.length),
        screen.label,
      ).toEqual(screen.puzzle.rows.map((row) => row.letters.length));
      expect(screen.layout.rowPictures, screen.label).toHaveLength(screen.puzzle.rows.length);
    }
  });

  it('zkouší se iPad, telefon na šířku i na výšku', () => {
    const modes = new Set(SCREENS.map((screen) => screen.area.mode));
    expect([...modes].sort()).toEqual(['phoneLandscape', 'phonePortrait', 'tablet']);
  });
});

describe('#220 AC1: křížovka na obrazovce tvoří mřížku', () => {
  it('políčka ve stejném sloupci křížovky leží pod sebou (tajenka je v jednom sloupci)', () => {
    for (const screen of SCREENS) {
      const columns = new Map<number, Box[]>();
      screen.puzzle.rows.forEach((row, rowIndex) => {
        screen.layout.cells[rowIndex]?.forEach((cell, cellIndex) => {
          const column = row.startColumn + cellIndex;
          columns.set(column, [...(columns.get(column) ?? []), cssOf(cell, screen.area)]);
        });
      });
      for (const [column, boxes] of columns) {
        const label = `${screen.label}, sloupec ${column + 1}`;
        for (const box of boxes) {
          expect(box.left, label).toBeCloseTo(boxes[0]?.left ?? 0, 1);
          expect(box.right, label).toBeCloseTo(boxes[0]?.right ?? 0, 1);
        }
      }
      expect(columns.get(screen.puzzle.secretColumn), `${screen.label}: tajenka`).toHaveLength(
        screen.puzzle.rows.length,
      );
    }
  });

  it('sloupce jdou zleva doprava a řádky shora dolů, v řádku jsou políčka ve stejné výšce', () => {
    for (const screen of SCREENS) {
      const rowTops = screen.layout.cells.map((row) => cssOf(row[0] as Rect, screen.area).top);
      for (let row = 1; row < rowTops.length; row += 1) {
        expect(rowTops[row] ?? 0, `${screen.label}, řádek ${row + 1}`).toBeGreaterThan(
          rowTops[row - 1] ?? 0,
        );
      }
      screen.layout.cells.forEach((row, rowIndex) => {
        const boxes = row.map((cell) => cssOf(cell, screen.area));
        boxes.forEach((box, index) => {
          const label = `${screen.label}, ${wordOf(screen.puzzle, rowIndex)} políčko ${index + 1}`;
          expect(box.top, label).toBeCloseTo(boxes[0]?.top ?? 0, 1);
          if (index > 0) {
            expect(box.left, label).toBeGreaterThan(boxes[index - 1]?.left ?? 0);
          }
        });
      });
    }
  });

  it('malý obrázek leží u svého řádku (ve stejné výšce)', () => {
    for (const screen of SCREENS) {
      screen.layout.rowPictures.forEach((picture, rowIndex) => {
        const box = cssOf(picture, screen.area);
        const cells = (screen.layout.cells[rowIndex] ?? []).map((cell) => cssOf(cell, screen.area));
        const top = Math.min(...cells.map((cell) => cell.top));
        const bottom = Math.max(...cells.map((cell) => cell.bottom));
        const middle = (box.top + box.bottom) / 2;
        const label = `${screen.label}, obrázek ${wordOf(screen.puzzle, rowIndex)}`;
        expect(middle, label).toBeGreaterThanOrEqual(top - TOLERANCE);
        expect(middle, label).toBeLessThanOrEqual(bottom + TOLERANCE);
      });
    }
  });

  it('nabídka písmen je pod křížovkou', () => {
    for (const screen of SCREENS) {
      const gridBottom = Math.max(...gridItemsOf(screen).map((item) => item.box.bottom));
      screen.layout.tiles.forEach((tile, index) => {
        expect(
          cssOf(tile, screen.area).top,
          `${screen.label}, dlaždice ${index + 1}`,
        ).toBeGreaterThanOrEqual(gridBottom - TOLERANCE);
      });
    }
  });
});
