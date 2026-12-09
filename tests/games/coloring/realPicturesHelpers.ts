/// <reference types="vite/client" />
/**
 * Pomůcky pro testy k #128 (pět skutečných omalovánek místo kruhů a hvězdy),
 * #132 (pět dalších omalovánek, celkem 11), #151 (prázdný papír na
 * 1. místě, celkem 12 náhledů), #152 (pět dalších omalovánek na konci,
 * celkem 17 náhledů na 2 stránkách výběru) a #218 (vánoční stromeček,
 * skřítek a dáreček na konci, celkem 20 náhledů).
 *
 * Obrysy jsou soubory `src/games/coloring/pictures/<id>.png` (doporučení
 * k otázce 1: PNG s paletou a 16 úrovněmi průhlednosti). Testy je čtou přes
 * `import.meta.glob` s `?inline` jako dlaždice v #122 a rozloží je na
 * oblasti stejně jako hra: hra obrys vykreslí do plátna 1024 × 768 a z jeho
 * RGBA snímku spočítá `buildRegionMap(outlineFromImage(snímek))`. Snímek
 * tady vznikne přímo ze souboru (`decodePng` z `pngReader.mjs`, jen
 * vestavěný `zlib`), obrys má přesně rozměr plátna, takže se nic nezmenšuje.
 */

import { NO_COLOR, createColoring } from '../../../src/games/coloring/logic/coloring';
import { buildRegionMap, outlineFromImage } from '../../../src/games/coloring/logic/regionMap';
import type { RegionMap } from '../../../src/games/coloring/logic/regionMap';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import { decodePng } from './pngReader.mjs';
import type { DecodedPng } from './pngReader.mjs';
import { at, stroke } from './strokeHelpers';

/** Pět omalovánek z #128 v pořadí sady (AC1), schválně opsané, ne konstanta z kódu. */
export const NEW_PICTURE_IDS = ['cat', 'dog', 'car', 'butterfly', 'fish'] as const;

/**
 * Pět omalovánek z #132 v pořadí sady (AC1 a otázka 6): moře, mořská panna,
 * duha, vánoční baňka, jednorožec. Schválně opsané, ne konstanta z kódu.
 */
export const SECOND_SET_IDS = ['sea', 'mermaid', 'rainbow', 'ornament', 'unicorn'] as const;

/**
 * Pět omalovánek z #152 v pořadí sady (AC1): dinosaurus, raketa, traktor,
 * hrad, sova. Schválně opsané, ne konstanta z kódu. Jména souborů obrysů
 * jsou `<id>.png` jako u #132.
 */
export const THIRD_SET_IDS = ['dinosaur', 'rocket', 'tractor', 'castle', 'owl'] as const;

/**
 * Tři vánoční omalovánky z #218 v pořadí sady (AC1): stromeček, skřítek,
 * dáreček. Schválně opsané, ne konstanta z kódu. Jména souborů obrysů
 * jsou `<id>.png` jako u #132 a #152.
 */
export const CHRISTMAS_SET_IDS = ['tree', 'elf', 'gift'] as const;

/**
 * Všechny omalovánky s obrysem PNG v pořadí sady: 10 souborů od #132 AC3,
 * od #152 AC2 15 (pět nových z #152 na konci), od #218 AC2 18 (tři
 * vánoční na konci).
 */
export const OUTLINE_PICTURE_IDS = [
  ...NEW_PICTURE_IDS,
  ...SECOND_SET_IDS,
  ...THIRD_SET_IDS,
  ...CHRISTMAS_SET_IDS,
] as const;

/** Sada před #132: domek a pět omalovánek z #128 na pozicích 1–6, všechny verze 1. */
export const FIRST_SIX_SET: readonly PictureIdentity[] = [
  { id: 'house', version: 1 },
  ...NEW_PICTURE_IDS.map((id) => ({ id, version: 1 })),
];

/**
 * Prázdný papír na volné kreslení (#151): bez obrysu, v sadě na 1. místě.
 * Označení je navržené v testech #151 (`paper` verze 1), schválně opsané,
 * ne konstanta z kódu.
 */
export const PAPER: PictureIdentity = { id: 'paper', version: 1 };

/** Pět omalovánek z #152 v pořadí sady, všechny s vlastním označením verze 1 (AC1). */
export const THIRD_SET: readonly PictureIdentity[] = THIRD_SET_IDS.map((id) => ({
  id,
  version: 1,
}));

/** Tři vánoční omalovánky z #218 v pořadí sady, každá s vlastním označením verze 1 (AC1). */
export const CHRISTMAS_SET: readonly PictureIdentity[] = CHRISTMAS_SET_IDS.map((id) => ({
  id,
  version: 1,
}));

/**
 * Sada ve hře před #152 v pořadí náhledů: papír (#151) a 11 omalovánek
 * z #128 a #132, schválně opsaná. S ní testy #152 AC1 ověřují, že se
 * dosavadní omalovánky po rozšíření ukážou stejně.
 */
export const SET_BEFORE_152: readonly PictureIdentity[] = [
  PAPER,
  ...FIRST_SIX_SET,
  ...SECOND_SET_IDS.map((id) => ({ id, version: 1 })),
];

