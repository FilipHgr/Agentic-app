/**
 * Dosah tahu oříznutý čarou (#204). U nedotažené čáry (noha kočky, pejska,
 * jednorožce, dinosaura) jsou obě strany čáry jedna oblast, takže samotný
 * ořez do oblasti tahu by tlustý štětec u konce čáry pustil i na druhou
 * stranu. Proto razítko zabarví jen pixely oblasti, ke kterým se dá z místa
 * tahu dojít bez překročení obrysu (vyplnění přes hrany pixelů, stejně jako
 * oblasti v `regionMap.ts`) a jen uvnitř dosahu: v kruhu razítka (u úseku
 * duhy a spreje v pásu kolem úseku) o 1 px větším, aby zaokrouhlení na
 * pixely nic neutrhlo. Čtvercový fix má dosahem svůj čtverec.
 *
 * Místo tahu je střed razítka (u úseku každé místo úseku v oblasti tahu).
 * Když místo tahu neleží v oblasti tahu:
 * - dosah jde od posledního místa dráhy v oblasti, leží-li v dosahu,
 * - prst na čáře (i tah začatý na čáře) jde od prvního pixelu oblasti
 *   po směru tahu, jinak od nejbližšího pixelu oblasti v dosahu,
 * - prst v jiné oblasti (tah pozadím přes tenkou uzavřenou oblast) barví
 *   celou oblast tahu v dosahu jako dřív (#88 AC3).
 *
 * Uvnitř velké plochy bez obrysu je v dosahu celý kruh (pás), takže
 * nástroje malují přesně jako dřív. Pole značek i zásobník se založí jednou
 * a každé razítko jen zvýší číslo své značky, nic nemaže.
 * Čistý TypeScript bez Phaseru.
 */

import { OUTLINE_REGION } from './regionMap';
import type { RegionMap } from './regionMap';

/** Bod v pixelech mapy oblastí. */
interface ReachPoint {
  readonly x: number;
  readonly y: number;
}

/** Obdélník pixelů včetně pravého a spodního okraje, už oříznutý do mapy. */
export interface ReachBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Kde dosah platí: obdélník razítka nebo úseku, oblast tahu a poloměr
 * dosahu od středu razítka (od úseku). `null` u čtvercového razítka:
 * dosahem je celý obdélník.
 */
export interface ReachArea {
  readonly box: ReachBox;
  readonly region: number;
  readonly radius: number | null;
}

export interface StrokeReach {
  /** Nový tah: zapomene poslední místo dráhy. */
  startStroke(): void;
  /**
   * Označí pixely, kam se dá z bodu `center` dojít uvnitř `area`. Bod
   * `toward` je směr tahu (konec úseku), `null` u razítka bez směru.
   * Vrátí `false`, když nikam.
   */
  markFromPoint(center: ReachPoint, toward: ReachPoint | null, area: ReachArea): boolean;
  /**
   * Označí pixely, kam se dá dojít uvnitř `area` z kteréhokoli místa
   * úsečky `from`–`to`. Vrátí `false`, když nikam.
   */
  markFromSegment(from: ReachPoint, to: ReachPoint, area: ReachArea): boolean;
  /** Je pixel `index` v dosahu posledního označení? */
  isReached(index: number): boolean;
}

/** Krok v pixelech, po kterém se na úsečce hledají místa v oblasti. */
const SEGMENT_SEED_STEP = 1;

/** O kolik pixelů je dosah větší než stopa, aby zaokrouhlení na pixely nic neutrhlo. */
const LIMIT_MARGIN = 1;

/** Největší číslo značky; pak se pole značek vymaže a čísluje znovu. */
const LAST_MARK = 0xffffffff;

/** Žádný pixel. */
const NO_PIXEL = -1;

