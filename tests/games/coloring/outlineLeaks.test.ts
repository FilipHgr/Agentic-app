import { describe, expect, it } from 'vitest';

import {
  CURRENT_LAYER_CODE,
  decodeColorLayer,
  decodeColorLayerBytes,
  encodeColorLayer,
  encodeColorLayerBytes,
} from '../../../src/games/coloring/logic/colorLayerCode';
import {
  NO_COLOR,
  createColoring,
  strokeWidthFor,
} from '../../../src/games/coloring/logic/coloring';
import {
  OUTLINE_REGION,
  buildRegionMap,
  outlineFromImage,
  regionAt,
} from '../../../src/games/coloring/logic/regionMap';
import type { RegionMap } from '../../../src/games/coloring/logic/regionMap';
import type { ToolId } from '../../../src/games/coloring/logic/toolPanel';
import { OUTLINE_PICTURE_IDS, outlineBytes, regionSizes } from './realPicturesHelpers';
import { decodePng } from './pngReader.mjs';
import type { DecodedPng } from './pngReader.mjs';
import { at } from './strokeHelpers';
import type { Point } from './outlineFixtures';

/**
 * Testy k #201: tahy nepřetékají přes čáry do vedlejších oblastí.
 *
 * Příčina (průzkum nástrojem `tools/design/outline-regions.mjs`): čára
 * obrysu se místy zúží jen na poloprůhledné pixely pod prahem obrysu 128
 * (tlapka a noha pejska, lastura mořské panny, očko vánoční baňky). Hra je
 * brala jako volné místo, takže dvě části obrázku byly jedna oblast a tah
 * přetekl. Oblasti se teď počítají tak, že každý viditelný pixel čáry
 * oblasti dělí; obrys (pixely od 128) zůstává stejný.
 *
 * Mapa oblastí má na každém zařízení (iPad i telefon) rozměr 1024 × 768
 * (obrys se vykreslí do plátna 1024 × 768 a šířka štětce je díl šířky
 * mapy), proto jeden výpočet platí pro obě zařízení.
 *
 * Domek tyto testy nepokrývají: je to SVG s plnou čarou 6 px a v Node ho
 * bez prohlížeče nejde vykreslit tak jako ve hře. Při průzkumu #201 se
 * jednorázově ručně vykreslil knihovnou librsvg (ne prohlížečem) a vyšlo
 * 12 oblastí bez slabého místa čáry; v Safari se okraje čáry mohou
 * vyhladit jinak. Testy tu pokrývají 18 obrysů PNG (od #218 i vánoční
 * stromeček, skřítek a dáreček, #218 AC3).
 *
 * Body jsou v pixelech obrysu 1024 × 768, vybrané uvnitř dvou sousedních
 * částí obrázku, které dělí čára.
 */

interface NeighbourParts {
  readonly name: string;
  readonly first: Point;
  readonly second: Point;
}

