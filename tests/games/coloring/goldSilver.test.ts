import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COLOR_PICK_TONES } from '../../../src/games/coloring/logic/palette';
import type { RegionMap } from '../../../src/games/coloring/logic/regionMap';
import {
  PICTURE_RECORD_LIMIT,
  decodePicture,
  openColoring,
} from '../../../src/games/coloring/logic/savedPicture';
import type { SavedColoring } from '../../../src/games/coloring/logic/savedPicture';
import { colorButtonFill, handleColorDotFill } from '../../../src/games/coloring/logic/toolIcons';
import { PAPER, paperRegions } from './blankPaperHelpers';
import {
  clearCount,
  enterGame,
  holdBroom,
  isClean,
  openFromPicker,
  picturePixels,
} from './broomHelpers';
import { SwapDevice, albumPixels } from './continuePaintingHelpers';
import { pixelDifferences, usedColors, worstCaseOutlines } from './extendedPaletteHelpers';
import {
  COLOR_HEXES_BEFORE_219,
  LEGACY_BEFORE_219_GOLD,
  LEGACY_BEFORE_219_GOLD_STORAGE,
  LEGACY_BEFORE_219_SILVER,
  LEGACY_BEFORE_219_SILVER_STORAGE,
  legacyBefore219Pixels,
  legacyBefore219Regions,
} from './legacyBefore219RecordFixture';
import { TOOL_NAMES } from './lineSizeHelpers';
import { pixelsFrom } from './manyColorsHelpers';
import {
  HOUSE,
  leavePainting,
  openGame,
  openPainting,
  picturePixels as paintingPixels,
} from './pageToAlbumHelpers';
import { firstButton } from './quickToolsHelpers';
import {
  PICTURE,
  RecordingStorage,
  openOn,
  paint,
  pixelsOf,
  twoHalves,
} from './savedPictureHelpers';
import { at } from './strokeHelpers';
import { COLOR_TOOLS, pickTool } from './toolColorsHelpers';
import type { ColorTool } from './toolColorsHelpers';
import {
  ALL_COLOR_COUNT,
  BRUSH_SET,
  GOLD,
  GOLD_PLACE,
  SET_SIZE,
  SILVER,
  SILVER_PLACE,
  TABLE_PLACES,
  TOOL_SETS,
  giveToolPlace,
  hexOf,
  stepHexes,
} from './toolColorSetsHelpers';

/**
 * Testy k #219 (Omalovánky: zlatá a stříbrná u každého nástroje): AC1 (14
 * barev v kroku barev, zlatá 13., stříbrná 14., u třpytek žlutá a šedá na
 * uvolněných místech), AC2 (výběr s tónem, tah, kolečko barvy, paměť
 * nástroje), AC4 (starší obrázky a stránky, album, limit, paměť třpytek),
 * AC5 (Zpět, guma, koště) a AC6 první část (lesklé tlačítko barvy).
 * Rozložení (AC3) je v `goldSilverLayoutRules.test.ts`. Druhá část AC6
 * (jemný odlesk, 60 fps v Safari) je ruční kontrola.
 *
 * Tabulka sad v `toolColorSetsHelpers.ts` je od #219 upravená podle zadání
 * (14 míst, třpytky se žlutou a šedou na 3. a 11. místě), proto testy
 * z #116 hlídají i zlatou a stříbrnou na 13. a 14. místě.
 *
 * Testy neznají čísla barev. Co je v kroku barev, čtou z `game.colorStep()`,
 * odstín z kolečka barvy (`hexOf`). Číslo zlaté a stříbrné berou jen
 * z pevného záznamu před #219 (`legacyBefore219RecordFixture.ts`), aby
 * hlídaly, že se čísla barev neposunula.
 *
 * Navržené rozhraní:
 * - `COLOR_STEP_SIZE = 14` (`toolColorSets.ts`), `colorStep()` vrací 14
 *   čísel barev, `markedColorPlace()` 0 až 13.
 * - Nové `colorButtonFill(color: number): ColorButtonFill` v `toolIcons.ts`:
 *   čím je vyplněné tlačítko barvy v kroku barev,
 *   `{ kind: 'flat'; hex: string }` u běžné barvy a
 *   `{ kind: 'metal'; hex: string }` u zlaté a stříbrné (tlačítko s lesklým
 *   odleskem, AC6). Kolečko barvy u nástroje a na prvním tlačítku rychlého
 *   přepínání zůstává ploché (`handleColorDotFill` → `kind: 'color'`, AC2).
 */