/**
 * Sada ve hře před #218 v pořadí náhledů: papír a 16 omalovánek z #128,
 * #132 a #152 (17 náhledů), schválně opsaná. S ní testy #218 AC1
 * ověřují, že se dosavadní omalovánky po rozšíření ukážou stejně.
 */
export const SET_BEFORE_218: readonly PictureIdentity[] = [...SET_BEFORE_152, ...THIRD_SET];

/**
 * Omalovánky s obrysem v pořadí sady: 11 od #132 AC1 (prvních 6 a pět
 * nových na konci), od #152 AC1 16 (pět dalších na konci), od #218 AC1
 * 19 (tři vánoční na konci), verze 1.
 */
export const OUTLINE_SET: readonly PictureIdentity[] = [
  ...SET_BEFORE_218.slice(1),
  ...CHRISTMAS_SET,
];

/**
 * Celá sada ve hře v pořadí náhledů. Od #151 AC1 je na 1. místě papír
 * a 11 omalovánek s obrysem se posunulo o jedno místo (před #151 byla
 * sada jen 11 omalovánek). Od #152 AC1 je na konci pět dalších
 * omalovánek, celkem 17 náhledů. Od #218 AC1 jsou na konci tři vánoční
 * omalovánky, celkem 20 náhledů.
 */
export const EXPECTED_SET: readonly PictureIdentity[] = [PAPER, ...OUTLINE_SET];

/** Rozměr obrysu a vrstvy barev v malování (AC2). */
export const OUTLINE_WIDTH = 1024;
export const OUTLINE_HEIGHT = 768;

/** Barva čáry obrysu (AC2) jako RGB. */
export const LINE_RGB: readonly [number, number, number] = [0x1d, 0x1d, 0x1f];

/** Soubory ve složce obrázků omalovánek: jméno souboru → obsah jako adresa `data:`. */
export const PICTURE_FILES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/games/coloring/pictures/*', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [path.replace('../../../src/games/coloring/pictures/', ''), dataUrl]),
);

/** Bajty souboru z adresy `data:` v base64. */
export function bytesOfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** Jméno souboru obrysu nové omalovánky. */
export function outlineFileName(id: string): string {
  return `${id}.png`;
}

/** Bajty obrysu nové omalovánky, nebo `null`, když soubor není. */
export function outlineBytes(id: string): Uint8Array | null {
  const dataUrl = PICTURE_FILES[outlineFileName(id)];
  return dataUrl === undefined ? null : bytesOfDataUrl(dataUrl);
}

/** Přečtený obrys a jeho mapa oblastí, jak ji spočítá hra. */
export interface ReadOutline {
  readonly png: DecodedPng;
  readonly regions: RegionMap;
}

/** Obrys a mapa oblastí z bajtů PNG. */
export function readOutline(bytes: Uint8Array): ReadOutline {
  const png = decodePng(bytes);
  const regions = buildRegionMap(outlineFromImage(png));
  return { png, regions };
}

const readCache = new Map<string, ReadOutline | null>();

/** Obrys nové omalovánky (načte se jednou), `null`, když soubor není. */
export function outlineOf(id: string): ReadOutline | null {
  if (!readCache.has(id)) {
    const bytes = outlineBytes(id);
    readCache.set(id, bytes === null ? null : readOutline(bytes));
  }
  return readCache.get(id) ?? null;
}

/** Velikost každé oblasti v pixelech; index je číslo oblasti, 0 (obrys) se nepočítá. */
export function regionSizes(regions: RegionMap): number[] {
  const sizes = new Array<number>(regions.regionCount + 1).fill(0);
  for (const region of regions.regionIds) {
    sizes[region] = (sizes[region] ?? 0) + 1;
  }
  return sizes;
}

/** Pixel uprostřed oblasti `region` v pořadí po řádcích (prostřední z jejích pixelů). */
export function pixelInRegion(regions: RegionMap, region: number): { x: number; y: number } {
  const pixels: number[] = [];
  regions.regionIds.forEach((value, index) => {
    if (value === region) {
      pixels.push(index);
    }
  });
  const index = pixels[Math.floor(pixels.length / 2)] ?? 0;
  return { x: index % regions.width, y: Math.floor(index / regions.width) };
}

/** Výsledek tahu: kolik pixelů se zabarvilo a kolik z nich mimo oblast, kde tah začal. */
export interface StrokeSpill {
  readonly painted: number;
  readonly outside: number;
}

/**
 * Dítě začne tah štětcem uprostřed oblasti `region` a táhne prst přes celý
 * obrázek do nejvzdálenějšího rohu a zpátky. Vrátí, kolik pixelů se
 * zabarvilo a kolik z nich leží mimo oblast tahu.
 */
export function strokeAcrossPicture(regions: RegionMap, region: number): StrokeSpill {
  const coloring = createColoring(regions);
  const start = pixelInRegion(regions, region);
  const corner = at(
    start.x < regions.width / 2 ? regions.width - 1 : 0,
    start.y < regions.height / 2 ? regions.height - 1 : 0,
  );
  const begin = at(start.x + 0.5, start.y + 0.5);
  stroke(coloring, [begin, corner, begin], 0);
  let painted = 0;
  let outside = 0;
  coloring.colorLayer().forEach((value, index) => {
    if (value === NO_COLOR) {
      return;
    }
    painted += 1;
    if (regions.regionIds[index] !== region) {
      outside += 1;
    }
  });
  return { painted, outside };
}