const NEIGHBOUR_PARTS: Readonly<Record<(typeof OUTLINE_PICTURE_IDS)[number], NeighbourParts[]>> = {
  cat: [
    { name: 'hruď a tělo', first: at(480, 600), second: at(380, 500) },
    { name: 'vnitřek ucha a hlava', first: at(330, 100), second: at(500, 150) },
  ],
  dog: [
    // Slabé místo čáry mezi zadní nohou a tlapkou (před #201 jedna oblast).
    { name: 'zadní noha a tlapka', first: at(700, 590), second: at(660, 690) },
    { name: 'hlava a ucho', first: at(400, 150), second: at(210, 230) },
  ],
  car: [
    { name: 'dveře a okno', first: at(450, 450), second: at(450, 250) },
    { name: 'karoserie a zadní okno', first: at(650, 380), second: at(720, 230) },
  ],
  butterfly: [
    { name: 'křídlo a skvrna na křídle', first: at(110, 250), second: at(300, 260) },
    { name: 'hlava a hruď', first: at(510, 190), second: at(510, 400) },
  ],
  fish: [
    { name: 'dva pruhy', first: at(310, 400), second: at(440, 300) },
    { name: 'ploutev a pruh', first: at(520, 560), second: at(520, 420) },
  ],
  sea: [
    { name: 'dva díly mušle', first: at(620, 560), second: at(672, 560) },
    { name: 'dva díly krunýře želvy', first: at(480, 300), second: at(400, 290) },
  ],
  mermaid: [
    // Slabé místo čáry v lastuře (před #201 jedna oblast).
    { name: 'dva díly lastury', first: at(434, 350), second: at(450, 361) },
    { name: 'skála a ocas', first: at(300, 650), second: at(480, 560) },
  ],
  rainbow: [
    { name: 'slunce a horní pruh duhy', first: at(512, 150), second: at(512, 262) },
    { name: 'dva pruhy duhy', first: at(512, 308), second: at(512, 350) },
  ],
  ornament: [
    // Slabé místo čáry mezi očkem a kuličkou (před #201 jedna oblast).
    { name: 'očko a kulička nad baňkou', first: at(535, 144), second: at(515, 109) },
    { name: 'dva pruhy baňky', first: at(510, 330), second: at(510, 380) },
  ],
  unicorn: [
    { name: 'hvězda a tělo', first: at(665, 430), second: at(600, 450) },
    { name: 'kopyto a noha', first: at(420, 710), second: at(420, 600) },
  ],
  dinosaur: [
    { name: 'břicho a noha', first: at(530, 575), second: at(490, 660) },
    { name: 'skvrna a tělo', first: at(415, 380), second: at(480, 420) },
  ],
  rocket: [
    { name: 'špička a pruh', first: at(760, 100), second: at(700, 170) },
    { name: 'okénko a jeho rám', first: at(610, 285), second: at(527, 285) },
  ],
  tractor: [
    { name: 'okno a kabina', first: at(380, 200), second: at(230, 250) },
    { name: 'kolo a střed kola', first: at(380, 450), second: at(255, 515) },
  ],
  castle: [
    { name: 'dvě křídla brány', first: at(450, 580), second: at(570, 580) },
    { name: 'střecha a věž', first: at(510, 180), second: at(450, 380) },
  ],
  owl: [
    { name: 'maska a hlava', first: at(440, 320), second: at(280, 250) },
    { name: 'dva pruhy na bříšku', first: at(510, 410), second: at(510, 500) },
  ],
  // #218 AC3: body vybrané výpisem oblastí nástrojem `tools/design/outline-regions.mjs`.
  tree: [
    { name: 'hvězda a horní patro', first: at(510, 100), second: at(470, 215) },
    { name: 'baňka a prostřední patro', first: at(595, 365), second: at(500, 320) },
  ],
  elf: [
    { name: 'čepice a bambule', first: at(520, 80), second: at(660, 120) },
    { name: 'opasek a kabátek', first: at(420, 465), second: at(450, 400) },
  ],
  gift: [
    { name: 'visačka a srdíčko', first: at(760, 430), second: at(730, 395) },
    { name: 'stuha a bok krabice', first: at(440, 500), second: at(250, 450) },
  ],
};

/** Omalovánky, kde čára klesla pod práh obrysu a dvě části se spojily (průzkum #201). */
const PICTURES_WITH_FAINT_LINES = ['dog', 'mermaid', 'ornament'] as const;

/** Nástroje, které barví (guma barvu bere, tah gumou nic nezabarví). */
const PAINTING_TOOLS: readonly ToolId[] = [
  'brush',
  'marker',
  'crayon',
  'rainbow',
  'stamp',
  'dots',
  'stripes',
  'glitter',
  'spray',
];

const PAINT_COLOR = 1;

/**
 * Časový limit testu tahů všemi nástroji přes všechny obrysy PNG: od #218
 * (18 obrysů) trvá asi 21 s, společný limit 20 s (`vite.config.ts`) by
 * nestačil.
 */
