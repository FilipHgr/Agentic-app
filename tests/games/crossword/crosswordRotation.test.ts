import { describe, expect, it } from 'vitest';

import { wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import {
  crosswordsFor,
  languagePictures,
} from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordPuzzle } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { SECRET_HOLD_MS } from '../../../src/games/crossword/logic/crosswordSession';
import { CROSSWORD_META } from '../../../src/games/crossword/meta';
import { CROSSWORD_PUZZLE_KEY } from '../../../src/games/crossword/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  MemoryStorage,
  allEmpty,
  fillWord,
  openCrossword,
  puzzlesStarted,
  secretPictureShown,
  solvePuzzle,
  solveWord,
  tapElsewhere,
  waitUntil,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #225: víc křížovek, které se střídají.
 * - AC1: každý jazyk má 4 křížovky ve stálém pořadí, slova bez diakritiky,
 *   každé slovo se svým obrázkem,
 * - AC2: tajenka má vlastní obrázek (FISH obrázek ryby, ROBOT v BEAR
 *   obrázek robota z MRAK),
 * - AC3: po tajence (a po její oslavě) přijde další křížovka, po poslední
 *   znovu první,
 * - AC4: která křížovka je na řadě, se pamatuje podle profilu; po
 *   znovuotevření pokračuje tam, kde dítě skončilo (#227, dřív od
 *   začátku); chybějící, poškozený nebo nesmyslný záznam znamená první
 *   křížovku a hra nikdy nespadne,
 * - AC5: nejširší křížovka má 6 sloupců (že se vejde do rozložení ve všech
 *   oknech, hlídá `crosswordLayout.test.ts` pro všechny křížovky).
 * Nahrávky a texty všech křížovek (AC6) hlídají `crosswordAssets.test.ts`
 * a `crosswordMenu.test.ts`, rozpoznávání nových písmen (AC7) pomalé testy
 * `letterRecognition.slow.test.ts` a `childLetters.slow.test.ts`.
 */

interface ExpectedPuzzle {
  readonly secret: string;
  readonly words: readonly string[];
  readonly secretPicture: string;
}

const EXPECTED: Readonly<Record<Language, readonly ExpectedPuzzle[]>> = {
  cs: [
    { secret: 'DORT', words: ['DUHA', 'KOLO', 'RYBA', 'AUTO'], secretPicture: 'cake' },
    { secret: 'SLON', words: ['OSEL', 'LAMPA', 'OKNO', 'NOS'], secretPicture: 'slon' },
    { secret: 'MRAK', words: ['MRKEV', 'ROBOT', 'LAMA', 'KOZA'], secretPicture: 'mrak' },
    { secret: 'LIST', words: ['LEV', 'PIANO', 'SOVA', 'TYGR'], secretPicture: 'list' },
  ],
  en: [
    { secret: 'CAKE', words: ['CAT', 'HAT', 'KITE', 'EGG'], secretPicture: 'cake' },
    { secret: 'FISH', words: ['FROG', 'PIG', 'SUN', 'HEN'], secretPicture: 'ryba' },
    { secret: 'BEAR', words: ['BALL', 'BED', 'APPLE', 'ROBOT'], secretPicture: 'bear' },
    { secret: 'MOON', words: ['MOUSE', 'DOG', 'FOX', 'NEST'], secretPicture: 'moon' },
  ],
};

const MAX_COLUMNS = 6;
const LINE_MS = 500;

function secretOf(puzzle: CrosswordPuzzle): string {
  return puzzle.secret.join('');
}

function wordsOf(puzzle: CrosswordPuzzle): string[] {
  return puzzle.rows.map((row) => row.letters.join(''));
}

/** Dítě vyřeší `count` křížovek za sebou; vrátí tajenky křížovek, které se luštily. */
function solveInRow(test: TestCrossword, count: number): string[] {
  const secrets: string[] = [];
  for (let puzzle = 0; puzzle < count; puzzle += 1) {
    secrets.push(secretOf(test.session.puzzle()));
    solvePuzzle(test);
  }
  return secrets;
}

