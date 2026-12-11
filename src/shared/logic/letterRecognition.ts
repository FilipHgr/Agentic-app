/**
 * Rozpoznání velkého písmene napsaného prstem (#222). Běží jen v zařízení:
 * zápis se porovná se vzory veřejné sady UJI Pen Characters
 * (`letterTemplates.ts`) dvěma měřítky a sečtou se:
 * - pořadí bodů: tahy spojené za sebou a převzorkované po délce; u vzoru se
 *   zkusí všechna pořadí a směry tahů, takže na pořadí ani směru nezáleží,
 * - mračno bodů: jen body tahů bez pořadí (průměrná vzdálenost k nejbližšímu
 *   bodu druhého zápisu oběma směry).
 * Každé písmeno dostane nejlepší výsledek ze svých vzorů. Zápis, který se
 * žádnému písmenu nepodobá dost, je čmáranice. Čistý TypeScript bez Phaseru.
 */

import type { Stroke } from './strokes';
import { LETTER_TEMPLATES, LETTER_TEMPLATE_ALPHABET } from './letterTemplates';

/** Kolik bodů má zápis po převzorkování. */
const SAMPLE_POINTS = 48;

/**
 * Druhé nejpodobnější písmeno se přijme, když je jeho vzdálenost nejvýš
 * o tuto část horší než u prvního (#222 AC3: podobná písmena jako P/F nebo
 * U/V dítě netrestají, jasně jiné písmeno se nepřijme).
 */
export const SECOND_LETTER_MARGIN = 0.2;

/**
 * Součet obou vzdáleností (v jednotkách delší strany zápisu), nad kterým se
 * zápis nepodobá žádnému písmenu a jde o čmáranici (#222 AC3 c).
 */
export const MAX_LETTER_DISTANCE = 0.34;

type Point = readonly [number, number];

interface LetterTemplate {
  readonly letter: string;
  readonly writer: number;
  readonly strokeCount: number;
  /** Pořadí bodů pro každé pořadí a směr tahů. */
  readonly sequences: readonly (readonly Point[])[];
  readonly cloud: readonly Point[];
}

/** Volby pro testy: vynechat vzory jednoho pisatele (měření bez téhož pisatele). */
export interface LetterRecognitionOptions {
  readonly excludeWriter?: number;
}

/** Výsledek porovnání: písmena od nejpodobnějšího a vzdálenost nejlepšího. */
export interface LetterRanking {
  readonly letters: readonly string[];
  /** Vzdálenost každého písmene ve stejném pořadí jako `letters`. */
  readonly distances: readonly number[];
  readonly bestDistance: number;
}

let decoded: readonly LetterTemplate[] | undefined;

/** Bez opakovaných stejných bodů a bez prázdných tahů. */
function cleanStrokes(strokes: readonly (readonly Point[])[]): Point[][] {
  const result: Point[][] = [];
  for (const stroke of strokes) {
    const cleaned: Point[] = [];
    for (const point of stroke) {
      const last = cleaned[cleaned.length - 1];
      if (last === undefined || last[0] !== point[0] || last[1] !== point[1]) {
        cleaned.push(point);
      }
    }
    if (cleaned.length > 0) {
      result.push(cleaned);
    }
  }
  return result;
}

function pathLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1] as Point;
    const current = points[index] as Point;
    length += Math.hypot(current[0] - previous[0], current[1] - previous[1]);
  }
  return length;
}

/** `count` bodů rovnoměrně po délce lomené čáry. */
function resample(points: readonly Point[], count: number): Point[] {
  const first = points[0];
  if (first === undefined) {
    return [];
  }
  const total = pathLength(points);
  if (points.length < 2 || total === 0) {
    return Array.from({ length: count }, () => first);
  }
  const result: Point[] = [];
  let segment = 1;
  let travelled = 0;
  for (let step = 0; step < count; step += 1) {
    const target = (total * step) / (count - 1);
    let start = points[segment - 1] as Point;
    let end = points[segment] as Point;
    let span = Math.hypot(end[0] - start[0], end[1] - start[1]);
    while (segment < points.length - 1 && travelled + span < target) {
      travelled += span;
      segment += 1;
      start = points[segment - 1] as Point;
      end = points[segment] as Point;
      span = Math.hypot(end[0] - start[0], end[1] - start[1]);
    }
    const share = span === 0 ? 0 : Math.min(1, (target - travelled) / span);
    result.push([start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share]);
  }
  return result;
}

