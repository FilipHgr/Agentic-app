import { describe, expect, it } from 'vitest';

import { letterLine, wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import { SECRET_HOLD_MS } from '../../../src/games/crossword/logic/crosswordSession';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import {
  allEmpty,
  fillWord,
  neededTile,
  openCrossword,
  puzzlesStarted,
  secretPictureShown,
  solvePuzzle,
  solveWord,
  tapElsewhere,
  tapPicture,
  tapTile,
  waitUntil,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC5 (tajenka a nová křížovka): po 4. slově se sloupec
 * tajenky rozzáří (změna `secretStarted`), hlas tajenku nadiktuje po
 * písmenech, řekne celé slovo a ukáže se obrázek dortu (změna
 * `secretPictureShown`). Po 3 s nebo po ťuknutí začne stejná křížovka
 * znovu s prázdnými políčky (`puzzleStarted`). Rozzáření a obrázek jako
 * animace jsou ruční kontrola.
 *
 * Během diktování tajenky ťuknutí nic nedělá (AC6); restart ťuknutím jde
 * až po ukázání obrázku dortu. Hvězdičky, Rudy a mapa jsou
 * v `crosswordStars.test.ts` a `crosswordMap.test.ts`.
 */

const LINE_MS = 500;

/** Doplní 1. až 3. slovo a 4. slovo až na poslední písmeno. */
function beforeLastLetter(test: TestCrossword): void {
  for (let row = 0; row < 3; row += 1) {
    solveWord(test);
  }
  const length = test.session.puzzle().rows[3]?.letters.length ?? 0;
  for (let cell = 0; cell < length - 1; cell += 1) {
    tapTile(test, neededTile(test));
  }
}

function secretStarted(test: TestCrossword): boolean {
  return test.changes.some((change) => change.kind === 'secretStarted');
}

describe('#220 AC5: po 4. slově tajenka', () => {
  it('po 3. slově tajenka ještě nezačne, po 4. ano', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    for (let row = 0; row < 3; row += 1) {
      solveWord(test);
      expect(secretStarted(test), `po ${row + 1}. slově`).toBe(false);
    }
    fillWord(test);
    waitUntil(test, () => secretStarted(test));
    expect(test.session.phase()).toBe('secret');
  });

  it('hlas řekne 4. slovo, pak tajenku po písmenech D, O, R, T a celé slovo „dort“', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    beforeLastLetter(test);
    test.timers.advance(2 * LINE_MS);
    const before = test.voice.lines().length;
    tapTile(test, neededTile(test));
    waitUntil(test, () => secretPictureShown(test));
    expect(test.voice.linesSince(before)).toEqual([
      wordLine('auto'),
      letterLine('D'),
      letterLine('O'),
      letterLine('R'),
      letterLine('T'),
      wordLine('dort'),
    ]);
  });

  it('anglicky hlas řekne „egg“, pak C, A, K, E a „cake“', () => {
    const test = openCrossword({ language: 'en', lineMs: LINE_MS });
    beforeLastLetter(test);
    test.timers.advance(2 * LINE_MS);
    const before = test.voice.lines().length;
    tapTile(test, neededTile(test));
    waitUntil(test, () => secretPictureShown(test));
    expect(test.voice.linesSince(before)).toEqual([
      wordLine('egg'),
      letterLine('C'),
      letterLine('A'),
      letterLine('K'),
      letterLine('E'),
      wordLine('cake'),
    ]);
  });

  it('obrázek dortu se ukáže, až hlas řekne celé slovo tajenky, ne dřív', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    beforeLastLetter(test);
    tapTile(test, neededTile(test));
    waitUntil(test, () => secretPictureShown(test));
    const shownAt = test.changes.find((change) => change.kind === 'secretPictureShown')?.atMs;
    const spokenAt = test.voice.played.find((entry) => entry.line === wordLine('dort'))?.atMs;
    expect(spokenAt, 'slovo tajenky zaznělo').toBeDefined();
    expect(shownAt).toBeGreaterThanOrEqual(spokenAt ?? Infinity);
  });

  it('za 4. slovo přibude hvězdička ještě před tajenkou', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    for (let row = 0; row < 3; row += 1) {
      solveWord(test);
    }
    fillWord(test);
    waitUntil(test, () => secretStarted(test));
    expect(test.session.starCount()).toBe(4);
  });

  it('se zamčeným zvukem nebo nenačtenými nahrávkami tajenka doběhne a křížovka začne znovu', () => {
    const locked = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    solvePuzzle(locked);
    expect(allEmpty(locked)).toBe(true);

    const broken = openCrossword({ lineMs: LINE_MS });
    for (const line of [letterLine('D'), letterLine('O'), letterLine('T'), wordLine('dort')]) {
      broken.voice.broken.add(line);
    }
    solvePuzzle(broken);
    expect(allEmpty(broken)).toBe(true);
  });
});

describe('#220 AC5: po 3 s nebo po ťuknutí stejná křížovka znovu', () => {
  it('3 s po ukázání dortu začne stejná křížovka s prázdnými políčky, o chvilku dřív ne', () => {
    for (const language of LANGUAGES) {
      const test = openCrossword({ language, lineMs: LINE_MS });
      const puzzle = test.session.puzzle();
      for (let row = 0; row < 4; row += 1) {
        solveWord(test);
      }
      expect(test.session.phase(), language).toBe('secretShown');
      const started = puzzlesStarted(test);
      test.timers.advance(SECRET_HOLD_MS - 1);
      expect(puzzlesStarted(test), `${language}: o 1 ms dřív`).toBe(started);
      test.timers.advance(1);
      expect(puzzlesStarted(test), language).toBe(started + 1);
      expect(test.session.puzzle(), language).toEqual(puzzle);
      expect(allEmpty(test), language).toBe(true);
      expect(test.session.row(), language).toBe(0);
      expect(test.session.cell(), language).toBe(0);
      expect(test.session.phase(), language).toBe('waiting');
    }
  });

  it('čekání na novou křížovku je 3 s', () => {
    expect(SECRET_HOLD_MS).toBe(3000);
  });

  it('ťuknutí po ukázání dortu hned začne křížovku znovu (kamkoli: obrázek, dlaždice, jinam)', () => {
    const taps: Array<[string, (test: TestCrossword) => unknown]> = [
      ['jinam', tapElsewhere],
      ['obrázek', tapPicture],
      ['dlaždice', (test) => tapTile(test, 0)],
    ];
    for (const [where, tap] of taps) {
      const test = openCrossword({ lineMs: LINE_MS });
      for (let row = 0; row < 4; row += 1) {
        solveWord(test);
      }
      const started = puzzlesStarted(test);
      expect(tap(test), where).toBe('restarted');
      expect(puzzlesStarted(test), where).toBe(started + 1);
      expect(allEmpty(test), where).toBe(true);
      test.timers.advance(SECRET_HOLD_MS);
      expect(puzzlesStarted(test), `${where}: žádná druhá nová křížovka`).toBe(started + 1);
    }
  });

  it('nová křížovka začne diktovat 1. slovo a 1. písmeno', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    solvePuzzle(test);
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.lines().slice(-2)).toEqual([wordLine('duha'), letterLine('D')]);
  });

  it('opakovaná křížovka jde vyřešit stejně a dává další hvězdičky', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    solvePuzzle(test);
    for (let row = 0; row < 2; row += 1) {
      solveWord(test);
    }
    expect(test.session.starCount()).toBe(6);
  });
});
