/**
 * Uložení hvězdiček Křížovky (#220 AC5) a křížovky na řadě (#225 AC4)
 * v úložišti hry aktivního profilu. Když prohlížeč úložiště nedovolí, hra
 * jede dál se stavem v paměti a hráč nevidí chybu.
 */

import { parsePuzzleIndex, serializePuzzleIndex } from '../logic/crosswordOrder';
import { parseProgress, serializeProgress } from '../logic/crosswordProgress';
import type { StarProgress } from '../../../shared/logic/stars';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';

export const CROSSWORD_PROGRESS_KEY = 'crossword.progress';

/** Načte hvězdičky; bez úložiště nebo při chybě prázdná řada. */
export function loadProgress(storage: KeyValueStorage | undefined): StarProgress {
  try {
    return parseProgress(storage?.getItem(CROSSWORD_PROGRESS_KEY));
  } catch {
    // Nečitelné úložiště je stejný případ jako prázdné.
    return parseProgress(null);
  }
}

/** Uloží hvězdičky. Když to nejde, platí aspoň do zavření stránky. */
export function saveProgress(storage: KeyValueStorage | undefined, progress: StarProgress): void {
  try {
    storage?.setItem(CROSSWORD_PROGRESS_KEY, serializeProgress(progress));
  } catch {
    // Plné nebo zakázané úložiště: hra pokračuje s hvězdičkami v paměti.
    return;
  }
}

export const CROSSWORD_PUZZLE_KEY = 'crossword.puzzle';

/** Načte, která křížovka je na řadě (#225 AC4); bez úložiště nebo při chybě první. */
export function loadPuzzleIndex(storage: KeyValueStorage | undefined, count: number): number {
  try {
    return parsePuzzleIndex(storage?.getItem(CROSSWORD_PUZZLE_KEY), count);
  } catch {
    // Nečitelné úložiště je stejný případ jako prázdné.
    return 0;
  }
}

/** Uloží, která křížovka je na řadě. Když to nejde, platí aspoň do zavření hry. */
export function savePuzzleIndex(storage: KeyValueStorage | undefined, index: number): void {
  try {
    storage?.setItem(CROSSWORD_PUZZLE_KEY, serializePuzzleIndex(index));
  } catch {
    // Plné nebo zakázané úložiště: hra pokračuje s pořadím v paměti.
    return;
  }
}
