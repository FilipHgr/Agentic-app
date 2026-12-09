/**
 * Vlastní sady barev nástrojů Omalovánek (#116, schválená tabulka v2).
 * Každý z 8 malovacích nástrojů má v kroku barev 14 barev (#219): na
 * místech 1 až 12 je místo k stejný druh barvy jako barva štětce na místě
 * k (kde se nástroj od štětce neliší, má barvu štětce), na 13. místě je
 * zlatá a na 14. stříbrná, u všech nástrojů stejné.
 *
 * Čísla barev: 0 až 11 jsou barvy štětce (`PALETTE`) a zůstávají, nové
 * barvy dostanou čísla 12 a dál po sloupcích tabulky (fix, pastelka,
 * razítkový, puntíkový, proužkový fix, třpytky, sprej) a v každém sloupci
 * po místech. Pořadí se nesmí měnit, čísla jsou v uložených obrázcích.
 * Proto zůstávají zlatá a stříbrná ve sloupci třpytek na 3. a 11. místě
 * (dávají jim čísla barev jako před #219), v sadě třpytek je ale na těchto
 * místech barva štětce a zlatá se stříbrnou jsou na 13. a 14. místě.
 * Formát p4 (#115) zná 64 barev, víc jich tabulka mít nesmí.
 * Čistý TypeScript bez Phaseru.
 */

import { PALETTE } from './palette';
import type { ColorToolId } from './toolColors';

/** Jedna barva hry: odstín `#RRGGBB`. */
export interface GameColor {
  readonly hex: string;
}

/** Kolik barev má krok barev každého nástroje (#100, #116 AC1, od #219 14). */
export const COLOR_STEP_SIZE = 14;

/** Zlatá a stříbrná (#219 AC1): odstíny třpytek z #116, u všech nástrojů na 13. a 14. místě. */
export const GOLD_HEX = '#C9A227';
export const SILVER_HEX = '#8D9FC3';
const METAL_HEXES: readonly string[] = [GOLD_HEX, SILVER_HEX];

/**
 * Sloupce tabulky v2 bez štětce v pořadí čísel nových barev. `null` je
 * stejná barva jako štětec na stejném místě (znak „=“ v tabulce).
 */
