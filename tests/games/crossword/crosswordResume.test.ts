import { describe, expect, it } from 'vitest';

import { letterLine, wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import { crosswordsFor } from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordPuzzle } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { CROSSWORD_META } from '../../../src/games/crossword/meta';
import {
  CROSSWORD_PUZZLE_KEY,
  CROSSWORD_RESUME_KEY,
} from '../../../src/games/crossword/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  MemoryStorage,
  allEmpty,
  drawStroke,
  openCrossword,
  solvePuzzle,
  solveWord,
  waitUntil,
  writeNeeded,
  writeWrong,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #227: Křížovka si pamatuje, kde dítě skončilo.
 * - AC1: rozdělaná křížovka se ukládá podle profilu po každém přijatém
 *   písmenu, při odchodu domečkem a při schování nebo zavření stránky,
 * - AC2: po znovuotevření hra pokračuje ve stejné křížovce na stejném
 *   místě, hlas řekne slovo a písmeno,
 * - AC3: po vyluštění tajenky se uložený stav smaže, další křížovka začne
 *   prázdná,
 * - AC4: poškozený nebo nesmyslný záznam znamená křížovku na řadě od
 *   začátku, bez chyby,
 * - AC5: rozepsaný tah a počítadla nepřijatých zápisů se neukládají,
 *   hvězdičky fungují dál.
 */

const LINE_MS = 500;

function secretOf(puzzle: CrosswordPuzzle): string {
  return puzzle.secret.join('');
}

/** Písmena v políčkách jako text po řádcích („DUHA“, „KO“, „“…). */
function written(test: TestCrossword): string[] {
  return test.session.filled().map((row) => row.filter((letter) => letter !== null).join(''));
}

/** Dítě napíše `count` správných písmen za sebou (v jednom řádku). */
function writeLetters(test: TestCrossword, count: number): void {
  for (let index = 0; index < count; index += 1) {
    expect(writeNeeded(test)).toBe('accepted');
  }
}

/** Hra se zavře bez odchodu domečkem (stránka zmizí, `leave` se nezavolá). */
function reopen(storage: MemoryStorage, language: 'cs' | 'en' = 'cs'): TestCrossword {
  return openCrossword({ storage, language, lineMs: LINE_MS });
}

describe('#227 AC1: rozdělaná křížovka se průběžně ukládá', () => {
  it('po každém přijatém písmenu se uloží, i když se stránka pak zavře bez odchodu', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solveWord(first);
    writeLetters(first, 2);
    // Stránka zmizela bez rozloučení: platí, co se uložilo po písmenu.
    const again = reopen(storage);
    expect(written(again)).toEqual(['DUHA', 'KO', '', '']);
  });

  it('po odchodu domečkem se pokračuje tam, kde dítě skončilo', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 3);
    first.session.leave();
    expect(written(reopen(storage))).toEqual(['DUH', '', '', '']);
  });

  it('přepnutí aplikace nebo zavření stránky stav uloží', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 1);
    storage.data.delete(CROSSWORD_RESUME_KEY);
    first.session.suspend();
    expect(written(reopen(storage))).toEqual(['D', '', '', '']);
  });

  it('po schování stránky hra běží dál a písmena zůstanou', () => {
    const storage = new MemoryStorage();
    const test = reopen(storage);
    writeLetters(test, 2);
    test.session.suspend();
    expect(test.session.phase()).toBe('waiting');
    expect(writeNeeded(test)).toBe('accepted');
    expect(written(test)).toEqual(['DUH', '', '', '']);
  });

  it('hotové řádky i písmena rozdělaného řádku se pamatují', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solveWord(first);
    solveWord(first);
    writeLetters(first, 1);
    first.session.leave();
    expect(written(reopen(storage))).toEqual(['DUHA', 'KOLO', 'R', '']);
  });

  it('každý profil má svou rozdělanou křížovku', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    const firstGame = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    writeLetters(firstGame, 2);
    firstGame.session.leave();

    store.selectProfile(second.id);
    const other = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    expect(allEmpty(other)).toBe(true);
    solveWord(other);
    other.session.leave();

    store.selectProfile(first.id);
    expect(written(openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }))).toEqual([
      'DU',
      '',
      '',
      '',
    ]);
    store.selectProfile(second.id);
    expect(written(openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }))).toEqual([
      'DUHA',
      '',
      '',
      '',
    ]);
  });

  it('když úložiště nejde zapsat, hra jede dál bez chyby', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const test = reopen(storage);
    writeLetters(test, 2);
    test.session.suspend();
    test.session.leave();
    storage.failWrites = false;
    expect(allEmpty(reopen(storage))).toBe(true);
  });
});