/** Tah v oblasti A zkušebního obrázku `twoHalves()` (vlevo od čáry x 150). */
const STROKE_A = [at(20, 40), at(75, 100), at(130, 160)];

/** Tah v oblasti B (vpravo od čáry). */
const STROKE_B = [at(170, 40), at(230, 100), at(290, 160)];

/** Zlatá a stříbrná: místo v kroku barev, odstín a název pro zprávy. */
const METALS: ReadonlyArray<{
  readonly place: number;
  readonly hex: string;
  readonly name: string;
}> = [
  { place: GOLD_PLACE, hex: GOLD, name: 'zlatá' },
  { place: SILVER_PLACE, hex: SILVER, name: 'stříbrná' },
];

function fresh(regions: RegionMap = twoHalves()): SavedColoring {
  return openOn(new RecordingStorage(), regions);
}

/** Odstíny barev, které jsou v obrázku. */
function paintedHexes(game: SavedColoring, regions: RegionMap): Array<string | null> {
  return usedColors(pixelsOf(game, regions)).map(hexOf);
}

/** Pixely, které nejsou prázdné. */
function maskOf(game: SavedColoring, regions: RegionMap): boolean[] {
  return pixelsOf(game, regions).map((color) => color !== null);
}

/** Úložiště hry se starým stavem, jak ho zapsala starší verze. */
function legacyStorage(entries: ReadonlyArray<readonly [string, string]>): RecordingStorage {
  const storage = new RecordingStorage();
  for (const [key, value] of entries) {
    storage.data.set(key, value);
  }
  return storage;
}

/** Plochý odstín kolečka (velkými písmeny), nebo druh výplně. */
function flatDot(fill: ReturnType<typeof handleColorDotFill>): unknown {
  return fill.kind === 'color' ? { kind: 'color', hex: fill.hex.toUpperCase() } : fill;
}

describe('#219 AC1: zlatá a stříbrná u každého nástroje na 13. a 14. místě', () => {
  it('krok barev každého z 8 malovacích nástrojů má 14 barev', () => {
    for (const tool of COLOR_TOOLS) {
      const game = fresh();
      pickTool(game, tool);
      expect(game.colorStep().length, `${TOOL_NAMES[tool]}: počet barev`).toBe(SET_SIZE);
    }
  });

  it('13. barva je u všech nástrojů zlatá #C9A227 a 14. stříbrná #8D9FC3', () => {
    for (const tool of COLOR_TOOLS) {
      const game = fresh();
      pickTool(game, tool);
      const hexes = stepHexes(game);
      expect(hexes[GOLD_PLACE], `${TOOL_NAMES[tool]}: 13. místo`).toBe(GOLD);
      expect(hexes[SILVER_PLACE], `${TOOL_NAMES[tool]}: 14. místo`).toBe(SILVER);
    }
  });

  it('zlatá a stříbrná jsou u všech nástrojů stejná barva jako zlatá a stříbrná třpytek před úkolem', () => {
    for (const tool of COLOR_TOOLS) {
      const game = fresh();
      pickTool(game, tool);
      expect(game.colorStep()[GOLD_PLACE], `${TOOL_NAMES[tool]}: zlatá`).toBe(
        LEGACY_BEFORE_219_GOLD,
      );
      expect(game.colorStep()[SILVER_PLACE], `${TOOL_NAMES[tool]}: stříbrná`).toBe(
        LEGACY_BEFORE_219_SILVER,
      );
    }
  });

  it('u nástrojů kromě třpytek zůstává dnešních 12 barev na svých místech', () => {
    for (const tool of COLOR_TOOLS.filter((each) => each !== 'glitter')) {
      const game = fresh();
      pickTool(game, tool);
      expect(stepHexes(game).slice(0, TABLE_PLACES), TOOL_NAMES[tool]).toEqual(
        TOOL_SETS[tool].slice(0, TABLE_PLACES),
      );
    }
  });

  it('u třpytek je na 3. místě žlutá a na 11. šedá jako u štětce, ostatní místa 1 až 12 zůstávají', () => {
    const game = fresh();
    pickTool(game, 'glitter');
    const hexes = stepHexes(game);
    expect(hexes[2], '3. místo jako štětec').toBe(BRUSH_SET[2]);
    expect(hexes[2], '3. místo je žlutá').toBe('#FFCC00');
    expect(hexes[10], '11. místo jako štětec').toBe(BRUSH_SET[10]);
    expect(hexes[10], '11. místo je šedá').toBe('#8E8E93');
    const unchanged = [0, 1, 3, 4, 5, 6, 7, 8, 9, 11];
    expect(
      unchanged.map((place) => hexes[place]),
      'místa 1, 2, 4 až 10 a 12 jako před úkolem',
    ).toEqual([
      '#FF3B30',
      '#FF9500',
      '#34C759',
      '#007AFF',
      '#8E44AD',
      '#9C6B30',
      '#2C2C2E',
      '#D4708F',
      '#DE9670',
      '#44B6EC',
    ]);
  });

  it('v kroku barev žádného nástroje nejsou dvě stejné barvy', () => {
    for (const tool of COLOR_TOOLS) {
      const game = fresh();
      pickTool(game, tool);
      const step = game.colorStep();
      expect(new Set(step).size, `${TOOL_NAMES[tool]}: různá čísla barev`).toBe(SET_SIZE);
      expect(new Set(stepHexes(game)).size, `${TOOL_NAMES[tool]}: různé odstíny`).toBe(SET_SIZE);
    }
  });

  it('hra nezná žádnou novou barvu: všech barev je dál 46', () => {
    const game = fresh();
    const all = new Set<number>();
    for (const tool of COLOR_TOOLS) {
      pickTool(game, tool);
      game.colorStep().forEach((color) => all.add(color));
    }
    expect(all.size, 'různých barev ve všech krocích barev').toBe(ALL_COLOR_COUNT);
    expect(Math.max(...all), 'nejvyšší číslo barvy').toBe(ALL_COLOR_COUNT - 1);
  });
});