const ALL_OUTLINES_TIMEOUT_MS = 60_000;

interface Picture {
  readonly png: DecodedPng;
  /** Mapa oblastí, jak ji počítá hra. */
  readonly regions: RegionMap;
  /** Mapa oblastí bez slabých míst čáry, jak ji hra počítala před #201. */
  readonly regionsBefore201: RegionMap;
}

const pictures = new Map<string, Picture>();

function pictureOf(id: string): Picture {
  const cached = pictures.get(id);
  if (cached !== undefined) {
    return cached;
  }
  const bytes = outlineBytes(id);
  expect(bytes, `obrys ${id}.png`).not.toBeNull();
  const png = decodePng(bytes as Uint8Array);
  const bitmap = outlineFromImage(png);
  const picture = {
    png,
    regions: buildRegionMap(bitmap),
    regionsBefore201: buildRegionMap({ ...bitmap, faintLine: undefined }),
  };
  pictures.set(id, picture);
  return picture;
}

/**
 * Dítě položí prst do části `from`, táhne ho přes čáru do části `into`,
 * zakrouží po ní a vrátí se zpět. Vrátí, kolik pixelů části `into` se
 * zabarvilo.
 */
function strokeIntoNeighbour(regions: RegionMap, tool: ToolId, from: Point, into: Point): number {
  const coloring = createColoring(regions);
  const width = strokeWidthFor(tool, regions.width, 'large');
  const path = [
    from,
    into,
    at(into.x + 20, into.y),
    at(into.x, into.y + 20),
    at(into.x - 20, into.y),
    at(into.x, into.y - 20),
    into,
    from,
  ];
  const [first, ...rest] = path;
  coloring.pointerDown(
    { id: 1, x: first?.x ?? 0, y: first?.y ?? 0, kind: 'touch' },
    PAINT_COLOR,
    tool,
    width,
  );
  for (const point of rest) {
    coloring.pointerMove({ id: 1, x: point.x, y: point.y, kind: 'touch' });
  }
  coloring.pointerUp(1);
  const target = regionAt(regions, into.x, into.y);
  let painted = 0;
  coloring.colorLayer().forEach((value, index) => {
    if (value !== NO_COLOR && regions.regionIds[index] === target) {
      painted += 1;
    }
  });
  return painted;
}

describe('#201 AC3: sousední části každé omalovánky jsou různé oblasti', () => {
  it('každá omalovánka s obrysem PNG má aspoň 2 známé dvojice sousedních částí', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      expect(NEIGHBOUR_PARTS[id].length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('obě sousední části jsou oblasti k malování a každá je jiná oblast', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      const { regions } = pictureOf(id);
      for (const parts of NEIGHBOUR_PARTS[id]) {
        const first = regionAt(regions, parts.first.x, parts.first.y);
        const second = regionAt(regions, parts.second.x, parts.second.y);
        const where = `${id}: ${parts.name}`;
        expect(first, `${where}, první část není čára`).not.toBe(OUTLINE_REGION);
        expect(second, `${where}, druhá část není čára`).not.toBe(OUTLINE_REGION);
        expect(first, `${where} jsou různé oblasti`).not.toBe(second);
      }
    }
  });

  it('počet oblastí každé omalovánky je v rozumném rozsahu a žádná oblast nemá pod 50 px', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      const { regions } = pictureOf(id);
      expect(regions.regionCount, `${id}: počet oblastí`).toBeGreaterThanOrEqual(10);
      expect(regions.regionCount, `${id}: počet oblastí`).toBeLessThanOrEqual(40);
      const small = regionSizes(regions)
        .slice(1)
        .filter((size) => size < 50);
      expect(small, `${id}: drobné oblasti`).toEqual([]);
    }
  });

  it('části spojené slabým místem čáry (pejsek, mořská panna, vánoční baňka) byly před opravou jedna oblast a teď jsou dvě', () => {
    for (const id of PICTURES_WITH_FAINT_LINES) {
      const { regions, regionsBefore201 } = pictureOf(id);
      const [parts] = NEIGHBOUR_PARTS[id];
      expect(parts, id).toBeDefined();
      const { first, second, name } = parts as NeighbourParts;
      const where = `${id}: ${name}`;
      expect(regionAt(regionsBefore201, first.x, first.y), `${where} před #201`).toBe(
        regionAt(regionsBefore201, second.x, second.y),
      );
      expect(regionAt(regions, first.x, first.y), where).not.toBe(
        regionAt(regions, second.x, second.y),
      );
    }
  });
});

