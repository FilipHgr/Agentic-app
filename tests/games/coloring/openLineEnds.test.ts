import { describe, expect, it } from 'vitest';

import { createColoring, strokeWidthFor } from '../../../src/games/coloring/logic/coloring';
import type { Coloring } from '../../../src/games/coloring/logic/coloring';
import {
  OUTLINE_REGION,
  buildRegionMap,
  outlineFromImage,
  regionAt,
} from '../../../src/games/coloring/logic/regionMap';
import type { RegionMap } from '../../../src/games/coloring/logic/regionMap';
import type { ToolId } from '../../../src/games/coloring/logic/toolPanel';
import { drawing } from './outlineFixtures';
import type { Point } from './outlineFixtures';
import { decodePng } from './pngReader.mjs';
import { CHRISTMAS_SET_IDS, OUTLINE_PICTURE_IDS, outlineBytes } from './realPicturesHelpers';
import { at, pointer } from './strokeHelpers';

/**
 * Testy k #204: barva nepřeteče přes čáru ani u nedotažené čáry.
 *
 * U kočky, pejska, jednorožce a dinosaura nejsou čáry nohou dotažené až
 * k obrysu těla, takže noha a tělo za čárou jsou jedna oblast a samotný
 * ořez do oblasti tahu tlustý štětec u konce čáry nezastavil. Místa
 * se našla nástrojem `tools/design/outline-regions.mjs` a výpisem oblastí
 * kolem konců čar: tah jde po noze nahoru těsně pod konec čáry a bod
 * „za čárou“ leží ve stejné oblasti v dosahu štětce, ale cesta k němu
 * kolem konce čáry je delší, než kam štětec dosáhne.
 *
 * Mapa oblastí má rozměr 1024 × 768 na iPadu i telefonu, nejtlustší
 * štětec má poloměr asi 34 px.
 */

const PAINT_COLOR = 4;

interface OpenLineEnd {
  /** Část obrázku, po které dítě táhne prst. */
  readonly leg: string;
  /** Část za čárou, která zůstane nezabarvená. */
  readonly body: string;
  /** Tah po noze nahoru, končí kousek pod koncem čáry. */
  readonly path: readonly Point[];
  /** Pixel za čárou: stejná oblast jako noha, v dosahu štětce. */
  readonly beyondLine: Point;
  /** Pixel nohy těsně před čárou: tah dosáhne až k čáře. */
  readonly besideLine: Point;
}

const OPEN_LINE_ENDS: Readonly<Record<string, OpenLineEnd>> = {
  cat: {
    leg: 'levá přední noha',
    body: 'tělo mezi nohou a hrudí',
    path: [at(380, 640), at(388, 600), at(392, 548)],
    beyondLine: at(415, 527),
    besideLine: at(404, 548),
  },
  dog: {
    leg: 'levá přední noha',
    body: 'hruď mezi předníma nohama',
    path: [at(385, 640), at(392, 590), at(398, 540)],
    beyondLine: at(423, 523),
    besideLine: at(410, 540),
  },
  unicorn: {
    leg: 'přední noha',
    body: 'tělo nad zadní nohou',
    path: [at(405, 640), at(400, 600), at(394, 548)],
    beyondLine: at(368, 533),
    besideLine: at(387, 548),
  },
  dinosaur: {
    leg: 'přední noha',
    body: 'tělo nad bříškem',
    path: [at(420, 640), at(426, 600), at(432, 552)],
    beyondLine: at(458, 535),
    besideLine: at(446, 552),
  },
};

const regionMaps = new Map<string, RegionMap>();

function regionsOf(id: string): RegionMap {
  const cached = regionMaps.get(id);
  if (cached !== undefined) {
    return cached;
  }
  const bytes = outlineBytes(id);
  expect(bytes, `obrys ${id}.png`).not.toBeNull();
  const regions = buildRegionMap(outlineFromImage(decodePng(bytes as Uint8Array)));
  regionMaps.set(id, regions);
  return regions;
}