describe('#219 AC2: zlatá a stříbrná se vybírají a malují jako ostatní barvy', () => {
  it('ťuknutí na zlatou nebo stříbrnou ji nástroji vybere se stejným tónem jako u ostatních barev', () => {
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const reference = fresh();
        pickTool(reference, tool);
        const otherTones = reference.tapColor(reference.colorStep()[0] ?? -1);

        const game = fresh();
        pickTool(game, tool);
        const tones = game.tapColor(game.colorStep()[metal.place] ?? -1);

        const what = `${TOOL_NAMES[tool]}, ${metal.name}`;
        expect(tones, `${what}: tón jako u 1. barvy`).toEqual(otherTones);
        expect(tones, `${what}: tón výběru barvy`).toEqual(COLOR_PICK_TONES);
        expect(hexOf(game.toolColor(tool)), `${what}: barva nástroje`).toBe(metal.hex);
        expect(game.selectedTool(), `${what}: vybraný nástroj`).toBe(tool);
        expect(game.panelView(), `${what}: panel se zavře`).toBe('closed');
        pickTool(game, tool);
        expect(game.markedColorPlace(), `${what}: označené místo`).toBe(metal.place);
      }
    }
  });

  it('tah každým nástrojem maluje jen zlatou, nebo jen stříbrnou', () => {
    const regions = twoHalves();
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const game = fresh(regions);
        giveToolPlace(game, tool, metal.place);
        paint(game, STROKE_A);
        expect(paintedHexes(game, regions), `${TOOL_NAMES[tool]}, ${metal.name}`).toEqual([
          metal.hex,
        ]);
      }
    }
  });

  it('pastelka, puntíky, proužky, sprej, třpytky i ostatní nástroje mají ve zlaté a stříbrné stejný vzor jako v 1. barvě', () => {
    const regions = twoHalves();
    for (const tool of COLOR_TOOLS) {
      const reference = fresh(regions);
      giveToolPlace(reference, tool, 0);
      paint(reference, STROKE_A);
      const referenceMask = maskOf(reference, regions);
      expect(
        referenceMask.filter(Boolean).length,
        `${TOOL_NAMES[tool]}: tah něco namaloval`,
      ).toBeGreaterThan(0);
      for (const metal of METALS) {
        const game = fresh(regions);
        giveToolPlace(game, tool, metal.place);
        paint(game, STROKE_A);
        const differences = maskOf(game, regions).filter(
          (value, index) => value !== referenceMask[index],
        ).length;
        expect(differences, `${TOOL_NAMES[tool]}, ${metal.name}: pixely vzoru`).toBe(0);
      }
    }
  });

  it('na prázdném papíře maluje každý nástroj zlatou i stříbrnou', () => {
    const regions = paperRegions();
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const game = openColoring({ regions, picture: PAPER, storage: new RecordingStorage() });
        giveToolPlace(game, tool, metal.place);
        paint(game, [at(100, 100), at(500, 300), at(900, 600)]);
        const hexes = usedColors(pixelsOf(game, regions)).map(hexOf);
        expect(hexes, `${TOOL_NAMES[tool]}, ${metal.name} na papíře`).toEqual([metal.hex]);
      }
    }
  });

  it('kolečko barvy u nástroje a na prvním tlačítku rychlého přepínání je ploché kolečko zlaté nebo stříbrné', () => {
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const game = fresh();
        giveToolPlace(game, tool, metal.place);
        const what = `${TOOL_NAMES[tool]}, ${metal.name}`;
        const expected = { kind: 'color', hex: metal.hex };

        expect(flatDot(handleColorDotFill(game.handleView())), `${what}: u nástroje`).toEqual(
          expected,
        );
        const first = firstButton(game);
        expect(first.tool, `${what}: první tlačítko ukazuje nástroj`).toBe(tool);
        expect(
          flatDot(handleColorDotFill({ tool, color: first.color, size: game.lineSize() })),
          `${what}: kolečko na prvním tlačítku`,
        ).toEqual(expected);
      }
    }
  });

  it('každý nástroj si zlatou nebo stříbrnou pamatuje i po odchodu ze hry a návratu', () => {
    for (const [index, metal] of METALS.entries()) {
      const regions = twoHalves();
      const storage = new RecordingStorage();
      const game = openOn(storage, regions);
      // Polovina nástrojů dostane tuto kovovou barvu, druhá polovina tu druhou.
      const places = Object.fromEntries(
        COLOR_TOOLS.map((tool, order) => [
          tool,
          order % 2 === 0 ? metal.place : (METALS[1 - index]?.place ?? metal.place),
        ]),
      ) as Record<ColorTool, number>;
      for (const tool of COLOR_TOOLS) {
        giveToolPlace(game, tool, places[tool]);
      }
      game.suspend();

      const again = openOn(storage, regions);
      for (const tool of COLOR_TOOLS) {
        const place = places[tool];
        const what = `${TOOL_NAMES[tool]}, místo ${place + 1}`;
        expect(hexOf(again.toolColor(tool)), `${what}: barva po návratu`).toBe(
          TOOL_SETS[tool][place],
        );
        pickTool(again, tool);
        expect(again.markedColorPlace(), `${what}: označené místo po návratu`).toBe(place);
      }
    }
  });
});