describe('#201 AC3: tah začatý v jedné části nikdy nezabarví sousední část', () => {
  it(
    'nejtlustší tah každým nástrojem z jedné části přes čáru do sousední (i zpět) sousední část nezabarví, na iPadu i telefonu (mapa 1024 × 768)',
    () => {
      for (const id of OUTLINE_PICTURE_IDS) {
        const { regions } = pictureOf(id);
        for (const parts of NEIGHBOUR_PARTS[id]) {
          for (const tool of PAINTING_TOOLS) {
            const there = strokeIntoNeighbour(regions, tool, parts.first, parts.second);
            const back = strokeIntoNeighbour(regions, tool, parts.second, parts.first);
            const where = `${id}: ${parts.name}, ${tool}`;
            expect(there, `${where}, tah z první části`).toBe(0);
            expect(back, `${where}, tah z druhé části`).toBe(0);
          }
        }
      }
    },
    ALL_OUTLINES_TIMEOUT_MS,
  );

  it('tah štětcem v části začatý zabarví tu část (tah po ploše opravdu maluje)', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      const { regions } = pictureOf(id);
      for (const parts of NEIGHBOUR_PARTS[id]) {
        const coloring = createColoring(regions);
        const width = strokeWidthFor('brush', regions.width, 'large');
        const { x, y } = parts.first;
        coloring.pointerDown({ id: 1, x, y, kind: 'touch' }, PAINT_COLOR, 'brush', width);
        coloring.pointerUp(1);
        expect(coloring.colorAt(x, y), `${id}: ${parts.name}`).toBe(PAINT_COLOR);
      }
    }
  });
});

describe('#201 AC2: omalovánky zůstanou na pohled stejné', () => {
  it('čára obrysu je přesně tam, kde před opravou (pixely s průhledností od 128)', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      const { png, regions } = pictureOf(id);
      let different = 0;
      for (let index = 0; index < regions.regionIds.length; index += 1) {
        const isLine = (png.data[index * 4 + 3] ?? 0) >= 128;
        if (isLine !== (regions.regionIds[index] === OUTLINE_REGION)) {
          different += 1;
        }
      }
      expect(different, `${id}: pixely, které změnily, jestli jsou čára`).toBe(0);
    }
  });

  it('oblasti se jen rozdělily: žádná oblast nespojila dvě oblasti z doby před opravou', () => {
    for (const id of OUTLINE_PICTURE_IDS) {
      const { regions, regionsBefore201 } = pictureOf(id);
      const before = new Map<number, number>();
      let joined = 0;
      regions.regionIds.forEach((region, index) => {
        const old = regionsBefore201.regionIds[index] ?? OUTLINE_REGION;
        const known = before.get(region);
        if (known === undefined) {
          before.set(region, old);
        } else if (known !== old) {
          joined += 1;
        }
      });
      expect(joined, id).toBe(0);
    }
  });
});

