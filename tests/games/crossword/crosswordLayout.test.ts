import { describe, expect, it } from 'vitest';

import {
  CROSSWORD_GAME_AREA_FIT,
  layoutCrosswordScreen,
  touchTargetAt,
} from '../../../src/games/crossword/logic/crosswordLayout';
import type {
  CrosswordScreenLayout,
  Rect,
} from '../../../src/games/crossword/logic/crosswordLayout';
import { crosswordsFor } from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordPuzzle } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { settingsGearFor } from '../../../src/shared/logic/settingsGear';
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

/**
 * Testy k #220 AC7 (a AC1 pro tvar křížovky na obrazovce) a #222 AC1, AC2:
 * rozložení Křížovky na iPadu na šířku a na telefonu na šířku i na výšku,
 * ve všech oknech testů rozložení, pro všechny křížovky obou jazyků
 * (#225 AC5: 4 na jazyk, nejširší 6 sloupců, nejužší 5). Pravidla se ověřují v cyklu (jeden test na pravidlo), popis
 * případu je v `expect`:
 * - velký obrázek slova a domeček aspoň 64 × 64 px,
 * - mezi dotykovými plochami aspoň 8 px,
 * - políčka křížovky a malé obrázky v řádcích nejsou ťukací a mají
 *   aspoň 44 px,
 * - nic se nepřekrývá a vše se vejde do okna (aspoň 4 px od okraje),
 * - políčka tvoří mřížku: tajenka leží v jednom sloupci, řádky jdou shora
 *   dolů, malý obrázek je u svého řádku.
 * #222 AC1: nabídka dlaždic zmizela a políčka jsou v každém okně aspoň
 * o 20 % větší než v #220 (dnešní velikosti jsou v `CELL_PX_220`), na
 * telefonu na výšku, kde se to s obrázky řádků do šířky nevejde, aspoň
 * stejně velká jako v #220.
 * #222 AC2: na psaní je celé okno kromě velkého obrázku, domečku
 * a hvězdiček, i přes políčka a malé obrázky.
 *
 * Navržené rozhraní (`src/games/crossword/logic/crosswordLayout.ts`):
 * `layoutCrosswordScreen(area, puzzle)` vrátí `stars` (body a velikost
 * hvězdiček), `cells` (políčka po řádcích, v řádku zleva, jen písmena
 * slova), `rowPictures` (malý obrázek u každého řádku) a `picture` (velký
 * obrázek aktuálního slova, ťukací), vše v herních jednotkách; dlaždice
 * (`tiles`) už nejsou. `touchTargetAt(layout, area, x, y)` řekne, co bod
 * (herní jednotky) trefil: `'picture'`, `'home'`, `'stars'`, nebo
 * `'writing'` (plocha na psaní). Rozložení nezávisí na tom, který řádek
 * je aktuální.
 */

const DEVICE_WINDOWS: readonly TestWindow[] = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

/** Nejmenší políčko a malý obrázek v řádku (CSS px, #220 AC7, #222 AC1). */
const MIN_CELL_SIDE = 44;
const TOLERANCE = 0.01;

/** O kolik větší musí být políčka než v #220 (#222 AC1). */
const CELL_GROWTH = 1.2;

/**
 * Nejmenší strana políčka v CSS px v #220 (s nabídkou dlaždic), změřená
 * z rozložení před #222 pro každé okno a jazyk (nejmenší přes všechny
 * velikosti nabídky). Klíč je „název okna|jazyk“.
 */
