import { describe, expect, it } from 'vitest';

import { COLOR_TOOLS } from './toolColorsHelpers';
import {
  ALL_COLOR_COUNT,
  BRUSH_COLOR_COUNT,
  BRUSH_SET,
  GOLD,
  MAX_COLOR_COUNT,
  NEW_COLOR_COUNT,
  PLACE_NAMES,
  SILVER,
  TABLE_PLACES,
  TOOL_SETS,
  allTableHexes,
  contrastRatio,
  deltaE76,
  newColors,
} from './toolColorSetsHelpers';
import { TOOL_NAMES } from './lineSizeHelpers';

/**
 * Testy k #116 AC2: pravidla nad tabulkou sad barev ze zadání (opsanou
 * v `toolColorSetsHelpers.ts`). ΔE76 se počítá v CIELAB z sRGB s bílým
 * bodem D65, kontrast podle WCAG 2 (relativní jas), obojí pomůckou
 * v testech bez nové závislosti. Že hra ukazuje přesně tyto sady, hlídá
 * `toolColorSets.test.ts` (AC1).
 *
 * Kontrola pomůcky: dnešní nejpodobnější dvojice štětce, hnědá a tělová,
 * má podle zadání ΔE76 21,1.
 *
 * Upraveno k #219: pravidla platí pro místa 1 až 12 tabulky z #116. Zlatá
 * a stříbrná na 13. a 14. místě jsou od #219 u všech nástrojů stejné
 * (odstíny z třpytek) a pravidla #116 AC2 pro ně zadání nežádá (stříbrná
 * a šedá mají ΔE76 asi 19). Že v kroku barev nejsou dvě stejné barvy,
 * hlídá `goldSilver.test.ts`.
 */

/** Nejmenší rozdíl dvou barev v jedné sadě (AC2 a). */
const MIN_SET_DELTA = 21;

/** Nejmenší kontrast nové barvy proti bílé (AC2 c). */
const MIN_WHITE_CONTRAST = 2.3;

/** Nejmenší rozdíl nové barvy od štětce na stejném místě a od jiné nové barvy (AC2 d). */
const MIN_NEW_DELTA = 10;

/** Nejméně vlastních barev každého nástroje kromě štětce (AC2 d). */
const MIN_OWN_COLORS = 4;

const WHITE = '#FFFFFF';

const BROWN_PLACE = 6;
const SKIN_PLACE = 9;

function placeName(place: number): string {
  return `místo ${place + 1} (${PLACE_NAMES[place] ?? '?'})`;
}