/** Tah nejtlustší velikostí nástroje `tool` po bodech `path`. */
function paintStroke(
  coloring: Coloring,
  regions: RegionMap,
  path: readonly Point[],
  tool: ToolId = 'brush',
): void {
  const width = strokeWidthFor(tool, regions.width, 'large');
  const [first, ...rest] = path;
  if (first === undefined) {
    return;
  }
  coloring.pointerDown(pointer(1, first), PAINT_COLOR, tool, width);
  for (const point of rest) {
    coloring.pointerMove(pointer(1, point));
  }
  coloring.pointerUp(1);
}

/** Zabarvené pixely ve čtverci 5 × 5 kolem bodu. */
function paintedAround(coloring: Coloring, point: Point): Point[] {
  const painted: Point[] = [];
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      if (coloring.colorAt(point.x + dx, point.y + dy) !== null) {
        painted.push(at(point.x + dx, point.y + dy));
      }
    }
  }
  return painted;
}

function lastPointOf(path: readonly Point[]): Point {
  return path[path.length - 1] as Point;
}

describe('#204 AC2: tah po noze nepřebarví tělo za nedotaženou čárou', () => {
  it('místo za čárou je stejná oblast jako noha a leží v dosahu nejtlustšího štětce (samotný ořez do oblasti by ho nezastavil)', () => {
    for (const [id, end] of Object.entries(OPEN_LINE_ENDS)) {
      const regions = regionsOf(id);
      const strokeEnd = lastPointOf(end.path);
      const where = `${id}: ${end.leg} a ${end.body}`;
      const legRegion = regionAt(regions, strokeEnd.x, strokeEnd.y);
      expect(legRegion, `${where}, noha není čára`).not.toBe(OUTLINE_REGION);
      expect(regionAt(regions, end.beyondLine.x, end.beyondLine.y), where).toBe(legRegion);
      const radius = strokeWidthFor('brush', regions.width, 'large') / 2;
      const distance = Math.hypot(
        end.beyondLine.x + 0.5 - strokeEnd.x,
        end.beyondLine.y + 0.5 - strokeEnd.y,
      );
      expect(distance, `${where}, vzdálenost od konce tahu`).toBeLessThan(radius - 2);
    }
  });

  it('tah nejtlustším štětcem po noze u konce čáry nezabarví tělo na druhé straně čáry', () => {
    for (const [id, end] of Object.entries(OPEN_LINE_ENDS)) {
      const regions = regionsOf(id);
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, end.path);
      expect(paintedAround(coloring, end.beyondLine), `${id}: ${end.body}`).toEqual([]);
    }
  });

  it('tah po noze u konce čáry namaluje nohu až k čáře', () => {
    for (const [id, end] of Object.entries(OPEN_LINE_ENDS)) {
      const regions = regionsOf(id);
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, end.path);
      const strokeEnd = lastPointOf(end.path);
      expect(coloring.colorAt(strokeEnd.x, strokeEnd.y), `${id}: ${end.leg}`).toBe(PAINT_COLOR);
      expect(
        coloring.colorAt(end.besideLine.x, end.besideLine.y),
        `${id}: ${end.leg} těsně u čáry`,
      ).toBe(PAINT_COLOR);
    }
  });

  it('tah po těle za čárou tělo zabarví (čára dělí jen dosah štětce, ne oblast)', () => {
    for (const [id, end] of Object.entries(OPEN_LINE_ENDS)) {
      const regions = regionsOf(id);
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, [end.beyondLine]);
      expect(coloring.colorAt(end.beyondLine.x, end.beyondLine.y), `${id}: ${end.body}`).toBe(
        PAINT_COLOR,
      );
    }
  });
});

describe('#218 AC3: vánoční omalovánky nemají nedotažené čáry', () => {
  it('stromeček, skřítek a dáreček nepatří mezi obrázky s nedotaženými čarami', () => {
    for (const id of CHRISTMAS_SET_IDS) {
      expect(Object.keys(OPEN_LINE_ENDS), `${id} mezi nedotaženými čarami`).not.toContain(id);
    }
  });
});

