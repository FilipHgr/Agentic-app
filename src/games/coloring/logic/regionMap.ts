/**
 * Mapa oblastí omalovánky (#88): obrys se při startu vykreslí do pole
 * pixelů a odsud se rozdělí na uzavřené oblasti. Každý pixel nese číslo
 * oblasti, obrys má 0. Pozadí kolem kreseb je oblast jako ostatní.
 *
 * Oblasti jsou souvislé jen přes hrany pixelů (ne přes rohy), takže ani
 * šikmá čára tlustá 1 px nepustí barvu do vedlejší oblasti.
 *
 * Slabá místa čáry (#201): čára obrysu se místy zúží jen na poloprůhledné
 * pixely pod prahem obrysu (např. tlapka pejska u nohy). Takové pixely
 * nejsou obrys (vybarvují se a obrys zůstane na pohled stejný), ale oblasti
 * přes ně neprotékají: oblast, kterou viditelné pixely čáry rozdělí na dvě
 * části aspoň po `MIN_SPLIT_PART_PIXELS` pixelech, se rozdělí na dvě
 * oblasti. Pixely slabé čáry a drobné kousky dostane nejbližší taková část.
 * Čistý TypeScript bez Phaseru.
 */

/** Číslo „oblasti“ obrysu. Skutečné oblasti mají čísla 1 až `regionCount`. */
export const OUTLINE_REGION = 0;

/** Pixel obrázku s takovou průhledností (0 až 255) a vyšší je obrys. */
const OUTLINE_MIN_ALPHA = 128;

/**
 * Pixel s průhledností aspoň takovou (a pod `OUTLINE_MIN_ALPHA`) je slabé
 * místo čáry (#201): každý viditelný pixel čáry. Obrysy mají 16 úrovní
 * průhlednosti po 17, nejslabší viditelná úroveň je 17.
 */
const FAINT_LINE_MIN_ALPHA = 1;

/**
 * Oblast se slabou čárou rozdělí jen tehdy, když obě části mají aspoň tolik
 * pixelů (#201). Stejná hranice jako nejmenší oblast obrysů (#128 AC2),
 * menší kousky mezi slabými pixely se oblastí nestanou.
 */
const MIN_SPLIT_PART_PIXELS = 50;

/**
 * Obrys po řádcích: 1 = obrys, 0 = volné místo. Nepovinné `faintLine`
 * (#201) má 1 u volných pixelů, které patří ke slabému místu čáry.
 */
export interface OutlineBitmap {
  readonly width: number;
  readonly height: number;
  readonly outline: Uint8Array;
  readonly faintLine?: Uint8Array;
}

/** RGBA snímek obrázku (tvar `ImageData` z plátna). */
export interface OutlineImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;
}

export interface RegionMap {
  readonly width: number;
  readonly height: number;
  /** Kolik je oblastí (bez obrysu). */
  readonly regionCount: number;
  /** Číslo oblasti každého pixelu po řádcích, obrys má `OUTLINE_REGION`. */
  readonly regionIds: Int32Array;
}

/**
 * Obrys ze snímku obrázku: neprůhledný pixel je obrys, průhledný volné
 * místo, poloprůhledný pod prahem obrysu volné místo na slabé čáře (#201).
 */
export function outlineFromImage(image: OutlineImage): OutlineBitmap {
  const pixelCount = image.width * image.height;
  const outline = new Uint8Array(pixelCount);
  const faintLine = new Uint8Array(pixelCount);
  for (let index = 0; index < pixelCount; index += 1) {
    const alpha = image.data[index * 4 + 3] ?? 0;
    outline[index] = alpha >= OUTLINE_MIN_ALPHA ? 1 : 0;
    faintLine[index] = alpha >= FAINT_LINE_MIN_ALPHA && alpha < OUTLINE_MIN_ALPHA ? 1 : 0;
  }
  return { width: image.width, height: image.height, outline, faintLine };
}

/** Pixel, kterému ještě nebyla přidělena část. */
const UNASSIGNED = -1;

/**
 * Rozdělí obrys na oblasti. Každá souvislá část volného místa dostane
 * vlastní číslo; oblast přetnutá slabou čárou (#201) se rozdělí na části.
 * Čísla oblastí jdou v pořadí prvního pixelu po řádcích.
 */
export function buildRegionMap(bitmap: OutlineBitmap): RegionMap {
  const { width, height } = bitmap;
  const parts = labelParts(bitmap);
  const roots = rootsOf(parts);
  const splitRoots = rootsSplitByFaintLines(parts, roots);
  if (splitRoots.length === 0) {
    // Slabá čára žádnou oblast nerozdělila (u většiny obrysů): oblast je
    // celá skupina částí spojených přes slabé pixely.
    return renumber(width, height, parts.ids, roots, parts.count);
  }
  splitAtFaintLines(width, height, parts, roots, splitRoots);
  return renumber(width, height, parts.ids, null, 2 * parts.count);
}

