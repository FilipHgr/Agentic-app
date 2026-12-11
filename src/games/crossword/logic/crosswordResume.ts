/**
 * Rozdělaná křížovka (#227 AC1, AC4): hra si podle profilu pamatuje,
 * která křížovka se luští, hotové řádky a písmena napsaná v rozdělaném
 * řádku. Záznam patří ke křížovce na řadě (#225 AC4); poškozený, neúplný
 * nebo nesmyslný záznam (jiný jazyk, jiná křížovka, písmena, která do
 * políček nepatří) znamená, že křížovka začne od začátku. Rozdělaný tah
 * ani počítadla nepřijatých zápisů se neukládají (AC5). Čistý TypeScript;
 * uložení řeší `storage/progressStorage.ts`.
 */

import type { Language } from '../../../shared/texts/languages';
import type { CrosswordLetter, CrosswordPuzzle } from './crosswordPuzzle';

/** Kde dítě v křížovce skončilo: písmena v políčkách po řádcích. */
export interface CrosswordResume {
  /** Řádek, který čeká na další písmeno (od 0). */
  readonly row: number;
  /** Políčko v řádku `row`, které čeká na další písmeno (od 0). */
  readonly cell: number;
  /** Písmena v políčkách po řádcích; prázdné políčko je `null`. */
  readonly filled: ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>;
}

/** Uložený tvar: jazyk, pořadí a tajenka křížovky a písmena hotových a rozdělaného řádku. */
interface SavedResume {
  readonly language: Language;
  readonly puzzle: number;
  readonly secret: string;
  /** Hotové řádky celými slovy a za nimi písmena rozdělaného řádku (i prázdná). */
  readonly rows: readonly string[];
}

function wordOf(letters: readonly CrosswordLetter[]): string {
  return letters.join('');
}

/**
 * Převede rozdělanou křížovku na text pro uložení v zařízení. Vrátí `null`,
 * když jsou vyplněná všechna políčka (křížovka je vyluštěná, nic se neukládá).
 */
export function serializeResume(
  puzzle: CrosswordPuzzle,
  puzzleIndex: number,
  filled: ReadonlyArray<ReadonlyArray<CrosswordLetter | null>>,
): string | null {
  const rows: string[] = [];
  for (const [index, row] of puzzle.rows.entries()) {
    const cells = filled[index] ?? [];
    const written: CrosswordLetter[] = [];
    for (const letter of cells) {
      if (letter === null) {
        break;
      }
      written.push(letter);
    }
    rows.push(wordOf(written));
    if (written.length < row.letters.length) {
      const saved: SavedResume = {
        language: puzzle.language,
        puzzle: puzzleIndex,
        secret: wordOf(puzzle.secret),
        rows,
      };
      return JSON.stringify(saved);
    }
  }
  return null;
}

/** Jsou písmena `written` začátkem (ne celým) slova `letters`? */
function isPartOf(written: string, letters: readonly CrosswordLetter[]): boolean {
  return written.length < letters.length && wordOf(letters).startsWith(written);
}

/** Odpovídají uložené řádky křížovce: hotová slova a za nimi začátek dalšího? */
function rowsFit(rows: unknown, puzzle: CrosswordPuzzle): rows is string[] {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > puzzle.rows.length) {
    return false;
  }
  return rows.every((written: unknown, index) => {
    const letters = puzzle.rows[index]?.letters;
    if (typeof written !== 'string' || letters === undefined) {
      return false;
    }
    const last = index === rows.length - 1;
    return last ? isPartOf(written, letters) : written === wordOf(letters);
  });
}

/**
 * Rozdělaná křížovka `puzzle` (pořadí `puzzleIndex`), ve které hra
 * pokračuje po znovuotevření; `null`, když se začne od začátku.
 */
export function parseResume(
  saved: string | null | undefined,
  puzzle: CrosswordPuzzle,
  puzzleIndex: number,
): CrosswordResume | null {
  if (typeof saved !== 'string' || saved === '') {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(saved);
  } catch {
    // Poškozený záznam je stejný případ jako chybějící.
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null;
  }
  const record = data as Record<string, unknown>;
  if (
    record.language !== puzzle.language ||
    record.puzzle !== puzzleIndex ||
    record.secret !== wordOf(puzzle.secret) ||
    !rowsFit(record.rows, puzzle)
  ) {
    return null;
  }
  const rows = record.rows;
  const row = rows.length - 1;
  const cell = rows[row]?.length ?? 0;
  const filled = puzzle.rows.map((entry, index) =>
    entry.letters.map((letter, position): CrosswordLetter | null =>
      position < (rows[index]?.length ?? 0) ? letter : null,
    ),
  );
  return { row, cell, filled };
}
