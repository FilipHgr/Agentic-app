/**
 * Která křížovka je na řadě (#225 AC3, AC4): pořadí se pamatuje v úložišti
 * hry profilu. Chybějící, poškozený nebo nesmyslný záznam (není to celé
 * číslo, je záporné nebo za poslední křížovkou) znamená první křížovku.
 * Po poslední křížovce přijde znovu první. Čistý TypeScript; uložení řeší
 * `storage/progressStorage.ts`.
 */

function isPuzzleIndex(value: unknown, count: number): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < count;
}

/** Převede pořadí křížovky na text pro uložení v zařízení. */
export function serializePuzzleIndex(index: number): string {
  return JSON.stringify({ next: index });
}

/** Křížovka (od 0), kterou hra začne po znovuotevření; `count` je počet křížovek jazyka. */
export function parsePuzzleIndex(saved: string | null | undefined, count: number): number {
  if (typeof saved !== 'string' || saved === '') {
    return 0;
  }
  let data: unknown;
  try {
    data = JSON.parse(saved);
  } catch {
    // Poškozený záznam je stejný případ jako chybějící.
    return 0;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return 0;
  }
  const next = (data as Record<string, unknown>).next;
  return isPuzzleIndex(next, count) ? next : 0;
}

/** Křížovka po křížovce `index`; po poslední znovu první. */
export function nextPuzzleIndex(index: number, count: number): number {
  return count <= 0 ? 0 : (index + 1) % count;
}