/** Posun těžiště do 0, 0 a delší strana zápisu na 1 (poměr stran zůstane). */
function normalize(points: readonly Point[]): Point[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    sumX += x;
    sumY += y;
  }
  const size = Math.max(maxX - minX, maxY - minY) || 1;
  const centerX = sumX / points.length;
  const centerY = sumY / points.length;
  return points.map(([x, y]) => [(x - centerX) / size, (y - centerY) / size]);
}

/** Tahy za sebou (i přes zvednutí prstu) jako jedna řada bodů. */
function sequenceOf(strokes: readonly (readonly Point[])[]): Point[] {
  return normalize(resample(strokes.flat(), SAMPLE_POINTS));
}

/** Body jen po tazích, rozdělené mezi tahy podle délky. */
function cloudOf(strokes: readonly (readonly Point[])[]): Point[] {
  const lengths = strokes.map(pathLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const points: Point[] = [];
  strokes.forEach((stroke, index) => {
    const share = total === 0 ? 1 / strokes.length : (lengths[index] ?? 0) / total;
    points.push(...resample(stroke, Math.max(1, Math.round(SAMPLE_POINTS * share))));
  });
  return normalize(points);
}

/** Všechna pořadí prvků pole. */
function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) {
    return [[...items]];
  }
  const result: T[][] = [];
  items.forEach((item, index) => {
    const rest = [...items.slice(0, index), ...items.slice(index + 1)];
    for (const tail of permutations(rest)) {
      result.push([item, ...tail]);
    }
  });
  return result;
}

/** Každé pořadí tahů a každý směr každého tahu. */
function strokeVariants(strokes: readonly (readonly Point[])[]): Point[][][] {
  const variants: Point[][][] = [];
  for (const order of permutations(strokes)) {
    const flips = 2 ** order.length;
    for (let mask = 0; mask < flips; mask += 1) {
      variants.push(
        order.map((stroke, index) => ((mask >> index) & 1 ? [...stroke].reverse() : [...stroke])),
      );
    }
  }
  return variants;
}

function decodeStrokes(code: string): Point[][] {
  return code.split(' ').map((part) => {
    const points: Point[] = [];
    for (let index = 0; index + 1 < part.length; index += 2) {
      points.push([
        LETTER_TEMPLATE_ALPHABET.indexOf(part.charAt(index)),
        LETTER_TEMPLATE_ALPHABET.indexOf(part.charAt(index + 1)),
      ]);
    }
    return points;
  });
}

function templates(): readonly LetterTemplate[] {
  if (decoded === undefined) {
    decoded = LETTER_TEMPLATES.map(([letter, writer, code]) => {
      const strokes = cleanStrokes(decodeStrokes(code));
      return {
        letter,
        writer,
        strokeCount: strokes.length,
        sequences: strokeVariants(strokes).map(sequenceOf),
        cloud: cloudOf(strokes),
      };
    });
  }
  return decoded;
}

/** Nejvíc tahů, které má některý vzor. */
function maxTemplateStrokes(): number {
  return Math.max(...templates().map((template) => template.strokeCount));
}

/** Průměrná vzdálenost odpovídajících bodů dvou řad. */
function sequenceDistance(a: readonly Point[], b: readonly Point[]): number {
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) {
    const p = a[index] as Point;
    const q = b[index] as Point;
    sum += Math.hypot(p[0] - q[0], p[1] - q[1]);
  }
  return sum / a.length;
}

/** Průměrná vzdálenost od bodů `from` k nejbližšímu bodu `to`. */
function nearestMean(from: readonly Point[], to: readonly Point[]): number {
  let sum = 0;
  for (const [x, y] of from) {
    let best = Infinity;
    for (const [u, v] of to) {
      const distance = (x - u) ** 2 + (y - v) ** 2;
      if (distance < best) {
        best = distance;
      }
    }
    sum += Math.sqrt(best);
  }
  return sum / from.length;
}