describe('#227 AC2: po znovuotevření hra pokračuje na stejném místě', () => {
  it('stejná křížovka, napsaná písmena jsou vidět a zvýrazněné je políčko na další písmeno', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solvePuzzle(first);
    solveWord(first);
    writeLetters(first, 2);
    first.session.leave();

    const again = reopen(storage);
    expect(secretOf(again.session.puzzle())).toBe('SLON');
    expect(written(again)).toEqual(['OSEL', 'LA', '', '']);
    expect(again.session.row()).toBe(1);
    expect(again.session.cell()).toBe(2);
    expect(again.session.needed()).toBe('M');
    expect(again.session.phase()).toBe('waiting');
  });

  it('hlas řekne slovo a potřebné písmeno, jako by řádek pokračoval (bez úvodní věty)', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solveWord(first);
    writeLetters(first, 2);
    first.session.leave();

    const again = reopen(storage);
    waitUntil(again, () => again.voice.lines().length >= 2);
    expect(again.voice.lines()).toEqual([wordLine('kolo'), letterLine('L')]);
  });

  it('po dokončeném slově (zavření před dalším řádkem) čeká 1. políčko dalšího slova', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 4);
    expect(first.session.phase()).toBe('wordDone');
    first.session.leave();

    const again = reopen(storage);
    expect(written(again)).toEqual(['DUHA', '', '', '']);
    expect(again.session.row()).toBe(1);
    expect(again.session.cell()).toBe(0);
    waitUntil(again, () => again.voice.lines().length >= 2);
    expect(again.voice.lines()).toEqual([wordLine('kolo'), letterLine('K')]);
  });

  it('v pokračující křížovce jde psát dál až k tajence a další křížovce', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solveWord(first);
    writeLetters(first, 1);
    first.session.leave();

    const again = reopen(storage);
    solvePuzzle(again);
    expect(secretOf(again.session.puzzle())).toBe('SLON');
    expect(allEmpty(again)).toBe(true);
  });

  it('anglicky taky: CAKE pokračuje na stejném místě', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage, 'en');
    solveWord(first);
    writeLetters(first, 1);
    first.session.leave();
    const again = reopen(storage, 'en');
    expect(secretOf(again.session.puzzle())).toBe('CAKE');
    expect(written(again)).toEqual(['CAT', 'H', '', '']);
  });
});

describe('#227 AC3: po vyluštění tajenky se uložený stav smaže', () => {
  it('po tajence začne příště další křížovka prázdná', () => {
    for (const language of LANGUAGES) {
      const storage = new MemoryStorage();
      const first = reopen(storage, language);
      for (let row = 0; row < 4; row += 1) {
        solveWord(first);
      }
      first.session.leave();
      const again = reopen(storage, language);
      expect(again.session.puzzle(), language).toEqual(crosswordsFor(language)[1]);
      expect(allEmpty(again), language).toBe(true);
      expect(again.session.row(), language).toBe(0);
      expect(again.session.cell(), language).toBe(0);
    }
  });

  it('zavření hned po posledním písmenu (během slova) už vyluštěnou křížovku nevrátí', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    for (let row = 0; row < 3; row += 1) {
      solveWord(first);
    }
    writeLetters(first, 4);
    // Stránka zmizela, než hlas dořekl slovo a začala tajenka.
    const again = reopen(storage);
    expect(secretOf(again.session.puzzle())).toBe('SLON');
    expect(allEmpty(again)).toBe(true);
  });

  it('po vyluštění se uložený stav smaže', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solvePuzzle(first);
    expect(storage.data.get(CROSSWORD_RESUME_KEY)).toBe('');
  });
});