const CELL_PX_220: Readonly<Record<string, number>> = {
  'iPad 1180×820|cs': 84,
  'iPad 1180×820|en': 84,
  'iPad 1180×760|cs': 84,
  'iPad 1180×760|en': 84,
  '932×500 těsně nad hranicí|cs': 61,
  '932×500 těsně nad hranicí|en': 61,
  '744×296 nejmenší telefon|cs': 46,
  '744×296 nejmenší telefon|en': 46,
  '800×300 Samsung s Chromem|cs': 47,
  '800×300 Samsung s Chromem|en': 47,
  '844×340 iPhone se Safari|cs': 51,
  '844×340 iPhone se Safari|en': 51,
  '932×430 iPhone Pro Max|cs': 54,
  '932×430 iPhone Pro Max|en': 54,
  '932×499 těsně pod hranicí|cs': 56,
  '932×499 těsně pod hranicí|en': 56,
  '932×499 těsně pod hranicí s výřezem|cs': 56,
  '932×499 těsně pod hranicí s výřezem|en': 56,
  '390×844 iPhone 13–15 (výřez 47, lišta 34)|cs': 49,
  '390×844 iPhone 13–15 (výřez 47, lišta 34)|en': 56,
  '390×664 iPhone v Safari s lištou|cs': 49,
  '390×664 iPhone v Safari s lištou|en': 56,
  '360×780 Samsung s Chromem|cs': 45,
  '360×780 Samsung s Chromem|en': 53,
  '375×667 iPhone SE|cs': 47,
  '375×667 iPhone SE|en': 55,
  '430×932 iPhone Pro Max (výřez 59, lišta 34)|cs': 55,
  '430×932 iPhone Pro Max (výřez 59, lišta 34)|en': 56,
  '360×620 nejmenší telefon na výšku|cs': 45,
  '360×620 nejmenší telefon na výšku|en': 52,
  '499×932 těsně pod hranicí šířky|cs': 56,
  '499×932 těsně pod hranicí šířky|en': 56,
  '375×1180 úzký iPad (Split View)|cs': 47,
  '375×1180 úzký iPad (Split View)|en': 55,
  'iPad na šířku z plochy (stavový řádek 24, lišta 20)|cs': 84,
  'iPad na šířku z plochy (stavový řádek 24, lišta 20)|en': 84,
  'iPhone 430×932 na výšku z plochy (výřez 59, lišta 34)|cs': 55,
  'iPhone 430×932 na výšku z plochy (výřez 59, lišta 34)|en': 56,
  'iPhone 393×852 na výšku z plochy (výřez 59, lišta 34)|cs': 49,
  'iPhone 393×852 na výšku z plochy (výřez 59, lišta 34)|en': 56,
  'iPhone 932×430 na šířku z plochy (výřez 59, lišta 21)|cs': 54,
  'iPhone 932×430 na šířku z plochy (výřez 59, lišta 21)|en': 54,
};

interface Screen {
  readonly label: string;
  readonly window: TestWindow;
  readonly language: string;
  readonly area: GameArea;
  readonly puzzle: CrosswordPuzzle;
  readonly layout: CrosswordScreenLayout;
}

const SCREENS: readonly Screen[] = DEVICE_WINDOWS.flatMap((window) =>
  LANGUAGES.flatMap((language) =>
    crosswordsFor(language).map((puzzle) => {
      const area = gameAreaFor(viewportOf(window), CROSSWORD_GAME_AREA_FIT);
      return {
        label: `${window.name}, ${language} ${puzzle.secretWord.toUpperCase()}`,
        window,
        language,
        area,
        puzzle,
        layout: layoutCrosswordScreen(area, puzzle),
      };
    }),
  ),
);

/**
 * Klíč tabulky `CELL_PX_220`: #220 měřilo křížovku DORT (cs, 6 sloupců)
 * a CAKE (en, 5 sloupců). Křížovky z #225 (taky 5 nebo 6 sloupců a 4
 * řádky) se porovnají se změřenou křížovkou stejné šířky.
 */
function sizeKeyOf(screen: Screen): string {
  const measured = screen.puzzle.columns === 6 ? 'cs' : 'en';
  return `${screen.window.name}|${measured}`;
}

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