/**
 * Souvislé části (přes hrany) zvlášť z pixelů volného místa a zvlášť ze
 * slabých pixelů čáry. `ids` má číslo části každého pixelu (0 na obrysu),
 * `parents` spojuje sousedící části (hledání skupin se zkracováním cest):
 * skupina spojených částí je oblast bez dělení slabou čárou.
 */
interface Parts {
  readonly ids: Int32Array;
  readonly count: number;
  /** Velikost každé části v pixelech (index je číslo části). */
  readonly sizes: readonly number[];
  /** 1 u části ze slabých pixelů čáry. */
  readonly faint: readonly number[];
  readonly parents: number[];
}

function findRoot(parents: number[], part: number): number {
  let root = part;
  while (parents[root] !== root) {
    root = parents[root] ?? root;
  }
  // Zkrácení cest, aby další hledání bylo rychlé.
  let current = part;
  while (current !== root) {
    const next = parents[current] ?? root;
    parents[current] = root;
    current = next;
  }
  return root;
}

function joinParts(parents: number[], first: number, second: number): void {
  const firstRoot = findRoot(parents, first);
  const secondRoot = findRoot(parents, second);
  if (firstRoot !== secondRoot) {
    parents[Math.max(firstRoot, secondRoot)] = Math.min(firstRoot, secondRoot);
  }
}

/** Očísluje části volného místa a slabé čáry a spojí sousedící části. */
function labelParts(bitmap: OutlineBitmap): Parts {
  const { width, height, outline } = bitmap;
  // Bez slabé čáry (obrys bez snímku) nejsou žádné slabé pixely.
  const faintLine = bitmap.faintLine ?? new Uint8Array(0);
  const pixelCount = width * height;
  const ids = new Int32Array(pixelCount).fill(UNASSIGNED);
  // Zásobník pro vyplňování; každý pixel do něj přijde nejvýš jednou.
  const pending = new Int32Array(pixelCount);
  // Index 0 patří obrysu.
  const sizes = [0];
  const faint = [0];
  const parents = [0];
  let count = 0;

  // Stav právě vyplňované části; `visit` je jedna funkce pro všechny části.
  let part = 0;
  let isFaint = false;
  // Poslední spojená sousední část, aby se stejné spojení neopakovalo.
  let lastJoined = OUTLINE_REGION;
  let pendingCount = 0;
  const visit = (index: number): void => {
    const id = ids[index];
    if (id === UNASSIGNED) {
      if (outline[index] !== 1 && (faintLine[index] === 1) === isFaint) {
        ids[index] = part;
        pending[pendingCount] = index;
        pendingCount += 1;
      }
    } else if (id !== part && id !== lastJoined && id !== OUTLINE_REGION && id !== undefined) {
      joinParts(parents, part, id);
      lastJoined = id;
    }
  };

  for (let start = 0; start < pixelCount; start += 1) {
    if (outline[start] === 1) {
      ids[start] = OUTLINE_REGION;
      continue;
    }
    if (ids[start] !== UNASSIGNED) {
      continue;
    }
    count += 1;
    part = count;
    isFaint = faintLine[start] === 1;
    lastJoined = OUTLINE_REGION;
    parents.push(part);
    ids[start] = part;
    pending[0] = start;
    pendingCount = 1;
    let size = 0;
    while (pendingCount > 0) {
      pendingCount -= 1;
      const index = pending[pendingCount] ?? 0;
      size += 1;
      const x = index % width;
      if (x > 0) {
        visit(index - 1);
      }
      if (x < width - 1) {
        visit(index + 1);
      }
      if (index >= width) {
        visit(index - width);
      }
      if (index < pixelCount - width) {
        visit(index + width);
      }
    }
    sizes.push(size);
    faint.push(isFaint ? 1 : 0);
  }
  return { ids, count, sizes, faint, parents };
}

/** Skupina (oblast bez dělení) každé části; obrys 0 zůstane 0. */
function rootsOf(parts: Parts): Int32Array {
  const roots = new Int32Array(parts.count + 1);
  for (let part = 1; part <= parts.count; part += 1) {
    roots[part] = findRoot(parts.parents, part);
  }
  return roots;
}

/** Velká část volného místa: jádro, ze kterého může vzniknout vlastní oblast. */
function isBigCore(parts: Parts, part: number): boolean {
  return (
    part !== OUTLINE_REGION &&
    parts.faint[part] === 0 &&
    (parts.sizes[part] ?? 0) >= MIN_SPLIT_PART_PIXELS
  );
}