/**
 * Zkušební obrázek 300 × 200 (nejtlustší W = 20 px, poloměr štětce 10 px):
 * svislá čára x 150–151 od y 60 dolů k okraji, nahoře nedotažená. Vlevo
 * i vpravo od ní je jedna oblast.
 */
function openLine(): RegionMap {
  return drawing().fill(150, 60, 151, 199).regions();
}

/** Všechny nástroje kromě gumy (guma barvu bere, testuje se zvlášť). */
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

/** Zabarvené pixely vpravo od čáry (x od 152) v řádcích od `top` dolů. */
function paintedRightOfLine(coloring: Coloring, regions: RegionMap, top = 0): Point[] {
  const painted: Point[] = [];
  for (let y = top; y < regions.height; y += 1) {
    for (let x = 152; x < regions.width; x += 1) {
      if (coloring.colorAt(x, y) !== null) {
        painted.push(at(x, y));
      }
    }
  }
  return painted;
}

/** Zabarvené pixely vlevo od čáry (x do 149). */
function paintedLeftOfLineCount(coloring: Coloring, regions: RegionMap): number {
  let painted = 0;
  for (let y = 0; y < regions.height; y += 1) {
    for (let x = 0; x < 150; x += 1) {
      if (coloring.colorAt(x, y) !== null) {
        painted += 1;
      }
    }
  }
  return painted;
}

describe('#204 AC1: dosah štětce se ořízne čarou', () => {
  it('nedotažená čára nechá obě strany jednou oblastí (obrázek se nemění)', () => {
    const regions = openLine();
    expect(regionAt(regions, 140, 150)).toBe(regionAt(regions, 160, 150));
  });

  it('tah podél čáry zleva každým nástrojem zabarví jen levou stranu, pravá strana v dosahu zůstane prázdná', () => {
    const regions = openLine();
    for (const tool of PAINTING_TOOLS) {
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, [at(144, 190), at(144, 90)], tool);
      expect(paintedRightOfLine(coloring, regions), tool).toEqual([]);
      expect(paintedLeftOfLineCount(coloring, regions), `${tool}: levá strana`).toBeGreaterThan(0);
    }
  });

  it('guma podél čáry zleva vygumuje jen levou stranu, pravá strana zůstane vybarvená', () => {
    const regions = openLine();
    const colors = new Uint8Array(regions.width * regions.height).fill(PAINT_COLOR);
    const coloring = createColoring(regions, { colors });
    paintStroke(coloring, regions, [at(144, 190), at(144, 90)], 'eraser');
    const erasedRight: Point[] = [];
    for (let y = 60; y < regions.height; y += 1) {
      for (let x = 152; x < regions.width; x += 1) {
        if (coloring.colorAt(x, y) === null) {
          erasedRight.push(at(x, y));
        }
      }
    }
    expect(erasedRight).toEqual([]);
    expect(coloring.colorAt(144, 150), 'levá strana vygumovaná').toBeNull();
  });

  it('tah začatý na čáře u nedotaženého konce nepřebarví druhou stranu', () => {
    const regions = openLine();
    // Nejtlustší štětec: prst na čáře 15 px pod jejím koncem, tah doleva.
    const brush = createColoring(regions);
    paintStroke(brush, regions, [at(150.5, 75), at(140, 75)]);
    expect(paintedRightOfLine(brush, regions), 'brush').toEqual([]);
    expect(brush.colorAt(145, 75), 'brush: levá strana').toBe(PAINT_COLOR);
    // Všechny nástroje: 30 px pod koncem čáry, kam kolem konce nedosáhne ani sprej.
    for (const tool of PAINTING_TOOLS) {
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, [at(150.5, 90), at(140, 90)], tool);
      expect(paintedRightOfLine(coloring, regions), tool).toEqual([]);
    }
  });

  it('rychlý šikmý tah duhou i sprejem podél čáry nepřebarví druhou stranu (jen jeden úsek dráhy)', () => {
    const regions = openLine();
    for (const tool of ['rainbow', 'spray', 'brush'] as const) {
      const coloring = createColoring(regions);
      paintStroke(coloring, regions, [at(144, 120), at(100, 64)], tool);
      expect(paintedRightOfLine(coloring, regions), tool).toEqual([]);
      expect(paintedLeftOfLineCount(coloring, regions), `${tool}: levá strana`).toBeGreaterThan(0);
    }
  });

  it('tah, který obejde konec čáry, barví dál i na druhé straně', () => {
    const regions = openLine();
    const coloring = createColoring(regions);
    paintStroke(coloring, regions, [at(144, 150), at(144, 40), at(157, 40), at(157, 150)]);
    expect(coloring.colorAt(149, 120), 'levá strana').toBe(PAINT_COLOR);
    expect(coloring.colorAt(152, 120), 'pravá strana').toBe(PAINT_COLOR);
  });

  it('kolem konce čáry štětec dosáhne i za čáru, jen kam se dá dojít uvnitř jeho dosahu', () => {
    const regions = openLine();
    const coloring = createColoring(regions);
    // Ťuknutí 4 px nad koncem čáry: za čáru se dá dojít kolem konce.
    paintStroke(coloring, regions, [at(146, 56)]);
    expect(coloring.colorAt(153, 61), 'těsně za koncem čáry').toBe(PAINT_COLOR);
    // Ťuknutí níž u čáry: za čáru by se šlo jen kolem konce, mimo dosah.
    const lower = createColoring(regions);
    paintStroke(lower, regions, [at(146, 100)]);
    expect(lower.colorAt(153, 100), 'za čárou').toBeNull();
    expect(lower.colorAt(149, 100), 'před čárou').toBe(PAINT_COLOR);
  });
});