describe('#219 AC4: starší obrázky, album a paměť třpytek', () => {
  it('každá barva hry má dál stejný odstín jako před úkolem, staré obrázky se tak ukážou pixel po pixelu stejně', () => {
    expect(COLOR_HEXES_BEFORE_219.length, 'kontrola: před úkolem 46 barev').toBe(ALL_COLOR_COUNT);
    COLOR_HEXES_BEFORE_219.forEach((hex, color) => {
      expect(hexOf(color), `barva číslo ${color}`).toBe(hex);
    });
  });

  it('obrázek se zlatými a stříbrnými třpytkami uložený před úkolem se otevře pixel po pixelu stejně', () => {
    for (const [name, entries] of [
      ['třpytky si pamatují zlatou', LEGACY_BEFORE_219_GOLD_STORAGE],
      ['třpytky si pamatují stříbrnou', LEGACY_BEFORE_219_SILVER_STORAGE],
    ] as const) {
      const regions = legacyBefore219Regions();
      const game = openOn(legacyStorage(entries), regions);
      const pixels = pixelsOf(game, regions);
      expect(
        pixelDifferences(pixels, legacyBefore219Pixels(), regions.width),
        `${name}: čísla barev pixelů`,
      ).toEqual([]);
      expect(
        usedColors(pixels).map(hexOf),
        `${name}: odstíny v obrázku (modrá štětce, zlatá, stříbrná)`,
      ).toEqual(usedColors(legacyBefore219Pixels()).map((color) => COLOR_HEXES_BEFORE_219[color]));
      expect(usedColors(pixels).map(hexOf), `${name}: zlatá a stříbrná v obrázku`).toEqual(
        expect.arrayContaining([GOLD, SILVER]),
      );
    }
  });

  it('když si třpytky pamatovaly zlatou, zůstane zlatá vybraná, teď na 13. místě', () => {
    const regions = legacyBefore219Regions();
    const game = openOn(legacyStorage(LEGACY_BEFORE_219_GOLD_STORAGE), regions);
    expect(game.toolColor('glitter'), 'barva třpytek').toBe(LEGACY_BEFORE_219_GOLD);
    expect(hexOf(game.toolColor('glitter')), 'odstín třpytek').toBe(GOLD);
    pickTool(game, 'glitter');
    expect(game.markedColorPlace(), 'označené místo').toBe(GOLD_PLACE);
  });

  it('když si třpytky pamatovaly stříbrnou, zůstane stříbrná vybraná, teď na 14. místě', () => {
    const regions = legacyBefore219Regions();
    const game = openOn(legacyStorage(LEGACY_BEFORE_219_SILVER_STORAGE), regions);
    expect(game.toolColor('glitter'), 'barva třpytek').toBe(LEGACY_BEFORE_219_SILVER);
    expect(hexOf(game.toolColor('glitter')), 'odstín třpytek').toBe(SILVER);
    pickTool(game, 'glitter');
    expect(game.markedColorPlace(), 'označené místo').toBe(SILVER_PLACE);
  });

  it('v novém profilu mají třpytky dál výchozí zlatou, teď na 13. místě', () => {
    const game = fresh();
    expect(hexOf(game.toolColor('glitter')), 'výchozí barva třpytek').toBe(GOLD);
    expect(game.toolColor('glitter'), 'stejná zlatá jako před úkolem').toBe(LEGACY_BEFORE_219_GOLD);
    pickTool(game, 'glitter');
    expect(game.markedColorPlace(), 'označené místo').toBe(GOLD_PLACE);
  });

  it('obrázek se zlatou a stříbrnou se po uložení do alba a novém otevření ukáže stejně', async () => {
    const device = new SwapDevice();
    const page = await openGame(device);
    const game = await openPainting(page, HOUSE);
    giveToolPlace(game, 'glitter', GOLD_PLACE);
    paint(game, STROKE_A);
    giveToolPlace(game, 'brush', SILVER_PLACE);
    paint(game, STROKE_B);
    const painted = paintingPixels(game);
    expect(usedColors(painted).map(hexOf).sort(), 'kontrola: zlatá a stříbrná').toEqual(
      [GOLD, SILVER].sort(),
    );

    await leavePainting(page, game);

    const album = await albumPixels(device);
    expect(album[0], 'nejnovější obrázek v albu').toEqual(painted);
    await openGame(device);
    const afterReload = await albumPixels(device);
    expect(afterReload[0], 'po novém otevření').toEqual(painted);
    expect(
      usedColors(afterReload[0] ?? [])
        .map(hexOf)
        .sort(),
      'odstíny po otevření',
    ).toEqual([GOLD, SILVER].sort());
  });

  it('stránka namalovaná všemi nástroji zlatou i stříbrnou se vejde do dnešního limitu a otevře se stejně', () => {
    const regions = worstCaseOutlines()[2]?.regions as RegionMap;
    const storage = new RecordingStorage();
    const game = openOn(storage, regions);
    game.tapLineSize('tiny');
    let row = 0;
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        giveToolPlace(game, tool, metal.place);
        const y = 4 + row * 40;
        paint(game, [at(10, y), at(1010, y + 4), at(30, y + 20)]);
        row += 1;
      }
    }
    game.suspend();
    const painted = pixelsFrom(game, regions);
    expect(
      usedColors(painted).map(hexOf).sort(),
      'kontrola: v obrázku je zlatá a stříbrná',
    ).toEqual([GOLD, SILVER].sort());

    const saved = [...storage.data.values()]
      .map((record) => ({ record, decoded: decodePicture(record, PICTURE, regions) }))
      .find(({ decoded }) => decoded !== null);
    expect(saved, 'hra uložila obrázek, který jde přečíst').toBeDefined();
    expect(saved?.record.length, 'délka záznamu stránky').toBeLessThanOrEqual(PICTURE_RECORD_LIMIT);
    const again = openOn(storage, regions);
    expect(pixelDifferences(pixelsFrom(again, regions), painted, regions.width)).toEqual([]);
  });
});

