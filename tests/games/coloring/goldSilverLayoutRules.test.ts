import { describe, expect, it } from 'vitest';

import { touchTargetAt } from '../../../src/games/coloring/logic/coloringLayout';
import type { LayoutRect } from '../../../src/games/coloring/logic/coloringLayout';
import { MIN_TAP_GAP } from '../../shared/layoutRules';
import { heightOf, widthOf } from '../../shared/viewportFixtures';
import type { Box } from '../../shared/viewportFixtures';
import {
  COLORING_WINDOWS,
  PLANNED_TOOLS,
  coloringCase,
  coloringCases,
} from './coloringLayoutScenes';
import type { ColoringCase } from './coloringLayoutScenes';
import { LAYOUT_BEFORE_219 } from './layoutBefore219Fixture';
import type { EdgesBefore219, LayoutBefore219 } from './layoutBefore219Fixture';

/**
 * Testy rozložení k #219 AC3 (krok barev se 14 barvami): tělo kroku barev
 * je ve všech oknech 4 × 4, plochy barev stejně velké jako dnes (76 px na
 * iPadu, 64 px na telefonu) s mezerami 8 px, na iPadu a na výšku zůstávají
 * nástroje na dnešních místech v panelu, na telefonu na šířku se
 * přeskládají ze 3 do 4 sloupců po řádcích zleva, prázdné 15. a 16. místo
 * nic nevybere a úchyt, rychlé přepínání a plocha obrázku se nemění.
 *
 * Každé pravidlo je jeden test, který v cyklu projde všechna okna
 * z `coloringLayoutScenes.ts`; případ je popsaný ve zprávě `expect`. Dnešní
 * míry jsou pevně v `layoutBefore219Fixture.ts` (změřené před úkolem).
 *
 * Další části AC3 hlídají upravené testy: krok barev má 15 ploch a krok
 * nástrojů nejvýš 14, panel má v obou krocích stejný rozměr a rozměry
 * panelu (`panelStepsLayoutRules.test.ts`), panel je aspoň 4 px od okraje
 * a tělo 4 × 4 (`thinnestLineSizeLayoutRules.test.ts`), 64 px a 8 px mezi
 * všemi plochami kroku (`coloringLayoutRules.test.ts`).
 *
 * „Na dnešních místech“ je místo nástroje v panelu (posun od prvního
 * tlačítka tloušťky). Panel je o řadu barev vyšší, na výšku i na iPadu
 * se proto posune celý panel, nástroje v něm ne.
 *
 * Navržené rozhraní: žádné nové, `ColoringLayout.paletteColors` má
 * 14 míst a `touchTargetAt` vrací `{ kind: 'color', index }` pro 0 až 13.
 */

/** Tolerance na zaokrouhlení (pevné míry jsou na tisíciny px). */
const TOLERANCE = 0.002;

/** Tělo kroku barev: 4 sloupce a 4 řady (#219 AC3). */
const BODY_COLUMNS = 4;
const BODY_ROWS = 4;

let cached: ColoringCase[] | undefined;

function cases(): ColoringCase[] {
  cached ??= coloringCases();
  return cached;
}

function casesIn(panel: ColoringCase['panel']): ColoringCase[] {
  return cases().filter((testCase) => testCase.panel === panel);
}

function before(testCase: ColoringCase): LayoutBefore219 {
  const today = LAYOUT_BEFORE_219[testCase.window.name];
  if (today === undefined) {
    throw new Error(`${testCase.window.name}: okno chybí v pevných mírách před #219`);
  }
  return today;
}

function edgesOf(box: Box): EdgesBefore219 {
  return [box.left, box.top, box.right, box.bottom];
}

function expectSameEdges(actual: Box, expected: EdgesBefore219, what: string): void {
  edgesOf(actual).forEach((value, index) => {
    const edge = ['levý', 'horní', 'pravý', 'spodní'][index] ?? '?';
    expect(
      Math.abs(value - (expected[index] ?? Number.NaN)),
      `${what}: ${edge} okraj ${value} místo ${String(expected[index])} px`,
    ).toBeLessThanOrEqual(TOLERANCE);
  });
}

/** Různé hodnoty zaokrouhlené na setiny, vzestupně. */
function distinct(values: readonly number[]): number[] {
  return [...new Set(values.map((value) => Math.round(value * 100) / 100))].sort((a, b) => a - b);
}

