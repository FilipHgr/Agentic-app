import { describe, expect, it } from 'vitest';

import {
  CROSSWORD_PICTURES,
  crosswordFor,
  puzzleLetters,
} from '../../../src/games/crossword/logic/crosswordPuzzle';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';

/**
 * Testy k #220 AC1 (bez hry): první křížovka jazyka (`crosswordFor(jazyk)`).
 * Další křížovky a jejich střídání (#225) hlídá `crosswordRotation.test.ts`.
 *
 * Každý jazyk má vlastní křížovku (rozhodnutí v issue):
 * - česky 4 řádky DUHA, KOLO, RYBA, AUTO s tajenkou DORT (D 1. písmeno
 *   DUHA, O 2. písmeno KOLO, R 1. písmeno RYBA, T 3. písmeno AUTO),
 *   šířka 6 sloupců,
 * - anglicky CAT, HAT, KITE, EGG s tajenkou CAKE, šířka 5 sloupců.
 * Políčka tajenky leží v jednom sloupci. Z šířky a polohy písmen tajenky
 * vychází jediné možné umístění řádků (sloupec tajenky 2, anglicky 1).
 *
 * Nabídku dlaždic z #220 AC2 nahradilo psaní prstem (#222 AC1); psaní
 * hlídají `crosswordWriting.test.ts` a `crosswordPlay.test.ts`.
 */

interface ExpectedPuzzle {
  readonly words: readonly string[];
  readonly secret: string;
  readonly columns: number;
  readonly secretColumn: number;
  /** Které písmeno slova (od 0) leží ve sloupci tajenky. */
  readonly secretIndexes: readonly number[];
  readonly startColumns: readonly number[];
  readonly letters: string;
}

const EXPECTED: Readonly<Record<Language, ExpectedPuzzle>> = {
  cs: {
    words: ['DUHA', 'KOLO', 'RYBA', 'AUTO'],
    secret: 'DORT',
    columns: 6,
    secretColumn: 2,
    secretIndexes: [0, 1, 0, 2],
    startColumns: [2, 1, 2, 0],
    letters: 'DUHAKOLRYBT',
  },
  en: {
    words: ['CAT', 'HAT', 'KITE', 'EGG'],
    secret: 'CAKE',
    columns: 5,
    secretColumn: 1,
    secretIndexes: [0, 1, 0, 0],
    startColumns: [1, 0, 1, 1],
    letters: 'CATHKIEG',
  },
};

function wordOf(letters: readonly string[]): string {
  return letters.join('');
}

function sortedLetters(text: string): string[] {
  return [...text].sort();
}

describe('#220 AC1: křížovka podle jazyka', () => {
  it('česky jsou řádky DUHA, KOLO, RYBA, AUTO s tajenkou DORT, anglicky CAT, HAT, KITE, EGG s tajenkou CAKE', () => {
    for (const language of LANGUAGES) {
      const puzzle = crosswordFor(language);
      const expected = EXPECTED[language];
      expect(
        puzzle.rows.map((row) => wordOf(row.letters)),
        language,
      ).toEqual(expected.words);
      expect(wordOf(puzzle.secret), language).toBe(expected.secret);
      expect(puzzle.language, language).toBe(language);
    }
  });

  it('česky má křížovka 6 sloupců, anglicky 5', () => {
    for (const language of LANGUAGES) {
      expect(crosswordFor(language).columns, language).toBe(EXPECTED[language].columns);
    }
  });

  it('písmena tajenky leží v jednom sloupci a jsou to správná písmena slov (D 1. z DUHA, O 2. z KOLO…)', () => {
    for (const language of LANGUAGES) {
      const puzzle = crosswordFor(language);
      const expected = EXPECTED[language];
      expect(puzzle.secretColumn, language).toBe(expected.secretColumn);
      puzzle.rows.forEach((row, index) => {
        const label = `${language}, řádek ${wordOf(row.letters)}`;
        expect(row.secretIndex, label).toBe(expected.secretIndexes[index]);
        expect(row.startColumn + row.secretIndex, label).toBe(puzzle.secretColumn);
        expect(row.letters[row.secretIndex], label).toBe(puzzle.secret[index]);
      });
    }
  });

  it('řádky jsou posunuté tak, aby tajenka byla ve sloupci, a žádný nepřesahuje šířku křížovky', () => {
    for (const language of LANGUAGES) {
      const puzzle = crosswordFor(language);
      puzzle.rows.forEach((row, index) => {
        const label = `${language}, řádek ${wordOf(row.letters)}`;
        expect(row.startColumn, label).toBe(EXPECTED[language].startColumns[index]);
        expect(row.startColumn, label).toBeGreaterThanOrEqual(0);
        expect(row.startColumn + row.letters.length, label).toBeLessThanOrEqual(puzzle.columns);
      });
      expect(Math.min(...puzzle.rows.map((row) => row.startColumn)), language).toBe(0);
      expect(
        Math.max(...puzzle.rows.map((row) => row.startColumn + row.letters.length)),
        language,
      ).toBe(puzzle.columns);
    }
  });

  it('každý řádek má obrázek svého slova a tajenka obrázek dortu, společný pro oba jazyky', () => {
    for (const language of LANGUAGES) {
      const puzzle = crosswordFor(language);
      for (const row of puzzle.rows) {
        expect(row.picture, `${language} ${wordOf(row.letters)}`).toBe(
          wordOf(row.letters).toLowerCase(),
        );
        expect(row.word, `${language} ${wordOf(row.letters)}`).toBe(
          wordOf(row.letters).toLowerCase(),
        );
      }
      expect(puzzle.secretPicture, language).toBe('cake');
      expect(puzzle.secretWord, language).toBe(EXPECTED[language].secret.toLowerCase());
    }
  });

  it('obrázků je 37: slova a tajenky všech křížovek obou jazyků (#225), každý jednou', () => {
    expect(new Set(CROSSWORD_PICTURES).size).toBe(CROSSWORD_PICTURES.length);
    expect([...CROSSWORD_PICTURES].sort()).toEqual(
      [
        ...['duha', 'kolo', 'ryba', 'auto', 'cat', 'hat', 'kite', 'egg', 'cake'],
        ...['osel', 'lampa', 'okno', 'nos', 'slon', 'mrkev', 'robot', 'lama', 'koza', 'mrak'],
        ...['lev', 'piano', 'sova', 'tygr', 'list'],
        ...['frog', 'pig', 'sun', 'hen', 'ball', 'bed', 'apple', 'bear'],
        ...['mouse', 'dog', 'fox', 'nest', 'moon'],
      ].sort(),
    );
  });

  it('písmena křížovky: česky D U H A K O L R Y B T, anglicky C A T H K I E G, každé jednou', () => {
    for (const language of LANGUAGES) {
      expect([...puzzleLetters(crosswordFor(language))].sort(), language).toEqual(
        sortedLetters(EXPECTED[language].letters),
      );
    }
  });

  it('jen velká písmena bez diakritiky a bez CH (mimo rozsah)', () => {
    for (const language of LANGUAGES) {
      for (const letter of puzzleLetters(crosswordFor(language))) {
        expect(letter, `${language} ${letter}`).toMatch(/^[A-Z]$/);
      }
    }
  });
});
