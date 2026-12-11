/**
 * Křížovky hry Křížovka (#220 AC1, AC2, #225 AC1, AC2): každý jazyk má
 * vlastní 4 křížovky, které se střídají, každá se 4 slovy a tajenkou
 * v jednom sloupci a s vlastním obrázkem tajenky.
 * Z toho, které písmeno slova patří do tajenky, se dopočítá posunutí
 * řádků, sloupec tajenky a šířka křížovky. Písmena dítě píše prstem
 * (#222), nabídka dlaždic už není. Čistý TypeScript bez Phaseru.
 */

import type { Language } from '../../../shared/texts/languages';

/** Písmena křížovek obou jazyků (velká, bez diakritiky, bez CH). */
export type CrosswordLetter =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'K'
  | 'L'
  | 'M'
  | 'N'
  | 'O'
  | 'P'
  | 'R'
  | 'S'
  | 'T'
  | 'U'
  | 'V'
  | 'X'
  | 'Y'
  | 'Z';

/** Obrázky křížovek (`src/games/crossword/pictures/<obrázek>.webp`). */
export const CROSSWORD_PICTURES = [
  // česky
  'duha',
  'kolo',
  'ryba',
  'auto',
  'slon',
  'osel',
  'lampa',
  'okno',
  'nos',
  'mrak',
  'mrkev',
  'robot',
  'lama',
  'koza',
  'list',
  'lev',
  'piano',
  'sova',
  'tygr',
  // anglicky
  'cat',
  'hat',
  'kite',
  'egg',
  'cake',
  'frog',
  'pig',
  'sun',
  'hen',
  'bear',
  'ball',
  'bed',
  'apple',
  'moon',
  'mouse',
  'dog',
  'fox',
  'nest',
] as const;

/** Obrázek křížovky. */
export type CrosswordPicture = (typeof CROSSWORD_PICTURES)[number];

/**
 * Slova křížovek a tajenek (malými písmeny, jak je říká hlas). Slovo má
 * obrázek se stejným názvem, jen tajenky DORT a FISH mají obrázek jiný
 * (dort a ryba).
 */
export type CrosswordWord = CrosswordPicture | 'dort' | 'fish';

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
  readonly secretPicture: CrosswordPicture;
}

/**
 * Křížovky jazyka ve stálém pořadí (#225 AC1). Písmeno tajenky ve slově
 * je zvolené tak, aby žádná křížovka neměla víc než 6 sloupců (AC5).
 * Tajenka má vlastní obrázek (AC2): FISH obrázek ryby, ROBOT v BEAR
 * obrázek robota z MRAK.
 */
const PUZZLES: Readonly<Record<Language, readonly PuzzleEntry[]>> = {
  cs: [
    {
      rows: [
        { word: 'duha', secretIndex: 0 },
        { word: 'kolo', secretIndex: 1 },
        { word: 'ryba', secretIndex: 0 },
        { word: 'auto', secretIndex: 2 },
      ],
      secretWord: 'dort',
      secretPicture: 'cake',
    },
    {
      rows: [
        { word: 'osel', secretIndex: 1 },
        { word: 'lampa', secretIndex: 0 },
        { word: 'okno', secretIndex: 0 },
        { word: 'nos', secretIndex: 0 },
      ],
      secretWord: 'slon',
      secretPicture: 'slon',
    },
    {
      rows: [
        { word: 'mrkev', secretIndex: 0 },
        { word: 'robot', secretIndex: 0 },
        { word: 'lama', secretIndex: 1 },
        { word: 'koza', secretIndex: 0 },
      ],
      secretWord: 'mrak',
      secretPicture: 'mrak',
    },
    {
      rows: [
        { word: 'lev', secretIndex: 0 },
        { word: 'piano', secretIndex: 1 },
        { word: 'sova', secretIndex: 0 },
        { word: 'tygr', secretIndex: 0 },
      ],
      secretWord: 'list',
      secretPicture: 'list',
    },
  ],
  en: [
    {
      rows: [
        { word: 'cat', secretIndex: 0 },
        { word: 'hat', secretIndex: 1 },
        { word: 'kite', secretIndex: 0 },
        { word: 'egg', secretIndex: 0 },
      ],
      secretWord: 'cake',
      secretPicture: 'cake',
    },
    {
      rows: [
        { word: 'frog', secretIndex: 0 },
        { word: 'pig', secretIndex: 1 },
        { word: 'sun', secretIndex: 0 },
        { word: 'hen', secretIndex: 0 },
      ],
      secretWord: 'fish',
      secretPicture: 'ryba',
    },
    {
      rows: [
        { word: 'ball', secretIndex: 0 },
        { word: 'bed', secretIndex: 1 },
        { word: 'apple', secretIndex: 0 },
        { word: 'robot', secretIndex: 0 },
      ],
      secretWord: 'bear',
      secretPicture: 'bear',
    },
    {
      rows: [
        { word: 'mouse', secretIndex: 0 },
        { word: 'dog', secretIndex: 1 },
        { word: 'fox', secretIndex: 1 },
        { word: 'nest', secretIndex: 0 },
      ],
      secretWord: 'moon',
      secretPicture: 'moon',
    },
  ],
};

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
    secretPicture: entry.secretPicture,
  };
}

const BUILT: Readonly<Record<Language, readonly CrosswordPuzzle[]>> = {
  cs: PUZZLES.cs.map((entry) => buildPuzzle('cs', entry)),
  en: PUZZLES.en.map((entry) => buildPuzzle('en', entry)),
};

/** Křížovky jazyka ve stálém pořadí (#225 AC1); každý jazyk má aspoň jednu. */
export function crosswordsFor(language: Language): readonly CrosswordPuzzle[] {
  return BUILT[language];
}

/**
 * Křížovka jazyka s pořadím `index` (od 0); index mimo seznam se vezme
 * dokola (po poslední křížovce znovu první, #225 AC3).
 */
export function crosswordFor(language: Language, index = 0): CrosswordPuzzle {
  const puzzles = crosswordsFor(language);
  const wrapped = ((index % puzzles.length) + puzzles.length) % puzzles.length;
  return puzzles[wrapped] ?? (puzzles[0] as CrosswordPuzzle);
}

/** Písmena křížovky, každé jednou, v pořadí prvního výskytu. */
export function puzzleLetters(puzzle: CrosswordPuzzle): CrosswordLetter[] {
  return [...new Set(puzzle.rows.flatMap((row) => row.letters))];
}

/** Písmena všech křížovek jazyka, každé jednou, v pořadí prvního výskytu. */
export function languageLetters(language: Language): CrosswordLetter[] {
  return [...new Set(crosswordsFor(language).flatMap(puzzleLetters))];
}

/** Obrázky všech křížovek jazyka (řádky a tajenky), každý jednou. */
export function languagePictures(language: Language): CrosswordPicture[] {
  return [
    ...new Set(
      crosswordsFor(language).flatMap((puzzle) => [
        ...puzzle.rows.map((row) => row.picture),
        puzzle.secretPicture,
      ]),
    ),
  ];
}