describe('#225 AC1: každý jazyk má 4 křížovky ve stálém pořadí', () => {
  it('česky DORT, SLON, MRAK, LIST, anglicky CAKE, FISH, BEAR, MOON, každá se svými slovy', () => {
    for (const language of LANGUAGES) {
      const puzzles = crosswordsFor(language);
      const expected = EXPECTED[language];
      expect(puzzles.map(secretOf), language).toEqual(expected.map((entry) => entry.secret));
      puzzles.forEach((puzzle, index) => {
        expect(wordsOf(puzzle), `${language} ${secretOf(puzzle)}`).toEqual(expected[index]?.words);
        expect(puzzle.language, `${language} ${secretOf(puzzle)}`).toBe(language);
      });
    }
  });

  it('pořadí je stálé: stejný seznam při každém zavolání', () => {
    for (const language of LANGUAGES) {
      expect(crosswordsFor(language).map(secretOf), language).toEqual(
        crosswordsFor(language).map(secretOf),
      );
    }
  });

  it('slova i tajenky se píšou velkými písmeny bez diakritiky', () => {
    for (const language of LANGUAGES) {
      for (const puzzle of crosswordsFor(language)) {
        for (const word of [...wordsOf(puzzle), secretOf(puzzle)]) {
          expect(word, `${language} ${word}`).toMatch(/^[A-Z]+$/);
        }
      }
    }
  });

  it('tajenka je ve sloupci tajenky: písmena tajenky jsou správná písmena slov pod sebou', () => {
    for (const language of LANGUAGES) {
      for (const puzzle of crosswordsFor(language)) {
        expect(puzzle.secretWord, language).toBe(secretOf(puzzle).toLowerCase());
        puzzle.rows.forEach((row, index) => {
          const label = `${language} ${secretOf(puzzle)}, ${row.letters.join('')}`;
          expect(row.startColumn + row.secretIndex, label).toBe(puzzle.secretColumn);
          expect(row.letters[row.secretIndex], label).toBe(puzzle.secret[index]);
          expect(row.startColumn, label).toBeGreaterThanOrEqual(0);
          expect(row.startColumn + row.letters.length, label).toBeLessThanOrEqual(puzzle.columns);
        });
      }
    }
  });

  it('každé slovo má svůj obrázek (obrázek se jmenuje jako slovo)', () => {
    for (const language of LANGUAGES) {
      for (const puzzle of crosswordsFor(language)) {
        for (const row of puzzle.rows) {
          const word = row.letters.join('').toLowerCase();
          expect(row.word, `${language} ${word}`).toBe(word);
          expect(row.picture, `${language} ${word}`).toBe(word);
        }
      }
    }
  });
});

describe('#225 AC2: tajenka má vlastní obrázek', () => {
  it('obrázek tajenky: DORT a CAKE dort, SLON slon, MRAK mrak, LIST list, FISH ryba, BEAR medvěd, MOON měsíc', () => {
    for (const language of LANGUAGES) {
      crosswordsFor(language).forEach((puzzle, index) => {
        expect(puzzle.secretPicture, `${language} ${secretOf(puzzle)}`).toBe(
          EXPECTED[language][index]?.secretPicture,
        );
      });
    }
  });

  it('tajenky jazyka mají každá jiný obrázek a žádný není obrázek slova téže křížovky', () => {
    for (const language of LANGUAGES) {
      const puzzles = crosswordsFor(language);
      const pictures = puzzles.map((puzzle) => puzzle.secretPicture);
      expect(new Set(pictures).size, language).toBe(puzzles.length);
      for (const puzzle of puzzles) {
        expect(
          puzzle.rows.map((row) => row.picture),
          `${language} ${secretOf(puzzle)}`,
        ).not.toContain(puzzle.secretPicture);
      }
    }
  });

  it('ROBOT v BEAR má stejný obrázek robota jako ROBOT v MRAK', () => {
    const robotIn = (language: Language, secret: string) =>
      crosswordsFor(language)
        .find((puzzle) => secretOf(puzzle) === secret)
        ?.rows.find((row) => row.letters.join('') === 'ROBOT')?.picture;
    expect(robotIn('cs', 'MRAK')).toBe('robot');
    expect(robotIn('en', 'BEAR')).toBe('robot');
  });

  it('hra načte obrázky jen křížovek svého jazyka, každý jednou (česky 20, anglicky 20)', () => {
    for (const language of LANGUAGES) {
      const pictures = languagePictures(language);
      expect(new Set(pictures).size, language).toBe(pictures.length);
      expect(pictures, language).toHaveLength(20);
      for (const puzzle of crosswordsFor(language)) {
        for (const picture of [...puzzle.rows.map((row) => row.picture), puzzle.secretPicture]) {
          expect(pictures, `${language} ${picture}`).toContain(picture);
        }
      }
    }
  });
});