describe('#219 AC5: Zpět, guma a koště umí zlatou i stříbrnou', () => {
  it('Zpět vrátí zlatý i stříbrný tah každého nástroje', () => {
    const regions = twoHalves();
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const game = fresh(regions);
        giveToolPlace(game, 'brush', 4);
        paint(game, STROKE_B);
        const before = pixelsOf(game, regions);
        giveToolPlace(game, tool, metal.place);
        paint(game, STROKE_A);

        const result = game.tapUndo();

        const what = `${TOOL_NAMES[tool]}, ${metal.name}`;
        expect(result.kind, `${what}: Zpět`).toBe('undone');
        expect(
          pixelDifferences(pixelsOf(game, regions), before, regions.width),
          `${what}: obrázek jako před tahem`,
        ).toEqual([]);
      }
    }
  });

  it('guma smaže zlatou i stříbrnou', () => {
    const regions = twoHalves();
    for (const tool of COLOR_TOOLS) {
      const game = fresh(regions);
      giveToolPlace(game, tool, GOLD_PLACE);
      paint(game, STROKE_A);
      giveToolPlace(game, tool, SILVER_PLACE);
      paint(game, STROKE_B);
      expect(paintedHexes(game, regions).sort(), `${TOOL_NAMES[tool]}: kontrola`).toEqual(
        [GOLD, SILVER].sort(),
      );

      pickTool(game, 'eraser');
      game.tapLineSize('large');
      // Guma jede po celé ploše obou oblastí hustými řádky.
      for (let y = 5; y < regions.height; y += 10) {
        paint(game, [at(2, y), at(148, y)]);
        paint(game, [at(153, y), at(298, y)]);
      }

      expect(paintedHexes(game, regions), `${TOOL_NAMES[tool]}: po gumě`).toEqual([]);
    }
  });

  describe('koště', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('koště vymaže zlatou i stříbrnou se zbytkem stránky', async () => {
      const device = new SwapDevice();
      const page = await enterGame(device);
      const game = await openFromPicker(page);
      giveToolPlace(game, 'brush', 4);
      paint(game, [at(20, 20), at(130, 20)]);
      giveToolPlace(game, 'glitter', GOLD_PLACE);
      paint(game, STROKE_A);
      giveToolPlace(game, 'spray', SILVER_PLACE);
      paint(game, STROKE_B);
      expect(isClean(picturePixels(page, game)), 'kontrola: stránka je rozmalovaná').toBe(false);

      holdBroom(page);

      expect(clearCount(page), 'koště stránku zrušilo').toBe(1);
      expect(isClean(picturePixels(page, game)), 'čistý obrys bez zlaté a stříbrné').toBe(true);
    });
  });
});

