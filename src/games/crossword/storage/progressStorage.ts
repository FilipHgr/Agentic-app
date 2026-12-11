/**
 * Uložení hvězdiček Křížovky (#220 AC5), křížovky na řadě (#225 AC4,
 * i vybrané v nastavení, #228 AC5) a rozdělané křížovky (#227) v úložišti hry aktivního profilu. Když prohlížeč úložiště nedovolí, hra
 * jede dál se stavem v paměti a hráč nevidí chybu.
 */

import { parsePuzzleIndex, serializePuzzleIndex } from '../logic/crosswordOrder';
import { parseProgress, serializeProgress } from '../logic/crosswordProgress';
import { parseResume, serializeResume } from '../logic/crosswordResume';
import type { CrosswordResume } from '../logic/crosswordResume';
import type { CrosswordLetter, CrosswordPuzzle } from '../logic/crosswordPuzzle';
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

export const CROSSWORD_RESUME_KEY = 'crossword.resume';

/**
 * Načte, kde dítě v křížovce `puzzle` skončilo (#227 AC2); bez úložiště,
 * při chybě nebo nesmyslném záznamu `null` (křížovka začne od začátku).
 */
export function loadResume(
  storage: KeyValueStorage | undefined,
  puzzle: CrosswordPuzzle,
  puzzleIndex: number,
): CrosswordResume | null {
  try {
    return parseResume(storage?.getItem(CROSSWORD_RESUME_KEY), puzzle, puzzleIndex);
  } catch {
    // Nečitelné úložiště je stejný případ jako prázdné.
    return null;
  }
}

/**
 * Uloží rozdělanou křížovku (#227 AC1); u vyluštěné (všechna políčka
 * vyplněná) uložený stav smaže (#227 AC3). Když to nejde, hra jede dál.
 */
export function saveResume(
  storage: KeyValueStorage | undefined,
  puzzle: CrosswordPuzzle,
  puzzleIndex: number,
  filled: ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>,
): void {
  try {
    storage?.setItem(CROSSWORD_RESUME_KEY, serializeResume(puzzle, puzzleIndex, filled) ?? '');
  } catch {
    // Plné nebo zakázané úložiště: hra pokračuje se stavem v paměti.
    return;
  }
}

/**
 * Smaže rozdělanou křížovku (#228 AC3: rodič vybral v nastavení jinou).
 * Když to nejde, hra jede dál; starý záznam pak k vybrané křížovce nepasuje.
 */
export function clearResume(storage: KeyValueStorage | undefined): void {
  try {
    storage?.setItem(CROSSWORD_RESUME_KEY, '');
  } catch {
    // Plné nebo zakázané úložiště: záznam jiné křížovky se při otevření nepoužije.
    return;
  }
}
