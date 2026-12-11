import type { Stroke, StrokePoint } from '../../../src/shared/logic/strokes';
import { lcg } from './letterSamples';

/**
 * Zkreslení zápisu písmene tak, jak píše dítě 5–6 let (#224 AC1). Vše je
 * deterministické: stejné tahy a stejné semínko dají vždy stejný zápis.
 * Na každý zápis se použijí všechna zkreslení najednou, každé s náhodnou
 * velikostí z rozsahu (rovnoměrně):
 * - čáry přetažené nebo nedotažené: u každého tahu se jeden konec
 *   prodlouží ve směru čáry, nebo zkrátí o 10–20 % délky čáry (délka tahu,
 *   u dlouhého tahu jako U nebo S jedním tahem nejvýš velikost zápisu),
 * - mezera mezi tahy, které se mají dotýkat: každý další tah se posune
 *   náhodným směrem o 0–10 % velikosti zápisu,
 * - roztřesená čára: kolmo na čáru vlnění se dvěma vlnami (délka vlny
 *   15–40 % velikosti), výchylka 2–6 % velikosti zápisu,
 * - kostrbatý pomalý tah s hustými body: bod asi každý 1 px a k tomu
 *   drobné chvění 0–0,5 % velikosti,
 * - náklon: otočení kolem středu o −20° až +20°,
 * - roztažení nebo zmáčknutí 0,7–1,4 v jedné ose (vodorovné, nebo svislé),
 * - jiné pořadí a směr tahů: tahy v náhodném pořadí, každý s polovičním
 *   rizikem obráceně.
 * Velikost zápisu je delší strana jeho obdélníku.
 */

/** Rozsahy zkreslení z #224 AC1. */
export const CHILD_DISTORTION = {
  endChange: [0.1, 0.2],
  strokeGap: [0, 0.1],
  wobble: [0.02, 0.06],
  wobbleWavelength: [0.15, 0.4],
  jitter: [0, 0.005],
  slantDegrees: [-20, 20],
  axisScale: [0.7, 1.4],
} as const;

/** Vzdálenost hustých bodů pomalého tahu (CSS px). */
const DENSE_STEP_PX = 1;

/** Kolik prvních čísel generátoru se zahodí (sousední semínka jsou si podobná). */
const WARM_UP_STEPS = 5;

type Random = () => number;
type Range = readonly [number, number];

interface Point {
  x: number;
  y: number;
}

function randomGenerator(seed: number): Random {
  const next = lcg(seed * 7919 + 17);
  for (let step = 0; step < WARM_UP_STEPS; step += 1) {
    next();
  }
  return next;
}

function between(random: Random, [low, high]: Range): number {
  return low + (high - low) * random();
}

function bounds(strokes: readonly (readonly StrokePoint[])[]): {
  centerX: number;
  centerY: number;
  size: number;
} {
  const points = strokes.flat();
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    size: Math.max(maxX - minX, maxY - minY) || 1,
  };
}

function strokeLength(stroke: readonly StrokePoint[]): number {
  let length = 0;
  for (let index = 1; index < stroke.length; index += 1) {
    const a = stroke[index - 1] as StrokePoint;
    const b = stroke[index] as StrokePoint;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return length;
}

/** Body po `step` px po délce tahu (husté body pomalého tahu). */
function densify(stroke: readonly StrokePoint[], step: number): Point[] {
  const first = stroke[0];
  if (first === undefined) {
    return [];
  }
  const result: Point[] = [{ x: first.x, y: first.y }];
  for (let index = 1; index < stroke.length; index += 1) {
    const a = stroke[index - 1] as StrokePoint;
    const b = stroke[index] as StrokePoint;
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const parts = Math.max(1, Math.ceil(span / step));
    for (let part = 1; part <= parts; part += 1) {
      result.push({ x: a.x + ((b.x - a.x) * part) / parts, y: a.y + ((b.y - a.y) * part) / parts });
    }
  }
  return result;
}

/** Tah zkrácený o `cut` px od začátku. */
function trimStart(points: readonly Point[], cut: number): Point[] {
  let travelled = 0;
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1] as Point;
    const b = points[index] as Point;
    travelled += Math.hypot(b.x - a.x, b.y - a.y);
    if (travelled >= cut) {
      return points.slice(index);
    }
  }
  return points.slice(-1);
}