/**
 * Časový limit testu přes všechny obrysy PNG: 18 obrysů od #218 trvá asi
 * 23 s, společný limit 20 s (`vite.config.ts`) by nestačil.
 */
const ALL_OUTLINES_TIMEOUT_MS = 60_000;

/** Rozestup ťuknutí po omalovánce v pixelech. */
const TAP_SPACING = 32;

/**
 * Pixely, kam se z místa ťuknutí `tap` dá dojít přes hrany pixelů bez
 * překročení čáry a bez vystoupení z dosahu štětce: středy pixelů nejvýš
 * poloměr + 1 px od místa ťuknutí (1 px rezerva na zaokrouhlení jako
 * u měření šířky stopy v `outlineFixtures.ts`). Vlastní výpočet testu.
 */
function reachableFrom(regions: RegionMap, tap: Point, radius: number): Set<number> {
  const region = regionAt(regions, tap.x, tap.y);
  const limit = radius + 1;
  const start = Math.floor(tap.y) * regions.width + Math.floor(tap.x);
  const reached = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const index = queue.pop() as number;
    const x = index % regions.width;
    const y = (index - x) / regions.width;
    const neighbours: [number, number][] = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    for (const [nx, ny] of neighbours) {
      const next = ny * regions.width + nx;
      if (
        nx >= 0 &&
        ny >= 0 &&
        nx < regions.width &&
        ny < regions.height &&
        !reached.has(next) &&
        regions.regionIds[next] === region &&
        Math.hypot(nx + 0.5 - tap.x, ny + 0.5 - tap.y) <= limit
      ) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  return reached;
}

describe('#204 AC2: na žádné omalovánce barva nepřeteče přes čáru', () => {
  /**
   * Nedotažené čáry nemají jen čtyři omalovánky výše: průzkum ťuknutím
   * nejtlustšího štětce po 8 px (porovnání s malováním před #204) našel
   * místa, kde štětec u konce čáry přetekl, na všech 15 obrysech PNG
   * (zem pod autem, traktorem, hradem a dinosaurem, tykadla motýla,
   * ploutve rybky, peří sovy, …). Proto se tu kontroluje každá omalovánka
   * ťuknutím po celé ploše proti vlastnímu výpočtu dosahu. Domek (SVG) se
   * v Node vykreslit nedá, stejně jako v `outlineLeaks.test.ts`.
   *
   * Upraveno k #218 AC3: kontrolují se všechny obrysy PNG, od #218 18
   * (i stromeček, skřítek a dáreček). Doba testu roste s počtem obrysů
   * (asi 1,3 s na obrys), proto má test vlastní časový limit
   * `ALL_OUTLINES_TIMEOUT_MS` místo společných 20 s.
   */
  it(
    'ťuknutí nejtlustším štětcem kdekoli na kterékoli z 18 omalovánek nezabarví pixel, ke kterému se z místa ťuknutí nedá dojít v dosahu štětce bez překročení čáry',
    () => {
      for (const id of OUTLINE_PICTURE_IDS) {
        const regions = regionsOf(id);
        const width = strokeWidthFor('brush', regions.width, 'large');
        const radius = width / 2;
        const coloring = createColoring(regions);
        const beyondLine: string[] = [];
        for (let y = TAP_SPACING / 2; y < regions.height; y += TAP_SPACING) {
          for (let x = TAP_SPACING / 2; x < regions.width; x += TAP_SPACING) {
            const tap = at(x + 0.5, y + 0.5);
            if (regionAt(regions, tap.x, tap.y) === OUTLINE_REGION) {
              continue;
            }
            coloring.pointerDown(pointer(1, tap), PAINT_COLOR, 'brush', width);
            coloring.pointerUp(1);
            const change = coloring.takeStrokeChange();
            if (change === null) {
              continue;
            }
            const reachable = reachableFrom(regions, tap, radius);
            const { area } = change;
            for (let py = area.top; py < area.bottom; py += 1) {
              for (let px = area.left; px < area.right; px += 1) {
                const painted = coloring.colorAt(px, py) !== null;
                if (painted && !reachable.has(py * regions.width + px)) {
                  beyondLine.push(`ťuknutí (${x}, ${y}) → pixel (${px}, ${py})`);
                }
              }
            }
            // Ťuknutí se vrátí, další začíná na prázdné omalovánce.
            coloring.restore(change);
          }
        }
        expect(beyondLine.slice(0, 5), `${id}: ${beyondLine.length} pixelů za čarou`).toEqual([]);
      }
    },
    ALL_OUTLINES_TIMEOUT_MS,
  );
});

/** Medián čísel. */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/** Kolikrát se měřený tah opakuje; výsledkem je medián. */
const TIMING_RUNS = 7;

describe('#204 AC4: malování zůstane plynulé', () => {
  it('jedno razítko nejtlustšího štětce u čar trvá v mediánu méně než 1 ms (rámec 60 fps má 16,7 ms)', () => {
    const regions = regionsOf('cat');
    const radius = strokeWidthFor('brush', regions.width, 'large') / 2;
    // Tah sem a tam po nohách a tělem kočky, kde je v dosahu hodně čar.
    const path: Point[] = [];
    for (let round = 0; round < 10; round += 1) {
      path.push(at(360, 660), at(400, 520), at(560, 520), at(600, 660));
    }
    let length = 0;
    for (let index = 1; index < path.length; index += 1) {
      const from = path[index - 1] as Point;
      const to = path[index] as Point;
      length += Math.hypot(to.x - from.x, to.y - from.y);
    }
    // Razítka jdou po čtvrtině šířky stopy (W/4 = poloměr / 2).
    const stamps = Math.ceil(length / (radius / 2));
    const coloring = createColoring(regions);
    // Zahřátí: první tah založí pole značek.
    paintStroke(coloring, regions, path.slice(0, 2));
    const perStamp: number[] = [];
    for (let run = 0; run < TIMING_RUNS; run += 1) {
      const started = performance.now();
      paintStroke(coloring, regions, path);
      perStamp.push((performance.now() - started) / stamps);
    }
    expect(median(perStamp), `ms na razítko (${stamps} razítek)`).toBeLessThan(1);
  });
});