export function createStrokeReach(regions: RegionMap): StrokeReach {
  const { width, height, regionIds } = regions;
  /** Číslo značky posledního dosahu u každého pixelu; založí se při prvním razítku. */
  let marks: Uint32Array | null = null;
  let mark = 0;
  /** Zásobník vyplňování; roste jen tehdy, když je obdélník větší než kdykoli dřív. */
  let pending = new Int32Array(0);
  /** Pixel posledního místa dráhy tahu, které leželo v oblasti tahu. */
  let anchor = NO_PIXEL;

  // Pás dosahu právě označovaného razítka (úsečka a čtverec poloměru);
  // čísla místo objektu, aby razítko nic nezakládalo.
  let hasLimit = false;
  let limitX = 0;
  let limitY = 0;
  let limitDX = 0;
  let limitDY = 0;
  let limitLengthSquared = 0;
  let limitRadiusSquared = 0;

  const setLimit = (from: ReachPoint, to: ReachPoint, radius: number | null): void => {
    hasLimit = radius !== null;
    limitX = from.x;
    limitY = from.y;
    limitDX = to.x - from.x;
    limitDY = to.y - from.y;
    limitLengthSquared = limitDX * limitDX + limitDY * limitDY;
    const limitRadius = (radius ?? 0) + LIMIT_MARGIN;
    limitRadiusSquared = limitRadius * limitRadius;
  };

  /** Leží střed pixelu (x, y) v pásu dosahu? */
  const isWithinLimit = (x: number, y: number): boolean => {
    if (!hasLimit) {
      return true;
    }
    const centerX = x + 0.5 - limitX;
    const centerY = y + 0.5 - limitY;
    const projected =
      limitLengthSquared === 0 ? 0 : (centerX * limitDX + centerY * limitDY) / limitLengthSquared;
    const share = Math.max(0, Math.min(1, projected));
    const offsetX = centerX - share * limitDX;
    const offsetY = centerY - share * limitDY;
    return offsetX * offsetX + offsetY * offsetY <= limitRadiusSquared;
  };

  /** Pixel bodu (`pointX`, `pointY`), když leží v mapě, jinak `NO_PIXEL`. */
  const pixelOf = (pointX: number, pointY: number): number => {
    const x = Math.floor(pointX);
    const y = Math.floor(pointY);
    if (!(x >= 0 && y >= 0 && x < width && y < height)) {
      return NO_PIXEL;
    }
    return y * width + x;
  };

  const isInBox = (index: number, box: ReachBox): boolean => {
    const x = index % width;
    const y = (index - x) / width;
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  };

  /** Nové číslo značky pro další dosah; pole značek se založí nebo vymaže až při potřebě. */
  const nextMark = (box: ReachBox): Uint32Array => {
    marks ??= new Uint32Array(width * height);
    if (mark === LAST_MARK) {
      marks.fill(0);
      mark = 0;
    }
    mark += 1;
    const area = (box.right - box.left + 1) * (box.bottom - box.top + 1);
    // Každý pixel přijde do zásobníku nejvýš dvakrát (viz `fill`).
    if (pending.length < 2 * area + 1) {
      pending = new Int32Array(2 * area + 1);
    }
    return marks;
  };

  /**
   * Lze pixel `index` (x, y) přidat do dosahu: je v oblasti, v pásu dosahu
   * a ještě není označený?
   */
  const isOpen = (
    target: Uint32Array,
    index: number,
    x: number,
    y: number,
    region: number,
  ): boolean => target[index] !== mark && regionIds[index] === region && isWithinLimit(x, y);

  /**
   * V řádku `y` mezi `left` a `right` vloží do zásobníku začátek každého
   * souvislého úseku pixelů, které jde přidat do dosahu.
   */
  const pushRuns = (
    target: Uint32Array,
    y: number,
    left: number,
    right: number,
    region: number,
    count: number,
  ): number => {
    let pushed = count;
    let inRun = false;
    for (let x = left; x <= right; x += 1) {
      const open = isOpen(target, y * width + x, x, y, region);
      if (open && !inRun) {
        pending[pushed] = y * width + x;
        pushed += 1;
      }
      inRun = open;
    }
    return pushed;
  };

  /**
   * Vyplní od pixelu `seed` všechny pixely, kam se dá dojít přes hrany
   * uvnitř obdélníku a pásu dosahu (vyplňování po úsecích řádků). Každý
   * pixel se do zásobníku dostane nejvýš dvakrát: z řádku nad ním a z řádku
   * pod ním. Vrátí `false`, když se od `seed` vyplnit nedá.
   */
  const fill = (target: Uint32Array, seed: number, box: ReachBox, region: number): boolean => {
    if (target[seed] === mark) {
      return true;
    }
    const seedX = seed % width;
    if (!isOpen(target, seed, seedX, (seed - seedX) / width, region)) {
      return false;
    }
    pending[0] = seed;
    let count = 1;
    while (count > 0) {
      count -= 1;
      const start = pending[count] ?? 0;
      const x = start % width;
      const y = (start - x) / width;
      if (!isOpen(target, start, x, y, region)) {
        continue;
      }
      let left = x;
      while (left > box.left && isOpen(target, y * width + left - 1, left - 1, y, region)) {
        left -= 1;
      }
      let right = x;
      while (right < box.right && isOpen(target, y * width + right + 1, right + 1, y, region)) {
        right += 1;
      }
      target.fill(mark, y * width + left, y * width + right + 1);
      if (y > box.top) {
        count = pushRuns(target, y - 1, left, right, region, count);
      }
      if (y < box.bottom) {
        count = pushRuns(target, y + 1, left, right, region, count);
      }
    }
    return true;
  };

  /** Celá oblast v obdélníku a pásu dosahu je v dosahu (jako před #204). */
  const markWholeRegion = (target: Uint32Array, box: ReachBox, region: number): boolean => {
    let markedAny = false;
    for (let y = box.top; y <= box.bottom; y += 1) {
      for (let x = box.left; x <= box.right; x += 1) {
        const index = y * width + x;
        if (regionIds[index] === region && isWithinLimit(x, y)) {
          target[index] = mark;
          markedAny = true;
        }
      }
    }
    return markedAny;
  };

  /** První pixel oblasti na cestě od `center` k `toward` v obdélníku a pásu dosahu. */
  const firstTowards = (
    center: ReachPoint,
    toward: ReachPoint,
    box: ReachBox,
    region: number,
  ): number => {
    const length = Math.hypot(toward.x - center.x, toward.y - center.y);
    const steps = Math.ceil(length / SEGMENT_SEED_STEP);
    for (let step = 1; step <= steps; step += 1) {
      const share = step / steps;
      const index = pixelOf(
        center.x + (toward.x - center.x) * share,
        center.y + (toward.y - center.y) * share,
      );
      if (index === NO_PIXEL || !isInBox(index, box)) {
        return NO_PIXEL;
      }
      const x = index % width;
      if (!isWithinLimit(x, (index - x) / width)) {
        return NO_PIXEL;
      }
      if (regionIds[index] === region) {
        return index;
      }
    }
    return NO_PIXEL;
  };

  /** Pixel oblasti v obdélníku a pásu dosahu nejblíž bodu `center`, nebo `NO_PIXEL`. */
  const nearestInLimit = (center: ReachPoint, box: ReachBox, region: number): number => {
    let nearest = NO_PIXEL;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let y = box.top; y <= box.bottom; y += 1) {
      for (let x = box.left; x <= box.right; x += 1) {
        const index = y * width + x;
        if (regionIds[index] !== region || !isWithinLimit(x, y)) {
          continue;
        }
        const dx = x + 0.5 - center.x;
        const dy = y + 0.5 - center.y;
        const distance = dx * dx + dy * dy;
        if (distance < nearestDistance) {
          nearest = index;
          nearestDistance = distance;
        }
      }
    }
    return nearest;
  };

  /**
   * Dosah, když místo tahu `center` neleží v oblasti tahu (viz popis
   * souboru): poslední místo dráhy, na čáře první pixel oblasti po směru
   * tahu nebo nejbližší pixel oblasti, v jiné oblasti celá oblast.
   */
  const markAwayFromPath = (
    target: Uint32Array,
    center: ReachPoint,
    toward: ReachPoint | null,
    area: ReachArea,
  ): boolean => {
    const { box, region } = area;
    if (anchor !== NO_PIXEL && regionIds[anchor] === region && isInBox(anchor, box)) {
      if (fill(target, anchor, box, region)) {
        return true;
      }
    }
    const centerPixel = pixelOf(center.x, center.y);
    const onLine = centerPixel !== NO_PIXEL && regionIds[centerPixel] === OUTLINE_REGION;
    if (!onLine) {
      return markWholeRegion(target, box, region);
    }
    const ahead = toward === null ? NO_PIXEL : firstTowards(center, toward, box, region);
    const seed = ahead === NO_PIXEL ? nearestInLimit(center, box, region) : ahead;
    return seed !== NO_PIXEL && fill(target, seed, box, region);
  };

  /**
   * Pixel místa dráhy (`pointX`, `pointY`), když leží v oblasti tahu
   * a v obdélníku; je to pak nové poslední místo dráhy. Jinak `NO_PIXEL`.
   */
  const seedOnPath = (pointX: number, pointY: number, box: ReachBox, region: number): number => {
    const index = pixelOf(pointX, pointY);
    if (index === NO_PIXEL || regionIds[index] !== region || !isInBox(index, box)) {
      return NO_PIXEL;
    }
    anchor = index;
    return index;
  };

  return {
    startStroke() {
      anchor = NO_PIXEL;
    },

    markFromPoint(center, toward, area) {
      const target = nextMark(area.box);
      setLimit(center, center, area.radius);
      const seed = seedOnPath(center.x, center.y, area.box, area.region);
      if (seed === NO_PIXEL) {
        return markAwayFromPath(target, center, toward, area);
      }
      return fill(target, seed, area.box, area.region);
    },

    markFromSegment(from, to, area) {
      const target = nextMark(area.box);
      setLimit(from, to, area.radius);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.ceil(length / SEGMENT_SEED_STEP));
      let seeded = false;
      for (let step = 0; step <= steps; step += 1) {
        const share = step / steps;
        const seed = seedOnPath(
          from.x + (to.x - from.x) * share,
          from.y + (to.y - from.y) * share,
          area.box,
          area.region,
        );
        if (seed !== NO_PIXEL && fill(target, seed, area.box, area.region)) {
          seeded = true;
        }
      }
      return seeded || markAwayFromPath(target, to, null, area);
    },

    isReached(index) {
      return marks !== null && marks[index] === mark;
    },
  };
}