const OTHER_TOOL_COLUMNS: readonly (readonly [ColorToolId, readonly (string | null)[]])[] = [
  // Fix: tmavší a sytější.
  [
    'marker',
    [
      '#A8000C',
      null,
      null,
      '#00843C',
      '#0040DD',
      '#720C93',
      null,
      null,
      '#AB005D',
      null,
      null,
      null,
    ],
  ],
  // Pastelka: tlumené odstíny.
  [
    'crayon',
    [
      null,
      '#E9762B',
      null,
      '#5E9E3A',
      '#3D74C4',
      '#9B6AC0',
      '#8A5A35',
      null,
      null,
      null,
      null,
      null,
    ],
  ],
  // Razítkový fix.
  [
    'stamp',
    [null, '#FF7E1A', null, '#1BBBA2', null, '#D63AF9', null, null, null, null, null, '#00A8C6'],
  ],
  // Puntíkový fix: zářivé odstíny.
  [
    'dots',
    [
      '#FC7542',
      null,
      null,
      '#00C08A',
      '#395AFF',
      '#ED3FE4',
      null,
      null,
      '#FF039F',
      null,
      null,
      '#06A2FF',
    ],
  ],
  // Proužkový fix.
  [
    'stripes',
    ['#C7252B', null, null, '#3F9B4A', '#2057A8', null, null, null, null, null, null, '#2E8FD8'],
  ],
  // Třpytky: zlatá (místo 3), bronzová (7) a stříbrná (11). Zlatá a stříbrná
  // tu zůstávají jen kvůli číslům barev, v sadě jsou od #219 na 13. a 14. místě.
  [
    'glitter',
    [
      null,
      null,
      GOLD_HEX,
      null,
      null,
      '#8E44AD',
      '#9C6B30',
      null,
      '#D4708F',
      null,
      SILVER_HEX,
      null,
    ],
  ],
  // Sprej.
  [
    'spray',
    [
      '#FF1F4B',
      '#FF6A00',
      null,
      '#4CBB17',
      '#1E90FF',
      '#9933FF',
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  ],
];

/** Nové barvy (bez barev štětce) v pořadí čísel od 12. */
const NEW_COLORS: readonly GameColor[] = OTHER_TOOL_COLUMNS.flatMap(([, column]) =>
  column.flatMap((hex) => (hex === null ? [] : [{ hex }])),
);

/** Všechny barvy hry: čísla 0 až 11 barvy štětce, od 12 nové barvy sad (46 barev). */
export const ALL_COLORS: readonly GameColor[] = [...PALETTE, ...NEW_COLORS];

/** Kolik barev hra zná. */
export const ALL_COLOR_COUNT: number = ALL_COLORS.length;

/** Odstín barvy číslo `color`, nebo `undefined` u barvy, kterou hra nezná. */
export function colorHex(color: number): string | undefined {
  return ALL_COLORS[color]?.hex;
}

/** Číslo barvy s odstínem `hex` (první výskyt). */
function colorNumberOf(hex: string): number {
  return ALL_COLORS.findIndex((color) => color.hex === hex);
}

/** Barvy štětce 0 až 11 (místa 1 až 12 tabulky). */
const BRUSH_COLORS: readonly number[] = PALETTE.map((_, index) => index);

/** Zlatá a stříbrná jako čísla barev, za místy tabulky u každého nástroje (#219 AC1). */
const METAL_COLORS: readonly number[] = METAL_HEXES.map(colorNumberOf);

/** Je barva `hex` zlatá nebo stříbrná? */
function isMetalHex(hex: string): boolean {
  return METAL_HEXES.includes(hex);
}

/**
 * Sloupec nástroje jako čísla barev; „=“ je barva štětce na stejném místě.
 * Zlatá a stříbrná ve sloupci (třpytky) dají místo sebe barvu štětce, aby
 * v kroku barev nebyly dvakrát (#219 AC1).
 */
function placesOf(column: readonly (string | null)[]): readonly number[] {
  return column.map((hex, place) =>
    hex === null || isMetalHex(hex) ? (BRUSH_COLORS[place] ?? 0) : colorNumberOf(hex),
  );
}

/** Sada nástroje `tool`: místa tabulky (štětec barvy 0 až 11), za nimi zlatá a stříbrná. */
function toolSet(tool: ColorToolId): readonly number[] {
  const column = OTHER_TOOL_COLUMNS.find(([columnTool]) => columnTool === tool)?.[1];
  const tablePlaces = column === undefined ? BRUSH_COLORS : placesOf(column);
  return [...tablePlaces, ...METAL_COLORS];
}

function buildToolSets(): Readonly<Record<ColorToolId, readonly number[]>> {
  return {
    brush: toolSet('brush'),
    marker: toolSet('marker'),
    crayon: toolSet('crayon'),
    stamp: toolSet('stamp'),
    dots: toolSet('dots'),
    stripes: toolSet('stripes'),
    glitter: toolSet('glitter'),
    spray: toolSet('spray'),
  };
}

/** Sada každého malovacího nástroje: 14 čísel barev v pořadí míst kroku barev. */
export const TOOL_COLOR_SETS: Readonly<Record<ColorToolId, readonly number[]>> = buildToolSets();

/**
 * Místo barvy `color` v sadě nástroje `tool` (0 až 13), nebo `null`, když
 * ji sada nemá (starší záznam nebo nedávná barva, #116 AC5).
 */
export function placeInSet(tool: ColorToolId, color: number): number | null {
  const place = TOOL_COLOR_SETS[tool].indexOf(color);
  return place < 0 ? null : place;
}

/** Barva na místě `place` sady nástroje `tool`; `undefined` mimo místa. */
export function colorAtPlace(tool: ColorToolId, place: number): number | undefined {
  return Number.isInteger(place) ? TOOL_COLOR_SETS[tool][place] : undefined;
}

/** Je barva číslo `color` zlatá nebo stříbrná (tlačítko s lesklým odleskem, #219 AC6)? */
export function isMetalColor(color: number): boolean {
  return METAL_COLORS.includes(color);
}
