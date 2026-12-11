/**
 * Rozpoznání velkého písmene napsaného prstem (#222, #224). Běží jen
 * v zařízení: zápis se porovná se vzory veřejné sady UJI Pen Characters
 * (`letterTemplates.ts`) dvěma měřítky a sečtou se:
 * - pořadí bodů: tahy spojené za sebou a převzorkované po délce; u vzoru se
 *   zkusí všechna pořadí a směry tahů, takže na pořadí ani směru nezáleží,
 * - mračno bodů se směrem čáry: jen body tahů bez pořadí, u každého bodu
 *   i směr čáry v něm (průměrná vzdálenost k nejpodobnějšímu bodu druhého
 *   zápisu oběma směry). Na počtu tahů ani na mezerách mezi nimi nezáleží.
 * Dětské písmo (#224) bývá nakřivo, roztažené nebo zmáčknuté. Zápis se
 * proto ke každému vzoru nejdřív přizpůsobí: pootočí se nejvýš o
 * `MAX_FIT_ROTATION_DEGREES` a každá osa se roztáhne nebo zmáčkne nejvýš
 * `MAX_FIT_AXIS_SCALE`krát (podle pořadí bodů a pak ještě podle mračna,
 * kde se k bodům hledají nejbližší body vzoru). Větší otočení se nepovolí,
 * aby se nespletla písmena, která se liší jen otočením (C a U, N a Z).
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
 * #224: z 0,2 na 0,3, protože dětské U, G nebo C bývá blízko V, U nebo L.
 * Záměny hlídají hranice #224 AC3 (8 %) a #222 AC3 b (5 %).
 */
export const SECOND_LETTER_MARGIN = 0.3;

/**
 * Vzdálenost (v jednotkách delší strany zápisu), nad kterou se zápis
 * nepodobá žádnému písmenu a jde o čmáranici (#222 AC3 c, #224 AC3).
 * #224: z 0,34 na 0,325, protože přizpůsobení zápisu vzoru přiblíží
 * vzoru i čmáranici; s 0,325 se čmáranice dál odmítnou aspoň v 95 %.
 */
export const MAX_LETTER_DISTANCE = 0.325;

/** Nejvíc o kolik stupňů se zápis při přizpůsobení vzoru pootočí (#224). */
const MAX_FIT_ROTATION_DEGREES = 25;
const MAX_FIT_ROTATION = (MAX_FIT_ROTATION_DEGREES * Math.PI) / 180;

/** Rozptyl osy, pod kterým je zápis v té ose jen čára a neroztahuje se. */
const MIN_AXIS_SPREAD = 1e-6;

/** Nejvíc kolikrát se osa zápisu při přizpůsobení roztáhne nebo zmáčkne (#224). */
const MAX_FIT_AXIS_SCALE = 1.5;

/** Kolikrát se přizpůsobení zpřesní podle nejbližších bodů mračna. */
const CLOUD_FIT_ROUNDS = 2;

/**
 * Váha směru čáry v mračnu: bod se stejnou polohou, ale kolmou čárou je
 * vzdálený jako bod o tuto část velikosti zápisu dál.
 */
const DIRECTION_WEIGHT = 0.25;

/** Body před a za bodem, ze kterých se počítá směr čáry. */
const DIRECTION_REACH = 2;

/**
 * Váha pořadí bodů a mračna ve výsledné vzdálenosti (součet 2, stejné
 * měřítko jako dřív součet obou). Mračno váží víc, protože nezávisí na
 * počtu tahů a lépe snese přetažené a nedotažené čáry dětského písma.
 */
const SEQUENCE_WEIGHT = 0.5;
const CLOUD_WEIGHT = 1.5;

/**
 * U každého písmene se mračno přesně porovná jen s tolika vzory, které
 * jsou podle hrubého odhadu nejpodobnější (rychlost na iPadu, #224 AC4).
 */