/** Tah prodloužený o `extra` px před začátkem ve směru jeho prvního úseku. */
function extendStart(points: readonly Point[], extra: number): Point[] {
  const first = points[0];
  // Směr podle bodu asi 5 % délky dál, aby ho neurčil jeden roztřesený bod.
  const ahead = points[Math.min(points.length - 1, Math.max(1, Math.round(points.length * 0.05)))];
  if (first === undefined || ahead === undefined) {
    return [...points];
  }
  const span = Math.hypot(ahead.x - first.x, ahead.y - first.y);
  if (span === 0) {
    return [...points];
  }
  const directionX = (first.x - ahead.x) / span;
  const directionY = (first.y - ahead.y) / span;
  const parts = Math.max(1, Math.ceil(extra / DENSE_STEP_PX));
  const added: Point[] = [];
  for (let part = parts; part >= 1; part -= 1) {
    const distance = (extra * part) / parts;
    added.push({ x: first.x + directionX * distance, y: first.y + directionY * distance });
  }
  return [...added, ...points];
}

/** Jeden konec tahu přetažený, nebo nedotažený o 10–20 % délky. */
function changeOneEnd(points: Point[], size: number, random: Random): Point[] {
  // Čára u konce tahu: celý tah, ale u dlouhého tahu (U, S, O jedním
  // tahem) nejvýš velikost zápisu.
  const length = Math.min(strokeLength(points), size);
  const change = length * between(random, CHILD_DISTORTION.endChange);
  const atEnd = random() < 0.5;
  const longer = random() < 0.5;
  const oriented = atEnd ? [...points].reverse() : points;
  const changed = longer ? extendStart(oriented, change) : trimStart(oriented, change);
  return atEnd ? changed.reverse() : changed;
}

/** Vlnění kolmo na čáru a drobné chvění každého bodu. */
function wobble(points: readonly Point[], size: number, random: Random): Point[] {
  const amplitude = size * between(random, CHILD_DISTORTION.wobble);
  const waves = [0, 1].map(() => ({
    length: size * between(random, CHILD_DISTORTION.wobbleWavelength),
    phase: random() * 2 * Math.PI,
  }));
  const jitter = size * between(random, CHILD_DISTORTION.jitter);
  let travelled = 0;
  return points.map((point, index) => {
    const previous = points[Math.max(0, index - 1)] as Point;
    const next = points[Math.min(points.length - 1, index + 1)] as Point;
    travelled += Math.hypot(point.x - previous.x, point.y - previous.y);
    const span = Math.hypot(next.x - previous.x, next.y - previous.y) || 1;
    const normalX = -(next.y - previous.y) / span;
    const normalY = (next.x - previous.x) / span;
    const offset =
      (amplitude / 2) *
      waves.reduce(
        (sum, wave) => sum + Math.sin((2 * Math.PI * travelled) / wave.length + wave.phase),
        0,
      );
    return {
      x: point.x + normalX * offset + (random() * 2 - 1) * jitter,
      y: point.y + normalY * offset + (random() * 2 - 1) * jitter,
    };
  });
}

/** Náhodné pořadí prvků (Fisher–Yates). */
function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    const kept = result[index] as T;
    result[index] = result[other] as T;
    result[other] = kept;
  }
  return result;
}

/** Zápis `strokes` zkreslený jako dětské písmo se semínkem `seed` (#224 AC1). */
export function childWriting(strokes: readonly Stroke[], seed: number): Stroke[] {
  const random = randomGenerator(seed);
  const written = strokes.filter((stroke) => stroke.length > 0);
  if (written.length === 0) {
    return [];
  }
  const { size } = bounds(written);
  const reshaped = written.map((stroke, index) => {
    let points = changeOneEnd(densify(stroke, DENSE_STEP_PX), size, random);
    if (index > 0) {
      const gap = size * between(random, CHILD_DISTORTION.strokeGap);
      const angle = random() * 2 * Math.PI;
      points = points.map((point) => ({
        x: point.x + gap * Math.cos(angle),
        y: point.y + gap * Math.sin(angle),
      }));
    }
    return wobble(points, size, random);
  });
  const { centerX, centerY } = bounds(reshaped);
  const slant = (between(random, CHILD_DISTORTION.slantDegrees) * Math.PI) / 180;
  const scale = between(random, CHILD_DISTORTION.axisScale);
  const scaleX = random() < 0.5 ? scale : 1;
  const scaleY = scaleX === 1 ? scale : 1;
  const transformed = reshaped.map((stroke) =>
    stroke.map((point) => {
      const x = (point.x - centerX) * scaleX;
      const y = (point.y - centerY) * scaleY;
      return {
        x: centerX + x * Math.cos(slant) - y * Math.sin(slant),
        y: centerY + x * Math.sin(slant) + y * Math.cos(slant),
      };
    }),
  );
  return shuffled(transformed, random).map((stroke) =>
    random() < 0.5 ? [...stroke].reverse() : stroke,
  );
}