describe('#227 AC4: nesmyslný záznam znamená křížovku na řadě od začátku', () => {
  const valid = (rows: readonly string[]) =>
    JSON.stringify({ language: 'cs', puzzle: 1, secret: 'SLON', rows });

  const broken: ReadonlyArray<readonly [string, string]> = [
    ['prázdný text', ''],
    ['useknutý JSON', valid(['OSEL', 'LA']).slice(0, 20)],
    ['null', 'null'],
    ['pole', '[]'],
    ['číslo', '7'],
    ['prázdný objekt', '{}'],
    ['bez řádků', JSON.stringify({ language: 'cs', puzzle: 1, secret: 'SLON' })],
    ['bez jazyka', JSON.stringify({ puzzle: 1, secret: 'SLON', rows: ['OSEL', 'LA'] })],
    ['bez tajenky', JSON.stringify({ language: 'cs', puzzle: 1, rows: ['OSEL', 'LA'] })],
    ['jiný jazyk', JSON.stringify({ language: 'en', puzzle: 1, secret: 'SLON', rows: ['OSEL'] })],
    ['neznámý jazyk', JSON.stringify({ language: 'xx', puzzle: 1, secret: 'SLON', rows: ['O'] })],
    ['jiná křížovka', JSON.stringify({ language: 'cs', puzzle: 0, secret: 'DORT', rows: ['DU'] })],
    ['jiná tajenka', JSON.stringify({ language: 'cs', puzzle: 1, secret: 'DORT', rows: ['OS'] })],
    [
      'pořadí jako text',
      JSON.stringify({ language: 'cs', puzzle: '1', secret: 'SLON', rows: ['O'] }),
    ],
    [
      'řádky nejsou pole',
      JSON.stringify({ language: 'cs', puzzle: 1, secret: 'SLON', rows: 'OSEL' }),
    ],
    ['prázdné řádky', valid([])],
    ['písmena, která do políček nepatří', valid(['OSEL', 'LX'])],
    ['malá písmena', valid(['osel', 'la'])],
    ['nedokončený řádek před dalším', valid(['OS', 'LA'])],
    ['hotový řádek jako rozdělaný', valid(['OSEL', 'LAMPA'])],
    ['řádek delší než slovo', valid(['OSELX'])],
    ['víc řádků než křížovka', valid(['OSEL', 'LAMPA', 'OKNO', 'NOS', ''])],
    ['vyluštěná křížovka', valid(['OSEL', 'LAMPA', 'OKNO', 'NOS'])],
    ['řádek není text', valid(['OSEL', 5 as unknown as string])],
  ];

  it('poškozený, neúplný nebo nesmyslný záznam: 2. křížovka na řadě začne od začátku', () => {
    for (const [label, saved] of broken) {
      const storage = new MemoryStorage();
      storage.data.set(CROSSWORD_PUZZLE_KEY, JSON.stringify({ next: 1 }));
      storage.data.set(CROSSWORD_RESUME_KEY, saved);
      const test = reopen(storage);
      expect(secretOf(test.session.puzzle()), label).toBe('SLON');
      expect(allEmpty(test), label).toBe(true);
      expect(test.session.row(), label).toBe(0);
      expect(test.session.cell(), label).toBe(0);
      expect(test.session.needed(), label).toBe('O');
      // Hra jde dál bez chyby.
      solvePuzzle(test);
      expect(secretOf(test.session.puzzle()), label).toBe('MRAK');
    }
  });

  it('platný záznam se použije (kontrola, že nesmyslné záznamy výš neplatí jen náhodou)', () => {
    const storage = new MemoryStorage();
    storage.data.set(CROSSWORD_PUZZLE_KEY, JSON.stringify({ next: 1 }));
    storage.data.set(CROSSWORD_RESUME_KEY, valid(['OSEL', 'LA']));
    expect(written(reopen(storage))).toEqual(['OSEL', 'LA', '', '']);
  });

  it('rozdělaná česká křížovka se v angličtině nepoužije, anglická začne od začátku', () => {
    const storage = new MemoryStorage();
    const czech = reopen(storage);
    writeLetters(czech, 2);
    czech.session.leave();
    const english = reopen(storage, 'en');
    expect(secretOf(english.session.puzzle())).toBe('CAKE');
    expect(allEmpty(english)).toBe(true);
  });

  it('když úložiště nejde číst, křížovka začne od začátku bez chyby', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 2);
    first.session.leave();
    storage.failReads = true;
    const again = reopen(storage);
    expect(allEmpty(again)).toBe(true);
    expect(again.session.needed()).toBe('D');
  });
});

describe('#227 AC5: rozepsaný tah a nepřijaté zápisy se neukládají', () => {
  it('rozepsaný tah se po znovuotevření neobjeví', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 1);
    drawStroke(first);
    expect(first.session.ink()).not.toHaveLength(0);
    first.session.suspend();
    first.session.leave();
    const again = reopen(storage);
    expect(again.session.ink()).toHaveLength(0);
    expect(written(again)).toEqual(['D', '', '', '']);
  });

  it('obrys písmene po 2 nepřijatých zápisech se po znovuotevření neukáže', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    writeLetters(first, 1);
    expect(writeWrong(first)).toBe('rejected');
    expect(writeWrong(first)).toBe('rejected');
    expect(first.session.traceHint()).toBe('U');
    first.session.leave();
    const again = reopen(storage);
    expect(again.session.traceHint()).toBeNull();
    // Počítadlo začne znovu: 1 nepřijatý zápis obrys neukáže.
    expect(writeWrong(again)).toBe('rejected');
    expect(again.session.traceHint()).toBeNull();
  });

  it('po 4 nepřijatých zápisech už po znovuotevření neprojde cokoli', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(writeWrong(first)).toBe('rejected');
    }
    first.session.leave();
    const again = reopen(storage);
    expect(writeWrong(again)).toBe('rejected');
  });

  it('hvězdičky fungují dál: za hotová slova zůstanou a přibývají', () => {
    const storage = new MemoryStorage();
    const first = reopen(storage);
    solveWord(first);
    solveWord(first);
    writeLetters(first, 1);
    first.session.leave();
    const again = reopen(storage);
    expect(again.session.starCount()).toBe(2);
    solveWord(again);
    expect(again.session.starCount()).toBe(3);
  });
});