const CLOUD_CANDIDATES_PER_LETTER = 10;

/** Každý kolikátý bod vzoru se použije v hrubém odhadu mračna. */
const ROUGH_CLOUD_STEP = 4;

type Point = readonly [number, number];

/** Body mračna a jednotkový směr čáry v každém z nich. */
interface Cloud {
  readonly points: readonly Point[];
  readonly directions: readonly Point[];
}

interface LetterTemplate {
  readonly letter: string;
  readonly writer: number;
  readonly strokeCount: number;
  /** Pořadí bodů pro každé pořadí a směr tahů. */
  readonly sequences: readonly (readonly Point[])[];
  readonly cloud: Cloud;
}

/**
 * Přizpůsobení zápisu vzoru: otočení (kosinus a sinus úhlu) a pak
 * roztažení nebo zmáčknutí každé osy.
 */
interface Fit {
  readonly cos: number;
  readonly sin: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

const NO_FIT: Fit = { cos: 1, sin: 0, scaleX: 1, scaleY: 1 };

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

/**
 * Body jen po tazích, rozdělené mezi tahy podle délky, a směr čáry
 * v každém bodě (z bodů kousek před a za ním, aby ho neurčil jeden
 * roztřesený bod).
 */
function cloudOf(strokes: readonly (readonly Point[])[]): Cloud {
  const lengths = strokes.map(pathLength);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const points: Point[] = [];
  const directions: Point[] = [];
  strokes.forEach((stroke, index) => {
    const share = total === 0 ? 1 / strokes.length : (lengths[index] ?? 0) / total;
    const part = resample(stroke, Math.max(2, Math.round(SAMPLE_POINTS * share)));
    part.forEach((point, at) => {
      const before = part[Math.max(0, at - DIRECTION_REACH)] as Point;
      const after = part[Math.min(part.length - 1, at + DIRECTION_REACH)] as Point;
      points.push(point);
      directions.push(unit(after[0] - before[0], after[1] - before[1]));
    });
  });
  return { points: normalize(points), directions };
}

/** Jednotkový vektor; nulový zůstane nulový (tečka nemá směr). */
function unit(x: number, y: number): Point {
  const length = Math.sqrt(x * x + y * y);
  return length === 0 ? [0, 0] : [x / length, y / length];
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

function limitedScale(value: number): number {
  return Math.min(MAX_FIT_AXIS_SCALE, Math.max(1 / MAX_FIT_AXIS_SCALE, value));
}

/**
 * Přizpůsobení, které co nejvíc přiblíží body `from` k odpovídajícím
 * bodům `to` (metoda nejmenších čtverců): nejdřív otočení (omezené na
 * `MAX_FIT_ROTATION`), pak roztažení os (omezené na `MAX_FIT_AXIS_SCALE`).
 * Svislá nebo vodorovná čára (I, −) se v kolmé ose neroztahuje.
 */
function fitPoints(from: readonly Point[], to: readonly Point[]): Fit {
  let dot = 0;
  let cross = 0;
  for (let index = 0; index < from.length; index += 1) {
    const p = from[index] as Point;
    const q = to[index] as Point;
    dot += p[0] * q[0] + p[1] * q[1];
    cross += p[0] * q[1] - p[1] * q[0];
  }
  const angle = Math.max(-MAX_FIT_ROTATION, Math.min(MAX_FIT_ROTATION, Math.atan2(cross, dot)));
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let xx = 0;
  let xq = 0;
  let yy = 0;
  let yq = 0;
  for (let index = 0; index < from.length; index += 1) {
    const p = from[index] as Point;
    const q = to[index] as Point;
    const x = p[0] * cos - p[1] * sin;
    const y = p[0] * sin + p[1] * cos;
    xx += x * x;
    xq += x * q[0];
    yy += y * y;
    yq += y * q[1];
  }
  return {
    cos,
    sin,
    scaleX: xx > MIN_AXIS_SPREAD ? limitedScale(xq / xx) : 1,
    scaleY: yy > MIN_AXIS_SPREAD ? limitedScale(yq / yy) : 1,
  };
}

function fitPoint(point: Point, fit: Fit): Point {
  return [
    (point[0] * fit.cos - point[1] * fit.sin) * fit.scaleX,
    (point[0] * fit.sin + point[1] * fit.cos) * fit.scaleY,
  ];
}

/** Mračno po přizpůsobení: body i směry čáry (směr se znovu zjednotkuje). */
function fitCloud(cloud: Cloud, fit: Fit): Cloud {
  return {
    points: cloud.points.map((point) => fitPoint(point, fit)),
    directions: cloud.directions.map((direction) => {
      const [x, y] = fitPoint(direction, fit);
      return unit(x, y);
    }),
  };
}

/** Průměrná vzdálenost odpovídajících bodů dvou řad po přizpůsobení `fit`. */
function sequenceDistance(a: readonly Point[], b: readonly Point[], fit: Fit): number {
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) {
    const [x, y] = fitPoint(a[index] as Point, fit);
    const q = b[index] as Point;
    const dx = x - q[0];
    const dy = y - q[1];
    sum += Math.sqrt(dx * dx + dy * dy);
  }
  return sum / a.length;
}

/** Nejlepší pořadí a směr tahů vzoru: vzdálenost a přizpůsobení. */
function bestSequence(
  sequence: readonly Point[],
  template: LetterTemplate,
): { distance: number; fit: Fit } {
  let distance = Infinity;
  let fit = NO_FIT;
  for (const variant of template.sequences) {
    const variantFit = fitPoints(sequence, variant);
    const variantDistance = sequenceDistance(sequence, variant, variantFit);
    if (variantDistance < distance) {
      distance = variantDistance;
      fit = variantFit;
    }
  }
  return { distance, fit };
}

/** Rozdíl směrů dvou čar bez ohledu na směr tahu: 0 stejně, 1 kolmo. */
function directionGap(a: Point, b: Point): number {
  return 1 - Math.abs(a[0] * b[0] + a[1] * b[1]);
}

/**
 * Nejpodobnější bod mračna `to` k bodu `point` se směrem `direction`:
 * jeho pořadí a vzdálenost (poloha a k ní váha rozdílu směru).
 */
function nearestInCloud(
  point: Point,
  direction: Point,
  to: Cloud,
): { index: number; distance: number } {
  let distance = Infinity;
  let index = 0;
  for (let other = 0; other < to.points.length; other += 1) {
    const q = to.points[other] as Point;
    const dx = point[0] - q[0];
    const dy = point[1] - q[1];
    const squared = dx * dx + dy * dy;
    // Směr vzdálenost jen přidává: bod dál než dosud nejlepší nemůže vyhrát.
    if (squared >= distance * distance) {
      continue;
    }
    const value =
      Math.sqrt(squared) +
      DIRECTION_WEIGHT * directionGap(direction, to.directions[other] as Point);
    if (value < distance) {
      distance = value;
      index = other;
    }
  }
  return { index, distance };
}

/** Průměrná vzdálenost bodů `from` (každý `step`-tý) k nejpodobnějším bodům `to`. */
function nearestMean(from: Cloud, to: Cloud, step = 1): number {
  let sum = 0;
  let count = 0;
  for (let index = 0; index < from.points.length; index += step) {
    sum += nearestInCloud(
      from.points[index] as Point,
      from.directions[index] as Point,
      to,
    ).distance;
    count += 1;
  }
  return count === 0 ? Infinity : sum / count;
}

/**
 * Zpřesní přizpůsobení podle mračna: ke každému bodu zápisu se najde
 * nejpodobnější bod vzoru a přizpůsobení se spočítá znovu z těchto dvojic.
 */
function refineFit(cloud: Cloud, template: Cloud, start: Fit): Fit {
  let fit = start;
  for (let round = 0; round < CLOUD_FIT_ROUNDS; round += 1) {
    const moved = fitCloud(cloud, fit);
    const matched = moved.points.map(
      (point, index) =>
        template.points[
          nearestInCloud(point, moved.directions[index] as Point, template).index
        ] as Point,
    );
    fit = fitPoints(cloud.points, matched);
  }
  return fit;
}

/** Vzdálenost mračen oběma směry (každý bod jednoho k nejpodobnějšímu druhého). */
function cloudDistance(cloud: Cloud, template: Cloud, start: Fit): number {
  const fitted = fitCloud(cloud, refineFit(cloud, template, start));
  return nearestMean(fitted, template) + nearestMean(template, fitted);
}

/** Porovnání zápisu s jedním vzorem před přesným porovnáním mračna. */
interface TemplateMatch {
  readonly template: LetterTemplate;
  readonly sequenceDistance: number;
  readonly fit: Fit;
  /**
   * Hrubý odhad: pořadí bodů a mračno jen z každého `ROUGH_CLOUD_STEP`-tého
   * bodu vzoru (ne zápisu, aby na pořadí a směru tahů zápisu nezáleželo).
   */
  readonly roughDistance: number;
}

function matchTemplate(
  sequence: readonly Point[],
  cloud: Cloud,
  template: LetterTemplate,
): TemplateMatch {
  const { distance, fit } = bestSequence(sequence, template);
  const roughDistance =
    SEQUENCE_WEIGHT * distance +
    CLOUD_WEIGHT * nearestMean(template.cloud, fitCloud(cloud, fit), ROUGH_CLOUD_STEP);
  return { template, sequenceDistance: distance, fit, roughDistance };
}

/**
 * Vzdálenost písmene: nejlepší pořadí bodů ze všech jeho vzorů a nejlepší
 * mračno z `CLOUD_CANDIDATES_PER_LETTER` vzorů s nejlepším hrubým odhadem.
 * Při víc tazích, než má kterýkoli vzor (E ze 4 čar), se pořadí bodů přes
 * zvednutí prstu se vzory nedá porovnat a rozhodne jen mračno (s oběma
 * vahami, aby vzdálenost byla ve stejném měřítku).
 */
function letterDistance(
  matches: readonly TemplateMatch[],
  cloud: Cloud,
  cloudOnly: boolean,
): number {
  const sequenceBest = Math.min(...matches.map((match) => match.sequenceDistance));
  const candidates = [...matches]
    .sort((a, b) => a.roughDistance - b.roughDistance)
    .slice(0, CLOUD_CANDIDATES_PER_LETTER);
  const cloudBest = Math.min(
    ...candidates.map((match) => cloudDistance(cloud, match.template.cloud, match.fit)),
  );
  return cloudOnly
    ? (SEQUENCE_WEIGHT + CLOUD_WEIGHT) * cloudBest
    : SEQUENCE_WEIGHT * sequenceBest + CLOUD_WEIGHT * cloudBest;
}

/**
 * Písmena seřazená od nejpodobnějšího zápisu; `null`, když zápis nemá žádný
 * bod. Vzdálenost písmene je vážený součet nejlepšího pořadí bodů
 * a nejlepšího mračna bodů z jeho vzorů.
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
  const matchesByLetter = new Map<string, TemplateMatch[]>();
  for (const template of templates()) {
    if (template.writer === options.excludeWriter) {
      continue;
    }
    const matches = matchesByLetter.get(template.letter) ?? [];
    matches.push(matchTemplate(sequence, cloud, template));
    matchesByLetter.set(template.letter, matches);
  }
  const cloudOnly = cleaned.length > maxTemplateStrokes();
  const scored = [...matchesByLetter.entries()].map(([letter, matches]) => ({
    letter,
    distance: letterDistance(matches, cloud, cloudOnly),
  }));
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