describe('#225 AC3: po vyluštění tajenky přijde další křížovka', () => {
  it('křížovky jdou za sebou DORT, SLON, MRAK, LIST a po poslední znovu DORT', () => {
    const test = openCrossword();
    expect(solveInRow(test, 5)).toEqual(['DORT', 'SLON', 'MRAK', 'LIST', 'DORT']);
    expect(secretOf(test.session.puzzle())).toBe('SLON');
  });

  it('anglicky CAKE, FISH, BEAR, MOON a po poslední znovu CAKE', () => {
    const test = openCrossword({ language: 'en' });
    expect(solveInRow(test, 4)).toEqual(['CAKE', 'FISH', 'BEAR', 'MOON']);
    expect(secretOf(test.session.puzzle())).toBe('CAKE');
  });

  it('další křížovka začne prázdná od 1. řádku a hlas řekne její tajenku a slova', () => {
    for (const language of LANGUAGES) {
      const test = openCrossword({ language, lineMs: LINE_MS });
      for (let round = 0; round < 4; round += 1) {
        const puzzle = test.session.puzzle();
        const before = test.voice.lines().length;
        solvePuzzle(test);
        const said = test.voice.linesSince(before);
        const label = `${language} ${secretOf(puzzle)}`;
        for (const row of puzzle.rows) {
          expect(said, label).toContain(wordLine(row.word));
        }
        expect(said, label).toContain(wordLine(puzzle.secretWord));
        expect(allEmpty(test), label).toBe(true);
        expect(test.session.row(), label).toBe(0);
        expect(test.session.cell(), label).toBe(0);
        expect(test.session.phase(), label).toBe('waiting');
      }
    }
  });

  it('během tajenky a obrázku tajenky je křížovka pořád stejná, další přijde až potom', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    for (let row = 0; row < 4; row += 1) {
      solveWord(test);
    }
    expect(test.session.phase()).toBe('secretShown');
    expect(secretOf(test.session.puzzle())).toBe('DORT');
    test.timers.advance(SECRET_HOLD_MS);
    expect(secretOf(test.session.puzzle())).toBe('SLON');
  });

  it('ťuknutí na obrázek tajenky hned začne další křížovku', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    for (let row = 0; row < 4; row += 1) {
      solveWord(test);
    }
    const started = puzzlesStarted(test);
    expect(tapElsewhere(test)).toBe('restarted');
    expect(puzzlesStarted(test)).toBe(started + 1);
    expect(secretOf(test.session.puzzle())).toBe('SLON');
  });

  it('když 10. hvězdička padne na poslední slovo, další křížovka přijde až po oslavě', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    // 4 křížovky = 16 slov; 20. slovo (10. hvězdička 2. řady) je poslední slovo 5. křížovky.
    solveInRow(test, 4);
    expect(secretOf(test.session.puzzle())).toBe('DORT');
    for (let row = 0; row < 3; row += 1) {
      solveWord(test);
      waitUntil(test, () => test.session.phase() === 'waiting');
    }
    fillWord(test);
    expect(test.session.starCount()).toBe(STARS_PER_SET);
    waitUntil(test, () => secretPictureShown(test));
    const started = puzzlesStarted(test);
    test.timers.advance(SECRET_HOLD_MS);
    expect(test.session.phase()).not.toBe('waiting');
    expect(puzzlesStarted(test), 'během oslavy další křížovka nezačne').toBe(started);
    expect(secretOf(test.session.puzzle()), 'během oslavy je vidět vyluštěná křížovka').toBe(
      'DORT',
    );
    waitUntil(test, () => puzzlesStarted(test) > started);
    expect(secretOf(test.session.puzzle())).toBe('SLON');
    expect(allEmpty(test)).toBe(true);
  });
});