describe('#219 AC6: tlačítko zlaté a stříbrné vypadá jako kov', () => {
  it('v kroku barev mají zlatá a stříbrná lesklé tlačítko, ostatní barvy ploché', () => {
    for (const tool of COLOR_TOOLS) {
      const game = fresh();
      pickTool(game, tool);
      game.colorStep().forEach((color, place) => {
        const fill = colorButtonFill(color);
        const what = `${TOOL_NAMES[tool]}, místo ${place + 1}`;
        const metal = place === GOLD_PLACE || place === SILVER_PLACE;
        expect(fill?.kind, what).toBe(metal ? 'metal' : 'flat');
        expect(fill?.hex.toUpperCase(), `${what}: odstín`).toBe(stepHexes(game)[place]);
      });
    }
  });

  it('lesklé tlačítko má stejný odstín jako ploché kolečko barvy u nástroje', () => {
    for (const tool of COLOR_TOOLS) {
      for (const metal of METALS) {
        const game = fresh();
        giveToolPlace(game, tool, metal.place);
        const color = game.toolColor(tool) ?? -1;
        expect(
          colorButtonFill(color)?.hex.toUpperCase(),
          `${TOOL_NAMES[tool]}, ${metal.name}`,
        ).toBe(hexOf(color));
      }
    }
  });
});