/** Skupiny, ve kterých slabá čára odděluje aspoň dvě velká jádra. */
function rootsSplitByFaintLines(parts: Parts, roots: Int32Array): number[] {
  const bigCores = new Int32Array(parts.count + 1);
  const split: number[] = [];
  for (let part = 1; part <= parts.count; part += 1) {
    if (isBigCore(parts, part)) {
      const root = roots[part] ?? OUTLINE_REGION;
      bigCores[root] = (bigCores[root] ?? 0) + 1;
      if (bigCores[root] === 2) {
        split.push(root);
      }
    }
  }
  return split;
}

/**
 * Rozdělí skupiny `splitRoots` po velkých jádrech (#201): každé velké jádro
 * je vlastní oblast, ostatní pixely skupiny (slabá čára, drobná jádra)
 * dostane nejbližší velké jádro téže skupiny. Ostatní pixely dostanou svou
 * skupinu. Výsledek zapíše do `parts.ids` jako klíče pro `renumber`:
 * skupina má klíč čísla kořene, jádro dělené skupiny `count + jádro`.
 */
function splitAtFaintLines(
  width: number,
  height: number,
  parts: Parts,
  roots: Int32Array,
  splitRoots: readonly number[],
): void {
  const { ids, count } = parts;
  const isSplit = new Uint8Array(count + 1);
  for (const root of splitRoots) {
    isSplit[root] = 1;
  }
  // Skupina každého pixelu, protože `ids` se přepisuje na klíče.
  const pixelRoots = new Int32Array(ids.length);
  const queue = new Int32Array(ids.length);
  let queued = 0;
  for (let index = 0; index < ids.length; index += 1) {
    const part = ids[index] ?? OUTLINE_REGION;
    const root = roots[part] ?? OUTLINE_REGION;
    pixelRoots[index] = root;
    if (isSplit[root] !== 1) {
      ids[index] = root;
    } else if (isBigCore(parts, part)) {
      ids[index] = count + part;
      queue[queued] = index;
      queued += 1;
    } else {
      ids[index] = UNASSIGNED;
    }
  }
  growIntoRest(width, height, pixelRoots, ids, queue, queued);
}

/**
 * Velká jádra dělené skupiny rostou po vrstvách (přes hrany, jen uvnitř své
 * skupiny) do pixelů bez klíče; každý dostane nejbližší jádro.
 */
function growIntoRest(
  width: number,
  height: number,
  pixelRoots: Int32Array,
  keys: Int32Array,
  queue: Int32Array,
  queued: number,
): void {
  let tail = queued;
  const claim = (next: number, index: number): void => {
    if (keys[next] === UNASSIGNED && pixelRoots[next] === pixelRoots[index]) {
      keys[next] = keys[index] ?? UNASSIGNED;
      queue[tail] = next;
      tail += 1;
    }
  };
  for (let head = 0; head < tail; head += 1) {
    const index = queue[head] ?? 0;
    const x = index % width;
    if (x > 0) {
      claim(index - 1, index);
    }
    if (x < width - 1) {
      claim(index + 1, index);
    }
    if (index >= width) {
      claim(index - width, index);
    }
    if (index < width * (height - 1)) {
      claim(index + width, index);
    }
  }
}

/**
 * Očísluje klíče 1, 2, … v pořadí prvního pixelu po řádcích; obrys
 * zůstane 0. Klíč pixelu je `roots[keys[i]]`, nebo `keys[i]`, když `roots`
 * chybí; `largestKey` je největší možný klíč. Přepíše `keys` na čísla oblastí.
 */
function renumber(
  width: number,
  height: number,
  keys: Int32Array,
  roots: Int32Array | null,
  largestKey: number,
): RegionMap {
  // Číslo oblasti podle hodnoty v `keys`; 0 znamená „zatím bez čísla“.
  const numbers = new Int32Array(largestKey + 1);
  // Číslo oblasti podle klíče (u `roots` podle kořene skupiny).
  const keyNumbers = roots === null ? numbers : new Int32Array(largestKey + 1);
  let regionCount = 0;
  for (let index = 0; index < keys.length; index += 1) {
    const value = keys[index] ?? OUTLINE_REGION;
    if (value === OUTLINE_REGION) {
      continue;
    }
    let number = numbers[value] ?? 0;
    if (number === 0) {
      const key = roots === null ? value : (roots[value] ?? value);
      number = keyNumbers[key] ?? 0;
      if (number === 0) {
        regionCount += 1;
        number = regionCount;
        keyNumbers[key] = number;
      }
      numbers[value] = number;
    }
    keys[index] = number;
  }
  return { width, height, regionCount, regionIds: keys };
}

/**
 * Číslo oblasti v bodě (x, y) v pixelech mapy; desetinné souřadnice patří
 * pixelu, ve kterém leží. `OUTLINE_REGION` na obrysu, `null` mimo plochu.
 */
export function regionAt(map: RegionMap, x: number, y: number): number | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  const column = Math.floor(x);
  const row = Math.floor(y);
  if (column < 0 || row < 0 || column >= map.width || row >= map.height) {
    return null;
  }
  return map.regionIds[row * map.width + column] ?? null;
}