describe('#201 AC4: uložené rozmalované obrázky zůstanou čitelné', () => {
  /** Obrázek rozmalovaný před #201: tah přetekl z nohy pejska do tlapky. */
  function paintedBefore201(): { layer: Uint8Array; old: RegionMap; now: RegionMap } {
    const { regions, regionsBefore201 } = pictureOf('dog');
    const coloring = createColoring(regionsBefore201);
    const width = strokeWidthFor('brush', regionsBefore201.width, 'large');
    const leg = at(700, 590);
    const paw = at(660, 690);
    coloring.pointerDown({ id: 1, x: leg.x, y: leg.y, kind: 'touch' }, PAINT_COLOR, 'brush', width);
    coloring.pointerMove({ id: 1, x: paw.x, y: paw.y, kind: 'touch' });
    coloring.pointerUp(1);
    expect(coloring.colorAt(paw.x, paw.y), 'před #201 tah přetekl do tlapky').toBe(PAINT_COLOR);
    return { layer: coloring.colorLayer().slice(), old: regionsBefore201, now: regions };
  }

  it('obrázek uložený před opravou se načte celý se stejnými barvami (text i bajty)', () => {
    const { layer, old, now } = paintedBefore201();
    const text = decodeColorLayer(now, encodeColorLayer(old, layer), CURRENT_LAYER_CODE);
    expect(text, 'text').not.toBeNull();
    expect(
      [...(text ?? [])].every((value, index) => value === layer[index]),
      'text',
    ).toBe(true);
    const bytes = decodeColorLayerBytes(now, encodeColorLayerBytes(old, layer));
    expect(bytes, 'bajty').not.toBeNull();
    expect(
      [...(bytes ?? [])].every((value, index) => value === layer[index]),
      'bajty',
    ).toBe(true);
  });

  it('v načteném obrázku jde malovat dál bez chyby a barvy z dřívějška zůstanou', () => {
    const { layer, now } = paintedBefore201();
    const coloring = createColoring(now, { colors: layer });
    expect(coloring.colorAt(660, 690), 'barva tlapky z dřívějška').toBe(PAINT_COLOR);
    expect(() => {
      coloring.pointerDown({ id: 1, x: 400, y: 150, kind: 'touch' }, 2);
      coloring.pointerUp(1);
    }).not.toThrow();
    expect(coloring.colorAt(400, 150)).toBe(2);
  });
});

describe('#201: slabé místo čáry v mapě oblastí', () => {
  /** RGBA snímek 120 × 40: plná svislá čára x = 60, v řádcích 18–21 jen průhlednost `faint`. */
  function lineWithFaintSpot(
    faint: number,
    x = 60,
  ): {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  } {
    const width = 120;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      data[(y * width + x) * 4 + 3] = y >= 18 && y <= 21 ? faint : 255;
    }
    return { width, height, data };
  }

  it('čára, která se místy zúží na poloprůhledné pixely, dělí plochu na dvě oblasti', () => {
    for (const faint of [17, 51, 119]) {
      const map = buildRegionMap(outlineFromImage(lineWithFaintSpot(faint)));
      expect(map.regionCount, `průhlednost ${faint}`).toBe(2);
      expect(regionAt(map, 10, 20), `průhlednost ${faint}`).not.toBe(regionAt(map, 110, 20));
    }
  });

  it('poloprůhledný pixel slabé čáry není obrys, jde vybarvit a patří k jedné ze stran', () => {
    const map = buildRegionMap(outlineFromImage(lineWithFaintSpot(51)));
    const region = regionAt(map, 60, 20);
    expect(region).not.toBe(OUTLINE_REGION);
    expect([regionAt(map, 10, 20), regionAt(map, 110, 20)]).toContain(region);
  });

  it('úplně průhledná mezera v čáře plochu nerozdělí', () => {
    const map = buildRegionMap(outlineFromImage(lineWithFaintSpot(0)));
    expect(map.regionCount).toBe(1);
  });

  it('slabá čára neudělá oblast z kousku menšího než 50 px', () => {
    // Čára x = 3 (v řádcích 4–5 jen slabá) odděluje u levého okraje
    // proužek 3 × 10 = 30 px; ten zůstane spojený se zbytkem plochy.
    const width = 120;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      data[(y * width + 3) * 4 + 3] = y >= 4 && y <= 5 ? 51 : 255;
    }
    const map = buildRegionMap(outlineFromImage({ width, height, data }));
    expect(map.regionCount).toBe(1);
  });
});
