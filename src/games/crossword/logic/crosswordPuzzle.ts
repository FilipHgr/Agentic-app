/**
 * Křížovky hry Křížovka (#220 AC1, AC2): každý jazyk má vlastní křížovku
 * se 4 slovy a tajenkou v jednom sloupci, obrázek dortu je společný.
 * Z toho, které písmeno slova patří do tajenky, se dopočítá posunutí
 * řádků, sloupec tajenky a šířka křížovky. Nabídka písmen ke slovu
 * (každé písmeno slova jednou a 2 navíc) se losuje jen přes předaný
 * generátor. Čistý TypeScript bez Phaseru.
 */

import type { Language } from '../../../shared/texts/languages';

/** Písmena křížovek obou jazyků (velká, bez diakritiky, bez CH). */
export type CrosswordLetter =
  'A' | 'B' | 'C' | 'D' | 'E' | 'G' | 'H' | 'I' | 'K' | 'L' | 'O' | 'R' | 'T' | 'U' | 'Y';

/** Slova křížovek a tajenek (malými písmeny, jak je říká hlas). */
export type CrosswordWord =
  'duha' | 'kolo' | 'ryba' | 'auto' | 'dort' | 'cat' | 'hat' | 'kite' | 'egg' | 'cake';

/** Obrázky křížovek: slova řádků obou jazyků a společný dort. */
export type CrosswordPicture =
  'duha' | 'kolo' | 'ryba' | 'auto' | 'cat' | 'hat' | 'kite' | 'egg' | 'cake';

/** Všechny obrázky hry (`src/games/crossword/pictures/<obrázek>.webp`). */
export const CROSSWORD_PICTURES: readonly CrosswordPicture[] = [
  'duha',
  'kolo',
  'ryba',
  'auto',
  'cat',
  'hat',
  'kite',
  'egg',
  'cake',
];

/** Kolik písmen navíc (která ve slově nejsou) nabídka ke slovu má (AC2). */
export const EXTRA_TILES = 2;

export interface CrosswordRow {
  /** Písmena slova zleva. */
  readonly letters: readonly CrosswordLetter[];
  readonly word: CrosswordWord;
  readonly picture: CrosswordPicture;
  /** Ve kterém sloupci křížovky (od 0) slovo začíná. */
  readonly startColumn: number;
  /** Které písmeno slova (od 0) leží ve sloupci tajenky. */
  readonly secretIndex: number;
}

export interface CrosswordPuzzle {
  readonly language: Language;
  /** Šířka křížovky ve sloupcích. */
  readonly columns: number;
  /** Sloupec tajenky (od 0). */
  readonly secretColumn: number;
  /** Řádky shora dolů. */
  readonly rows: readonly CrosswordRow[];
  /** Písmena tajenky shora dolů. */
  readonly secret: readonly CrosswordLetter[];
  readonly secretWord: CrosswordWord;
  readonly secretPicture: CrosswordPicture;
}

/** Zadání řádku: slovo a které jeho písmeno patří do tajenky. */
interface RowEntry {
  readonly word: CrosswordWord & CrosswordPicture;
  readonly secretIndex: number;
}

interface PuzzleEntry {
  readonly rows: readonly RowEntry[];
  readonly secretWord: CrosswordWord;
}

/** Česky DUHA, KOLO, RYBA, AUTO s tajenkou DORT; anglicky CAT, HAT, KITE, EGG s CAKE. */
const PUZZLES: Readonly<Record<Language, PuzzleEntry>> = {
  cs: {
    rows: [
      { word: 'duha', secretIndex: 0 },
      { word: 'kolo', secretIndex: 1 },
      { word: 'ryba', secretIndex: 0 },
      { word: 'auto', secretIndex: 2 },
    ],
    secretWord: 'dort',
  },
  en: {
    rows: [
      { word: 'cat', secretIndex: 0 },
      { word: 'hat', secretIndex: 1 },
      { word: 'kite', secretIndex: 0 },
      { word: 'egg', secretIndex: 0 },
    ],
    secretWord: 'cake',
  },
};

/** Obrázek tajenky je v obou jazycích dort. */
const SECRET_PICTURE: CrosswordPicture = 'cake';

function lettersOf(word: CrosswordWord): CrosswordLetter[] {
  return [...word.toUpperCase()] as CrosswordLetter[];
}

function buildPuzzle(language: Language, entry: PuzzleEntry): CrosswordPuzzle {
  const secretColumn = Math.max(...entry.rows.map((row) => row.secretIndex));
  const rows = entry.rows.map((row): CrosswordRow => ({
    letters: lettersOf(row.word),
    word: row.word,
    picture: row.word,
    startColumn: secretColumn - row.secretIndex,
    secretIndex: row.secretIndex,
  }));
  const columns = Math.max(...rows.map((row) => row.startColumn + row.letters.length));
  return {
    language,
    columns,
    secretColumn,
    rows,
    secret: rows.map((row) => row.letters[row.secretIndex] as CrosswordLetter),
    secretWord: entry.secretWord,
    secretPicture: SECRET_PICTURE,
  };
}

const BUILT: Readonly<Record<Language, CrosswordPuzzle>> = {
  cs: buildPuzzle('cs', PUZZLES.cs),
  en: buildPuzzle('en', PUZZLES.en),
};

/** Křížovka jazyka (každý jazyk má jednu, #220 mimo rozsah: další křížovky). */
export function crosswordFor(language: Language): CrosswordPuzzle {
  return BUILT[language];
}

/** Písmena křížovky, každé jednou, v pořadí prvního výskytu. */
export function puzzleLetters(puzzle: CrosswordPuzzle): CrosswordLetter[] {
  return [...new Set(puzzle.rows.flatMap((row) => row.letters))];
}

/** Různá písmena slova v pořadí prvního výskytu (KOLO → K, O, L). */
export function distinctLetters(row: CrosswordRow): CrosswordLetter[] {
  return [...new Set(row.letters)];
}

/** Nejvíc dlaždic, které nabídka v křížovce může mít (pro rozložení). */
export function largestOffer(puzzle: CrosswordPuzzle): number {
  return Math.max(...puzzle.rows.map((row) => distinctLetters(row).length + EXTRA_TILES));
}

/** Celé číslo 0 až `count - 1` z generátoru (i když vrátí těsně pod 1). */
function pickIndex(random: () => number, count: number): number {
  return Math.min(count - 1, Math.floor(random() * count));
}

/** Zamíchá kopii pole (Fisher–Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = pickIndex(random, index + 1);
    const swap = result[index] as T;
    result[index] = result[other] as T;
    result[other] = swap;
  }
  return result;
}

/**
 * Nabídka dlaždic k řádku `row` (AC2): každé písmeno slova právě jednou
 * a 2 písmena křížovky, která ve slově nejsou, zamíchaná.
 */
export function offerFor(
  puzzle: CrosswordPuzzle,
  row: number,
  random: () => number,
): CrosswordLetter[] {
  const entry = puzzle.rows[row];
  if (entry === undefined) {
    return [];
  }
  const word = distinctLetters(entry);
  const others = shuffled(
    puzzleLetters(puzzle).filter((letter) => !word.includes(letter)),
    random,
  );
  return shuffled([...word, ...others.slice(0, EXTRA_TILES)], random);
}