/** Kolečko nastavení vpravo nahoře (#228 AC1), na stejném místě jako v ostatních hrách. */
function gearBoxOf(window: TestWindow): Box {
  const gear = settingsGearFor(viewportOf(window));
  return {
    left: window.width - gear.right - gear.hitSize,
    right: window.width - gear.right,
    top: gear.top,
    bottom: gear.top + gear.hitSize,
  };
}

function wordOf(puzzle: CrosswordPuzzle, row: number): string {
  return (puzzle.rows[row]?.letters ?? []).join('');
}

/** Ťukací plochy v CSS px: velký obrázek (dlaždice písmen už nejsou, #222 AC1). */
function controlsOf(screen: Screen): Array<{ name: string; box: Box }> {
  return [{ name: 'velký obrázek', box: cssOf(screen.layout.picture, screen.area) }];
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

/** Hvězdičky v CSS px. */
function starBoxesOf(screen: Screen): Box[] {
  const { layout, area } = screen;
  const size = layout.stars.starSize;
  return layout.stars.stars.map((star) =>
    cssOf({ left: star.x - size / 2, top: star.y - size / 2, width: size, height: size }, area),
  );
}

function sceneOf(screen: Screen): LayoutScene {
  const { window } = screen;
  const stars: LayoutItem[] = starBoxesOf(screen).map((box, index) => ({
    name: `hvězdička ${index + 1}`,
    box,
  }));
  return {
    label: screen.label,
    free: freeAreaOf(window),
    items: [
      { name: 'domeček', reserved: true, box: homeBoxOf(window) },
      // #228 AC1: kolečko nastavení, pod které se nic nekreslí.
      { name: 'kolečko nastavení', reserved: true, box: gearBoxOf(window) },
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

  it('velký obrázek má aspoň 64 × 64 px', () => {
    for (const screen of SCREENS) {
      for (const { name, box } of controlsOf(screen)) {
        const label = `${screen.label}: ${name}`;
        expect(box.right - box.left, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
        expect(box.bottom - box.top, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
      }
    }
  });

  it('domeček má aspoň 64 × 64 px a je aspoň 8 px od velkého obrázku', () => {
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

  it('na obrazovce je 10 hvězdiček a políčko pro každé písmeno', () => {
    for (const screen of SCREENS) {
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
});

describe('#222 AC1: nabídka dlaždic zmizí a křížovka se zvětší', () => {
  it('na obrazovce nejsou žádné dlaždice s písmeny', () => {
    for (const screen of SCREENS) {
      expect('tiles' in screen.layout ? screen.layout.tiles : [], screen.label).toEqual([]);
    }
  });

  it('políčka jsou v každém okně aspoň o 20 % větší než v #220 (na telefonu na výšku aspoň stejná) a aspoň 44 px', () => {
    for (const screen of SCREENS) {
      const before = CELL_PX_220[sizeKeyOf(screen)];
      expect(before, `${screen.label}: velikost z #220 je v tabulce`).toBeDefined();
      // Na telefonu na výšku se +20 % s obrázky řádků vlevo do šířky nevejde
      // (vlastník povolil aspoň stejnou velikost jako v #220).
      const growth = screen.area.mode === 'phonePortrait' ? 1 : CELL_GROWTH;
      const needed = Math.max(MIN_CELL_SIDE, (before ?? Infinity) * growth);
      screen.layout.cells.forEach((row, rowIndex) => {
        row.forEach((cell, cellIndex) => {
          const box = cssOf(cell, screen.area);
          const label = `${screen.label}, ${wordOf(screen.puzzle, rowIndex)} políčko ${cellIndex + 1} (bylo ${before} px)`;
          expect(box.right - box.left, label).toBeGreaterThanOrEqual(needed - TOLERANCE);
          expect(box.bottom - box.top, label).toBeGreaterThanOrEqual(needed - TOLERANCE);
        });
      });
    }
  });

  it('tabulka velikostí z #220 pokrývá každé okno testů rozložení a oba jazyky', () => {
    const keys = SCREENS.map(sizeKeyOf);
    for (const key of keys) {
      expect(Object.keys(CELL_PX_220), key).toContain(key);
    }
  });
});

/** Bod v CSS px přepočtený na herní jednotky plochy. */
function unitsOf(area: GameArea, x: number, y: number) {
  return { x: (x - area.offsetX) / area.scale, y: (y - area.offsetY) / area.scale };
}

function targetAtCss(screen: Screen, x: number, y: number) {
  const point = unitsOf(screen.area, x, y);
  return touchTargetAt(screen.layout, screen.area, point.x, point.y);
}

function centerOf(box: Box) {
  return { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
}

function inside(box: Box, x: number, y: number, grow = 0): boolean {
  return (
    x >= box.left - grow && x <= box.right + grow && y >= box.top - grow && y <= box.bottom + grow
  );
}

/** Obdélník kolem všech hvězdiček. */
function starsBoxOf(screen: Screen): Box {
  const boxes = starBoxesOf(screen);
  return {
    left: Math.min(...boxes.map((box) => box.left)),
    right: Math.max(...boxes.map((box) => box.right)),
    top: Math.min(...boxes.map((box) => box.top)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  };
}

/** Mezi plochami smí být kousek bez pravidla (okraj kolem obrázku, domečku a hvězdiček). */
const EDGE_SLACK = MIN_TAP_GAP;
/** Krok mřížky bodů, kterými se zkouší plocha na psaní (CSS px). */
const SAMPLE_STEP = 12;

describe('#222 AC2: dítě píše kamkoli kromě velkého obrázku, domečku, kolečka (#228) a hvězdiček', () => {
  it('střed kolečka nastavení není plocha na psaní (#228 AC1)', () => {
    for (const screen of SCREENS) {
      const gear = centerOf(gearBoxOf(screen.window));
      expect(targetAtCss(screen, gear.x, gear.y), screen.label).toBe('gear');
    }
  });

  it('střed velkého obrázku je obrázek, střed domečku domeček a každá hvězdička hvězdičky', () => {
    for (const screen of SCREENS) {
      const picture = centerOf(cssOf(screen.layout.picture, screen.area));
      expect(targetAtCss(screen, picture.x, picture.y), `${screen.label}: obrázek`).toBe('picture');
      const home = centerOf(homeBoxOf(screen.window));
      expect(targetAtCss(screen, home.x, home.y), `${screen.label}: domeček`).toBe('home');
      starBoxesOf(screen).forEach((box, index) => {
        const star = centerOf(box);
        expect(targetAtCss(screen, star.x, star.y), `${screen.label}: hvězdička ${index + 1}`).toBe(
          'stars',
        );
      });
    }
  });

  it('na políčkách i malých obrázcích křížovky se píše', () => {
    for (const screen of SCREENS) {
      for (const { name, box } of gridItemsOf(screen)) {
        const center = centerOf(box);
        expect(targetAtCss(screen, center.x, center.y), `${screen.label}: ${name}`).toBe('writing');
      }
    }
  });

  it('všude jinde ve volné ploše okna se píše (mřížka bodů po 12 px)', () => {
    for (const screen of SCREENS) {
      const free = freeAreaOf(screen.window);
      const picture = cssOf(screen.layout.picture, screen.area);
      const home = homeBoxOf(screen.window);
      const gear = gearBoxOf(screen.window);
      const stars = starsBoxOf(screen);
      for (let y = free.top + 1; y < free.bottom; y += SAMPLE_STEP) {
        for (let x = free.left + 1; x < free.right; x += SAMPLE_STEP) {
          const excluded =
            inside(picture, x, y, EDGE_SLACK) ||
            inside(home, x, y, EDGE_SLACK) ||
            inside(gear, x, y, EDGE_SLACK) ||
            inside(stars, x, y, EDGE_SLACK);
          if (!excluded) {
            expect(
              targetAtCss(screen, x, y),
              `${screen.label}: bod ${Math.round(x)}, ${Math.round(y)}`,
            ).toBe('writing');
          }
        }
      }
    }
  });
});