describe('#225 AC4: hra si pamatuje, která křížovka je na řadě', () => {
  it('po vyluštění a zavření hry začne příště další křížovka od začátku', () => {
    for (const language of LANGUAGES) {
      const storage = new MemoryStorage();
      const first = openCrossword({ language, storage });
      solvePuzzle(first);
      first.session.leave();
      const again = openCrossword({ language, storage });
      expect(again.session.puzzle(), language).toEqual(crosswordsFor(language)[1]);
      expect(allEmpty(again), language).toBe(true);
      expect(again.session.row(), language).toBe(0);
    }
  });

  it('zavření během obrázku tajenky: vyluštěná křížovka se už neopakuje, příště je další', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    for (let row = 0; row < 4; row += 1) {
      solveWord(first);
    }
    expect(first.session.phase()).toBe('secretShown');
    first.session.leave();
    expect(secretOf(openCrossword({ storage }).session.puzzle())).toBe('SLON');
  });

  it('zavření uprostřed 2. křížovky: příště zase 2. křížovka tam, kde dítě skončilo (#227)', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    solvePuzzle(first);
    solveWord(first);
    solveWord(first);
    first.session.leave();
    const again = openCrossword({ storage });
    expect(secretOf(again.session.puzzle())).toBe('SLON');
    expect(allEmpty(again)).toBe(false);
    expect(again.session.row()).toBe(2);
    expect(again.session.cell()).toBe(0);
  });

  it('po poslední křížovce se pamatuje znovu první', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    solveInRow(first, 4);
    first.session.leave();
    expect(secretOf(openCrossword({ storage }).session.puzzle())).toBe('DORT');
  });

  it('chybějící záznam znamená první křížovku', () => {
    expect(secretOf(openCrossword({ storage: new MemoryStorage() }).session.puzzle())).toBe('DORT');
    expect(secretOf(openCrossword().session.puzzle())).toBe('DORT');
    expect(secretOf(openCrossword({ language: 'en' }).session.puzzle())).toBe('CAKE');
  });

  it('poškozený nebo nesmyslný záznam znamená první křížovku a hra jde dál bez chyby', () => {
    const broken = [
      '',
      '{',
      'null',
      '[]',
      '"1"',
      '2',
      '{}',
      '{"next":-1}',
      '{"next":4}',
      '{"next":99}',
      '{"next":1.5}',
      '{"next":"1"}',
      '{"next":null}',
      '{"next":true}',
    ];
    for (const language of LANGUAGES) {
      for (const saved of broken) {
        const storage = new MemoryStorage();
        storage.data.set(CROSSWORD_PUZZLE_KEY, saved);
        const label = `${language}: ${saved}`;
        const test = openCrossword({ language, storage });
        expect(test.session.puzzle(), label).toEqual(crosswordsFor(language)[0]);
        solvePuzzle(test);
        expect(test.session.puzzle(), label).toEqual(crosswordsFor(language)[1]);
      }
    }
  });

  it('platný záznam z jiného jazyka platí i v druhém jazyce (stejné pořadí křížovky)', () => {
    const storage = new MemoryStorage();
    const czech = openCrossword({ storage });
    solveInRow(czech, 2);
    czech.session.leave();
    expect(secretOf(openCrossword({ language: 'en', storage }).session.puzzle())).toBe('BEAR');
  });

  it('když úložiště nejde číst ani zapsat, křížovky se střídají dál v paměti', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const test = openCrossword({ storage });
    expect(secretOf(test.session.puzzle())).toBe('DORT');
    expect(solveInRow(test, 2)).toEqual(['DORT', 'SLON']);
    expect(secretOf(test.session.puzzle())).toBe('MRAK');
  });

  it('křížovka na řadě jednoho profilu neovlivní druhý profil a po návratu platí', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    const firstGame = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    solveInRow(firstGame, 2);
    firstGame.session.leave();

    store.selectProfile(second.id);
    const other = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    expect(secretOf(other.session.puzzle())).toBe('DORT');
    solvePuzzle(other);
    other.session.leave();

    store.selectProfile(first.id);
    expect(
      secretOf(openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.puzzle()),
    ).toBe('MRAK');
    store.selectProfile(second.id);
    expect(
      secretOf(openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.puzzle()),
    ).toBe('SLON');
  });
});

describe('#225 AC5: křížovky nejsou širší než 6 sloupců', () => {
  it('každá křížovka má nejvýš 6 sloupců a nejširší má právě 6', () => {
    const all = LANGUAGES.flatMap((language) => crosswordsFor(language));
    for (const puzzle of all) {
      expect(puzzle.columns, `${puzzle.language} ${secretOf(puzzle)}`).toBeLessThanOrEqual(
        MAX_COLUMNS,
      );
      expect(puzzle.rows, `${puzzle.language} ${secretOf(puzzle)}`).toHaveLength(4);
    }
    expect(Math.max(...all.map((puzzle) => puzzle.columns))).toBe(MAX_COLUMNS);
  });
});