function cloudDistance(a: readonly Point[], b: readonly Point[]): number {
  return nearestMean(a, b) + nearestMean(b, a);
}

/**
 * Písmena seřazená od nejpodobnějšího zápisu; `null`, když zápis nemá žádný
 * bod. Vzdálenost písmene je součet nejlepšího pořadí bodů a nejlepšího
 * mračna bodů z jeho vzorů.
 */
export function rankLetters(
  strokes: readonly Stroke[],
  options: LetterRecognitionOptions = {},
): LetterRanking | null {
  const cleaned = cleanStrokes(
    strokes.map((stroke) => stroke.map((point) => [point.x, point.y] as const)),
  );
  if (cleaned.length === 0) {
    return null;
  }
  const sequence = sequenceOf(cleaned);
  const cloud = cloudOf(cleaned);
  const bestSequence = new Map<string, number>();
  const bestCloud = new Map<string, number>();
  for (const template of templates()) {
    if (template.writer === options.excludeWriter) {
      continue;
    }
    let sequenceBest = bestSequence.get(template.letter) ?? Infinity;
    for (const variant of template.sequences) {
      sequenceBest = Math.min(sequenceBest, sequenceDistance(sequence, variant));
    }
    bestSequence.set(template.letter, sequenceBest);
    const cloudBest = Math.min(
      bestCloud.get(template.letter) ?? Infinity,
      cloudDistance(cloud, template.cloud),
    );
    bestCloud.set(template.letter, cloudBest);
  }
  // Víc tahů, než má kterýkoli vzor (E ze 4 čar): pořadí bodů přes zvednutí
  // prstu se se vzory nedá porovnat, rozhodne jen mračno bodů (dvakrát, aby
  // vzdálenost byla ve stejném měřítku jako součet obou měřítek).
  const cloudOnly = cleaned.length > maxTemplateStrokes();
  const scored = [...bestSequence.entries()].map(([letter, distance]) => {
    const cloudDistanceBest = bestCloud.get(letter) ?? Infinity;
    return {
      letter,
      distance: cloudOnly ? 2 * cloudDistanceBest : distance + cloudDistanceBest,
    };
  });
  scored.sort((a, b) => a.distance - b.distance);
  return {
    letters: scored.map((entry) => entry.letter),
    distances: scored.map((entry) => entry.distance),
    bestDistance: scored[0]?.distance ?? Infinity,
  };
}

/**
 * Přijme zápis jako písmeno `needed`: potřebné písmeno je mezi
 * nejpodobnější, nebo druhé s vzdáleností nejvýš o `SECOND_LETTER_MARGIN`
 * horší, a zápis není čmáranice (#222 AC3).
 */
export function acceptsLetter(
  strokes: readonly Stroke[],
  needed: string,
  options: LetterRecognitionOptions = {},
): boolean {
  const ranking = rankLetters(strokes, options);
  if (ranking === null || ranking.bestDistance > MAX_LETTER_DISTANCE) {
    return false;
  }
  const [first, second] = ranking.letters;
  const [firstDistance = Infinity, secondDistance = Infinity] = ranking.distances;
  if (first === needed) {
    return true;
  }
  return second === needed && secondDistance <= firstDistance * (1 + SECOND_LETTER_MARGIN);
}

/** Nejčastější počet tahů písmene ve vzorech (#222 AC2: čekání na další tah). */
export function usualStrokeCount(letter: string): number {
  const counts = new Map<number, number>();
  for (const template of templates()) {
    if (template.letter === letter) {
      counts.set(template.strokeCount, (counts.get(template.strokeCount) ?? 0) + 1);
    }
  }
  let best = 1;
  let bestCount = 0;
  for (const [strokeCount, count] of counts) {
    if (count > bestCount || (count === bestCount && strokeCount < best)) {
      best = strokeCount;
      bestCount = count;
    }
  }
  return best;
}
