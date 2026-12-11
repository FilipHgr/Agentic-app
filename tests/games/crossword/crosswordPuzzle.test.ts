import { describe, expect, it } from 'vitest';

import {
  CROSSWORD_PICTURES,
  EXTRA_TILES,
  crosswordFor,
  offerFor,
  puzzleLetters,
} from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordPuzzle } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { seededRandom } from './crosswordFakes';

/**
 * Testy k #220 AC1 a AC2 (bez hry): sada křížovek a nabídka písmen.
 *
 * Každý jazyk má vlastní křížovku (rozhodnutí v issue):
 * - česky 4 řádky DUHA, KOLO, RYBA, AUTO s tajenkou DORT (D 1. písmeno
 *   DUHA, O 2. písmeno KOLO, R 1. písmeno RYBA, T 3. písmeno AUTO),
 *   šířka 6 sloupců,
 * - anglicky CAT, HAT, KITE, EGG s tajenkou CAKE, šířka 5 sloupců.
 * Políčka tajenky leží v jednom sloupci. Z šířky a polohy písmen tajenky
 * vychází jediné možné umístění řádků (sloupec tajenky 2, anglicky 1).
 *
 * Nabídka (AC2): každé písmeno slova právě jednou a 2 písmena navíc,
 * která ve slově nejsou a patří mezi písmena křížovky téhož jazyka
 * (4–6 dlaždic). Losuje se jen přes předaný generátor.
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

/** Případy pro nabídku: každý řádek každé křížovky. */
function rowCases(): Array<{ label: string; puzzle: CrosswordPuzzle; row: number }> {
  return LANGUAGES.flatMap((language) => {
    const puzzle = crosswordFor(language);
    return puzzle.rows.map((entry, row) => ({
      label: `${language} ${wordOf(entry.letters)}`,
      puzzle,
      row,
    }));
  });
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

  it('obrázků je 9: osm slov obou jazyků a dort, každý jednou', () => {
    expect([...CROSSWORD_PICTURES].sort()).toEqual(
      ['duha', 'kolo', 'ryba', 'auto', 'cat', 'hat', 'kite', 'egg', 'cake'].sort(),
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

describe('#220 AC2: nabídka písmen ke slovu', () => {
  it('ke slovu se ukážou 2 písmena navíc', () => {
    expect(EXTRA_TILES).toBe(2);
  });

  it('každé písmeno slova je v nabídce právě jednou (KOLO má jedno O, EGG jedno G)', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      for (const { label, puzzle, row } of rowCases()) {
        const offer = offerFor(puzzle, row, seededRandom(seed));
        const word = puzzle.rows[row]?.letters ?? [];
        for (const letter of new Set(word)) {
          expect(
            offer.filter((tile) => tile === letter),
            `${label}, seed ${seed}, ${letter}`,
          ).toHaveLength(1);
        }
      }
    }
  });

  it('2 písmena navíc ve slově nejsou, patří mezi písmena křížovky téhož jazyka a v nabídce je 4–6 dlaždic', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      for (const { label, puzzle, row } of rowCases()) {
        const offer = offerFor(puzzle, row, seededRandom(seed));
        const word = new Set(puzzle.rows[row]?.letters ?? []);
        const extras = offer.filter((tile) => !word.has(tile));
        const caseLabel = `${label}, seed ${seed}`;
        expect(extras, caseLabel).toHaveLength(2);
        expect(new Set(offer).size, `${caseLabel}: žádné písmeno dvakrát`).toBe(offer.length);
        expect(offer.length, caseLabel).toBe(word.size + 2);
        expect(offer.length, caseLabel).toBeGreaterThanOrEqual(4);
        expect(offer.length, caseLabel).toBeLessThanOrEqual(6);
        for (const extra of extras) {
          expect(puzzleLetters(puzzle), `${caseLabel}: ${extra}`).toContain(extra);
        }
      }
    }
  });

  it('nabídka platí i na krajích náhody (vždy 0, vždy těsně pod 1)', () => {
    for (const value of [0, 0.999_999_9]) {
      for (const { label, puzzle, row } of rowCases()) {
        const offer = offerFor(puzzle, row, () => value);
        const word = new Set(puzzle.rows[row]?.letters ?? []);
        const caseLabel = `${label}, náhoda ${value}`;
        expect(new Set(offer).size, caseLabel).toBe(offer.length);
        expect(offer.length, caseLabel).toBe(word.size + 2);
        for (const letter of word) {
          expect(offer, caseLabel).toContain(letter);
        }
        for (const extra of offer.filter((tile) => !word.has(tile))) {
          expect(puzzleLetters(puzzle), caseLabel).toContain(extra);
        }
      }
    }
  });

  it('stejný seed dá stejnou nabídku (hra losuje jen přes předaný generátor)', () => {
    for (const { label, puzzle, row } of rowCases()) {
      expect(offerFor(puzzle, row, seededRandom(42)), label).toEqual(
        offerFor(puzzle, row, seededRandom(42)),
      );
    }
  });
});