describe('#116 AC2: tabulka sad barev splňuje pravidla zadání', () => {
  it('kontrola pomůcky: hnědá a tělová štětce se liší o ΔE76 21,1 a barvy se samy od sebe neliší', () => {
    const delta = deltaE76(BRUSH_SET[BROWN_PLACE] ?? '', BRUSH_SET[SKIN_PLACE] ?? '');
    expect(delta, 'hnědá a tělová').toBeCloseTo(21.1, 1);
    expect(deltaE76('#123456', '#123456'), 'stejná barva').toBe(0);
    expect(contrastRatio(WHITE, '#000000'), 'černá proti bílé').toBeCloseTo(21, 5);
    expect(contrastRatio(WHITE, WHITE), 'bílá proti bílé').toBe(1);
  });

  // Upraveno k #219: zlatá a stříbrná jsou u všech nástrojů, mezi nové barvy tabulky nepatří.
  it('tabulka má na místech 1 až 12 12 barev štětce a 32 nových, se zlatou a stříbrnou dohromady 46 barev', () => {
    expect(new Set(BRUSH_SET).size, 'barvy štětce').toBe(BRUSH_COLOR_COUNT);
    expect(new Set(newColors().map((color) => color.hex)).size, 'nové barvy').toBe(NEW_COLOR_COUNT);
    expect(newColors().length, 'každá nová barva je v tabulce jen jednou').toBe(NEW_COLOR_COUNT);
    expect(allTableHexes().length, 'všechny barvy').toBe(ALL_COLOR_COUNT);
    for (const hex of allTableHexes()) {
      expect(hex, 'platný odstín #RRGGBB').toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('a) každá sada má na místech 1 až 12 různé barvy a každé dvě se liší aspoň o ΔE76 21', () => {
    for (const tool of COLOR_TOOLS) {
      const set = TOOL_SETS[tool].slice(0, TABLE_PLACES);
      expect(set.length, `${TOOL_NAMES[tool]}: počet barev`).toBe(TABLE_PLACES);
      expect(new Set(set).size, `${TOOL_NAMES[tool]}: různé barvy`).toBe(TABLE_PLACES);
      for (let first = 0; first < set.length; first += 1) {
        for (let second = first + 1; second < set.length; second += 1) {
          const delta = deltaE76(set[first] ?? '', set[second] ?? '');
          expect(
            delta,
            `${TOOL_NAMES[tool]}: ${placeName(first)} ${set[first]} a ${placeName(second)} ${set[second]}`,
          ).toBeGreaterThanOrEqual(MIN_SET_DELTA);
        }
      }
    }
  });

  it('b) barva na místě k je ze všech 12 barev štětce nejblíž barvě štětce na místě k', () => {
    for (const tool of COLOR_TOOLS) {
      TOOL_SETS[tool].slice(0, TABLE_PLACES).forEach((hex, place) => {
        const own = deltaE76(hex, BRUSH_SET[place] ?? '');
        BRUSH_SET.forEach((brushHex, brushPlace) => {
          if (brushPlace === place) {
            return;
          }
          expect(
            deltaE76(hex, brushHex),
            `${TOOL_NAMES[tool]}, ${placeName(place)} ${hex}: štětec ${placeName(brushPlace)} ${brushHex} je dál než ${BRUSH_SET[place]} (${own.toFixed(2)})`,
          ).toBeGreaterThan(own);
        });
      });
    }
  });

  it('c) každá nová barva má proti bílé kontrast aspoň 2,3 : 1', () => {
    for (const color of newColors()) {
      expect(
        contrastRatio(color.hex, WHITE),
        `${TOOL_NAMES[color.tool]}, ${placeName(color.place)} ${color.hex}`,
      ).toBeGreaterThanOrEqual(MIN_WHITE_CONTRAST);
    }
  });

  // Upraveno k #219 AC1: za 12 barvami štětce je zlatá a stříbrná.
  it('c) barvy štětce zůstávají, jak jsou, a za nimi je zlatá a stříbrná', () => {
    expect(TOOL_SETS.brush).toEqual([
      '#FF3B30',
      '#FF9500',
      '#FFCC00',
      '#34C759',
      '#007AFF',
      '#AF52DE',
      '#A2845E',
      '#2C2C2E',
      '#F75A9C',
      '#DE9670',
      '#8E8E93',
      '#44B6EC',
      '#C9A227',
      '#8D9FC3',
    ]);
  });

  it('d) nová barva se od barvy štětce na stejném místě liší aspoň o ΔE76 10', () => {
    for (const color of newColors()) {
      const brushHex = BRUSH_SET[color.place] ?? '';
      expect(
        deltaE76(color.hex, brushHex),
        `${TOOL_NAMES[color.tool]}, ${placeName(color.place)} ${color.hex} proti ${brushHex}`,
      ).toBeGreaterThanOrEqual(MIN_NEW_DELTA);
    }
  });

  it('d) každé dvě nové barvy se liší aspoň o ΔE76 10', () => {
    const colors = newColors();
    for (let first = 0; first < colors.length; first += 1) {
      for (let second = first + 1; second < colors.length; second += 1) {
        const a = colors[first];
        const b = colors[second];
        if (a === undefined || b === undefined) {
          continue;
        }
        expect(
          deltaE76(a.hex, b.hex),
          `${TOOL_NAMES[a.tool]} ${placeName(a.place)} ${a.hex} a ${TOOL_NAMES[b.tool]} ${placeName(b.place)} ${b.hex}`,
        ).toBeGreaterThanOrEqual(MIN_NEW_DELTA);
      }
    }
  });

  // Upraveno k #219 AC1: třpytky daly zlatou a stříbrnou všem nástrojům
  // a na jejich místa dostaly žlutou a šedou štětce, vlastní barvy mají
  // tři (fialová, bronzová, růžová). Zadání #219 to vědomě mění.
  it('d) každý nástroj kromě štětce a třpytek má aspoň 4 vlastní barvy, třpytky 3', () => {
    for (const tool of COLOR_TOOLS) {
      if (tool === 'brush') {
        continue;
      }
      const own = newColors().filter((color) => color.tool === tool).length;
      if (tool === 'glitter') {
        expect(own, TOOL_NAMES[tool]).toBe(3);
        continue;
      }
      expect(own, TOOL_NAMES[tool]).toBeGreaterThanOrEqual(MIN_OWN_COLORS);
    }
  });

  it('d) všech barev je nejvýš 64', () => {
    expect(allTableHexes().length).toBeLessThanOrEqual(MAX_COLOR_COUNT);
  });
});

/**
 * Pojistka k #219: zlatá a stříbrná nejsou v pravidlech #116 AC2, dnes se
 * od nejbližší barvy sady (stříbrná #8D9FC3 od šedé #8E8E93) liší o ΔE76
 * 18,98. Rozdíl se nesmí dál zmenšit, aby je dítě v kroku barev rozeznalo.
 */
const MIN_METAL_DELTA = 18.9;

describe('#219 AC1: zlatá a stříbrná se liší od ostatních barev sady', () => {
  it('zlatá a stříbrná se od každé jiné barvy sady každého nástroje liší aspoň o ΔE76 18,9', () => {
    for (const tool of COLOR_TOOLS) {
      const set = TOOL_SETS[tool];
      for (const metal of [GOLD, SILVER]) {
        for (const other of set.filter((hex) => hex !== metal)) {
          expect(
            deltaE76(metal, other),
            `${TOOL_NAMES[tool]}: ${metal} a ${other}`,
          ).toBeGreaterThanOrEqual(MIN_METAL_DELTA);
        }
      }
    }
  });
});