function center(rect: LayoutRect): { x: number; y: number } {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

describe('#219 AC3: tělo kroku barev 4 × 4 se stejně velkými plochami', () => {
  it('ve všech oknech jsou barvy kroku barev ve 4 sloupcích a 4 řadách, po řádcích zleva', () => {
    for (const testCase of casesIn('colors')) {
      const { colors, scene } = testCase;
      const columns = distinct(colors.map((box) => box.left));
      const rows = distinct(colors.map((box) => box.top));
      expect(columns.length, `${scene.label}: sloupců`).toBe(BODY_COLUMNS);
      expect(rows.length, `${scene.label}: řad`).toBe(BODY_ROWS);
      colors.forEach((box, index) => {
        const what = `${scene.label}: barva ${index + 1}`;
        expect(Math.round(box.left * 100) / 100, `${what}, sloupec`).toBe(
          columns[index % BODY_COLUMNS],
        );
        expect(Math.round(box.top * 100) / 100, `${what}, řada`).toBe(
          rows[Math.floor(index / BODY_COLUMNS)],
        );
      });
    }
  });

  it('plochy barev jsou stejně velké jako dnes: 76 px na iPadu, 64 px na telefonu', () => {
    for (const testCase of casesIn('colors')) {
      const today = before(testCase);
      const expected = today.mode === 'tablet' ? 76 : 64;
      expect(today.colorSide, `${testCase.scene.label}: kontrola pevné míry`).toBe(expected);
      testCase.colors.forEach((box, index) => {
        const what = `${testCase.scene.label}: barva ${index + 1}`;
        expect(
          Math.abs(widthOf(box) - expected),
          `${what}, šířka ${widthOf(box)}`,
        ).toBeLessThanOrEqual(TOLERANCE);
        expect(
          Math.abs(heightOf(box) - expected),
          `${what}, výška ${heightOf(box)}`,
        ).toBeLessThanOrEqual(TOLERANCE);
      });
    }
  });

  it('mezi sousedními barvami v řadě i ve sloupci je přesně 8 px', () => {
    for (const testCase of casesIn('colors')) {
      const { colors, scene } = testCase;
      colors.forEach((box, index) => {
        const right = index % BODY_COLUMNS < BODY_COLUMNS - 1 ? colors[index + 1] : undefined;
        const below = colors[index + BODY_COLUMNS];
        if (right !== undefined) {
          expect(
            Math.abs(right.left - box.right - MIN_TAP_GAP),
            `${scene.label}: mezera mezi barvou ${index + 1} a ${index + 2} je ${right.left - box.right} px`,
          ).toBeLessThanOrEqual(TOLERANCE);
        }
        if (below !== undefined) {
          expect(
            Math.abs(below.top - box.bottom - MIN_TAP_GAP),
            `${scene.label}: mezera pod barvou ${index + 1} je ${below.top - box.bottom} px`,
          ).toBeLessThanOrEqual(TOLERANCE);
        }
      });
    }
  });
});

describe('#219 AC3: nástroje v kroku nástrojů', () => {
  it('na iPadu a na výšku jsou nástroje v panelu na dnešních místech', () => {
    const kept = casesIn('tools').filter((testCase) => before(testCase).mode !== 'phoneLandscape');
    expect(kept.length, 'okna iPadu a na výšku').toBeGreaterThan(0);
    for (const testCase of kept) {
      const header = testCase.sizeButtons[0];
      expect(header, `${testCase.scene.label}: nejtenčí tlačítko`).toBeDefined();
      if (header === undefined) {
        continue;
      }
      const offsets = testCase.tools.map((box) => [box.left - header.left, box.top - header.top]);
      before(testCase).toolOffsets.forEach(([left, top], index) => {
        const [actualLeft, actualTop] = offsets[index] ?? [Number.NaN, Number.NaN];
        const what = `${testCase.scene.label}: nástroj ${index + 1} posunutý o ${String(actualLeft)}, ${String(actualTop)} místo ${left}, ${top} px`;
        expect(Math.abs((actualLeft ?? Number.NaN) - left), what).toBeLessThanOrEqual(TOLERANCE);
        expect(Math.abs((actualTop ?? Number.NaN) - top), what).toBeLessThanOrEqual(TOLERANCE);
      });
    }
  });

  it('na telefonu na šířku je 10 nástrojů ve 4 sloupcích po řádcích zleva ve stejném pořadí', () => {
    const phones = casesIn('tools').filter(
      (testCase) => before(testCase).mode === 'phoneLandscape',
    );
    expect(phones.length, 'telefony na šířku').toBeGreaterThan(0);
    for (const testCase of phones) {
      const { tools, scene } = testCase;
      expect(tools.length, `${scene.label}: nástrojů`).toBe(PLANNED_TOOLS);
      const columns = distinct(tools.map((box) => box.left));
      const rows = distinct(tools.map((box) => box.top));
      expect(columns.length, `${scene.label}: sloupců nástrojů`).toBe(BODY_COLUMNS);
      expect(rows.length, `${scene.label}: řad nástrojů`).toBe(
        Math.ceil(PLANNED_TOOLS / BODY_COLUMNS),
      );
      tools.forEach((box, index) => {
        const what = `${scene.label}: nástroj ${index + 1}`;
        expect(
          Math.round(box.left * 100) / 100,
          `${what} ve sloupci ${(index % BODY_COLUMNS) + 1}`,
        ).toBe(columns[index % BODY_COLUMNS]);
        expect(
          Math.round(box.top * 100) / 100,
          `${what} v řadě ${Math.floor(index / BODY_COLUMNS) + 1}`,
        ).toBe(rows[Math.floor(index / BODY_COLUMNS)]);
      });
    }
  });

  it('na telefonu na šířku leží nástroje na místech prvních barev kroku barev', () => {
    for (const window of COLORING_WINDOWS) {
      const tools = coloringCase(window, 'tools');
      if (before(tools).mode !== 'phoneLandscape') {
        continue;
      }
      const colors = coloringCase(window, 'colors');
      tools.tools.forEach((box, index) => {
        expect(box, `${window.name}: nástroj ${index + 1} na místě barvy ${index + 1}`).toEqual(
          colors.colors[index],
        );
      });
    }
  });
});

describe('#219 AC3: prázdné 15. a 16. místo kroku barev', () => {
  it('ťuknutí na prázdné 15. a 16. místo nic nevybere a nic nenamaluje', () => {
    for (const testCase of casesIn('colors')) {
      const { layout, scene } = testCase;
      const lastRow = layout.paletteColors[12];
      expect(lastRow, `${scene.label}: 13. barva`).toBeDefined();
      if (lastRow === undefined) {
        continue;
      }
      for (const column of [2, 3]) {
        const above = layout.paletteColors[column];
        if (above === undefined) {
          throw new Error(`${scene.label}: chybí barva ${column + 1}`);
        }
        const empty: LayoutRect = { ...above, top: lastRow.top };
        const { x, y } = center(empty);
        expect(
          touchTargetAt(layout, 'colors', x, y),
          `${scene.label}: ${column === 2 ? '15.' : '16.'} místo`,
        ).toEqual({ kind: 'panel' });
      }
    }
  });

  it('ťuknutí na zlatou (13.) a stříbrnou (14.) vybere barvu na tom místě', () => {
    for (const testCase of casesIn('colors')) {
      const { layout, scene } = testCase;
      for (const index of [12, 13]) {
        const slot = layout.paletteColors[index];
        expect(slot, `${scene.label}: místo ${index + 1}`).toBeDefined();
        if (slot === undefined) {
          continue;
        }
        const { x, y } = center(slot);
        expect(touchTargetAt(layout, 'colors', x, y), `${scene.label}: místo ${index + 1}`).toEqual(
          {
            kind: 'color',
            index,
          },
        );
      }
    }
  });
});

describe('#219 AC3: úchyt, rychlé přepínání a plocha obrázku se nemění', () => {
  it('úchyt je ve všech oknech na dnešním místě a stejně velký', () => {
    for (const testCase of cases()) {
      expectSameEdges(testCase.handle, before(testCase).handle, `${testCase.scene.label}: úchyt`);
    }
  });

  it('kreslicí nástroj a guma v pruhu jsou ve všech oknech na dnešním místě a stejně velké', () => {
    for (const testCase of cases()) {
      const today = before(testCase).quickTools;
      expect(testCase.quickTools.length, `${testCase.scene.label}: tlačítek`).toBe(today.length);
      testCase.quickTools.forEach((box, index) => {
        expectSameEdges(
          box,
          today[index] ?? [Number.NaN, Number.NaN, Number.NaN, Number.NaN],
          `${testCase.scene.label}: ${index === 0 ? 'kreslicí nástroj' : 'guma'}`,
        );
      });
    }
  });

  it('plocha obrázku je ve všech oknech na dnešním místě a stejně velká', () => {
    for (const testCase of cases()) {
      expectSameEdges(
        testCase.picture,
        before(testCase).picture,
        `${testCase.scene.label}: obrázek`,
      );
    }
  });
});
