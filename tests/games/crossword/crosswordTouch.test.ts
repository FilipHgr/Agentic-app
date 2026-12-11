import { describe, expect, it } from 'vitest';

import { letterLine, wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import { IDLE_REPEAT_MS } from '../../../src/games/crossword/logic/crosswordSession';
import {
  fillWord,
  neededTile,
  openCrossword,
  rowsStarted,
  secretPictureShown,
  solveWord,
  tapElsewhere,
  tapPicture,
  tapTile,
  waitUntil,
  wrongTiles,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC6 (okrajové případy):
 * - ťuknutí během tajenky a přechodu na další řádek nic nedělá a nepočítá
 *   se jako chyba (oslava a karta s mapou v `crosswordMap.test.ts`),
 * - při dotyku dvěma prsty naráz se počítá jen první,
 * - na písmeno jde ťuknout i během hlasu: hlas se přeruší a ťuknutí se
 *   vyhodnotí normálně,
 * - zamčený zvuk ani nenačtená nahrávka hru nezastaví a nic nespadne;
 *   diktát, který se nepřehrál, zazní po prvním dotyku dítěte (#216)
 *   nebo sám, když se zvuk odemkne (`audioReady`, scéna ho volá
 *   v každém snímku).
 */

const LINE_MS = 1000;

function settled(): TestCrossword {
  const test = openCrossword({ lineMs: LINE_MS });
  test.timers.advance(3 * LINE_MS);
  return test;
}

/** Co dítě vidělo a slyšelo od otevření hry. */
function history(test: TestCrossword) {
  return {
    changes: [...test.changes],
    sounds: [...test.sounds.played],
    lines: [...test.voice.played],
    blocked: [...test.voice.blocked],
    stars: test.session.starCount(),
    phase: test.session.phase(),
    row: test.session.row(),
    cell: test.session.cell(),
    filled: test.session.filled().map((row) => [...row]),
    states: [...test.session.tileStates()],
  };
}

/** Ťukne na všechny dlaždice, obrázek i jinam; každé ťuknutí musí být bez účinku. */
function tapEverything(test: TestCrossword, label: string): void {
  for (let index = 0; index < test.session.offer().length; index += 1) {
    expect(tapTile(test, index), `${label}, dlaždice ${index + 1}`).toBe('ignored');
  }
  expect(tapPicture(test), `${label}, obrázek`).toBe('ignored');
  expect(tapElsewhere(test), `${label}, jinam`).toBe('ignored');
}

function wrongCount(test: TestCrossword): number {
  return test.changes.filter((change) => change.kind === 'tileWrong').length;
}

describe('#220 AC6: ťuknutí během přechodu na další řádek nic nedělá', () => {
  // Dvě stejné hry: v jedné dítě během přechodu ťuká, ve druhé ne.
  it('ťukání po posledním písmenu až do začátku dalšího řádku nic nezmění', () => {
    const tapped = settled();
    const quiet = settled();
    fillWord(tapped);
    fillWord(quiet);
    for (let step = 0; step < 3000 && rowsStarted(quiet) === 1; step += 1) {
      tapEverything(tapped, `přechod po ${step * 10} ms`);
      tapped.timers.advance(10);
      quiet.timers.advance(10);
    }
    expect(rowsStarted(quiet), 'začne právě jeden další řádek').toBe(2);
    tapped.timers.advance(2 * LINE_MS);
    quiet.timers.advance(2 * LINE_MS);
    expect(history(tapped)).toEqual(history(quiet));
    expect(tapped.session.starCount(), 'žádná hvězdička navíc').toBe(1);
    expect(wrongCount(tapped)).toBe(0);
  });
});

describe('#220 AC6: ťuknutí během tajenky nic nedělá', () => {
  it('ťukání během diktování tajenky nic nezmění a nepočítá se jako chyba', () => {
    const tapped = settled();
    const quiet = settled();
    for (const test of [tapped, quiet]) {
      for (let row = 0; row < 3; row += 1) {
        solveWord(test);
      }
      fillWord(test);
      waitUntil(test, () => test.session.phase() === 'secret');
    }
    for (let step = 0; step < 3000 && !secretPictureShown(quiet); step += 1) {
      tapEverything(tapped, `tajenka po ${step * 10} ms`);
      tapped.timers.advance(10);
      quiet.timers.advance(10);
    }
    expect(secretPictureShown(tapped)).toBe(true);
    expect(history(tapped)).toEqual(history(quiet));
    expect(wrongCount(tapped)).toBe(0);
  });
});

describe('#220 AC6: při dotyku dvěma prsty naráz se počítá jen první', () => {
  it('první prst na správném, druhý na špatném písmenu: písmeno se zapíše a žádná chyba', () => {
    const test = settled();
    const right = neededTile(test);
    const wrong = wrongTiles(test)[0] ?? 0;
    expect(test.session.pointerDown(1, { kind: 'tile', index: right })).toBe('correct');
    expect(test.session.pointerDown(2, { kind: 'tile', index: wrong })).toBe('ignored');
    test.session.pointerUp(2);
    test.session.pointerUp(1);
    expect(test.session.cell()).toBe(1);
    expect(wrongCount(test)).toBe(0);
  });

  it('první prst na špatném, druhý na správném písmenu: počítá se jen chyba', () => {
    const test = settled();
    const right = neededTile(test);
    const wrong = wrongTiles(test)[0] ?? 0;
    expect(test.session.pointerDown(1, { kind: 'tile', index: wrong })).toBe('wrong');
    expect(test.session.pointerDown(2, { kind: 'tile', index: right })).toBe('ignored');
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(test.session.cell()).toBe(0);
    expect(test.session.filled()[0]?.[0]).toBeNull();
  });

  it('druhý prst se nepočítá, dokud první leží, ani když první zvedne dřív druhý', () => {
    const test = settled();
    const [first, second] = wrongTiles(test);
    if (first === undefined || second === undefined) {
      throw new Error('nabídka má mít 2 špatná písmena');
    }
    test.session.pointerDown(1, { kind: 'tile', index: first });
    test.session.pointerDown(2, { kind: 'tile', index: second });
    test.session.pointerUp(2);
    test.session.pointerUp(1);
    expect(wrongCount(test)).toBe(1);
    expect(test.session.tileStates().includes('hinted'), 'druhý prst není 2. chyba').toBe(false);
  });

  it('prst na obrázku a druhý na písmenu: počítá se jen obrázek', () => {
    const test = settled();
    expect(test.session.pointerDown(1, { kind: 'picture' })).toBe('repeated');
    expect(test.session.pointerDown(2, { kind: 'tile', index: neededTile(test) })).toBe('ignored');
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(test.session.cell()).toBe(0);
  });

  it('po zvednutí obou prstů se další ťuknutí počítá normálně', () => {
    const test = settled();
    test.session.pointerDown(1, { kind: 'picture' });
    test.session.pointerDown(2, { kind: 'tile', index: neededTile(test) });
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(tapTile(test, neededTile(test))).toBe('correct');
  });

  it('prst, jehož zvednutí se ztratilo, nezablokuje další řádek', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length - 1; cell += 1) {
      tapTile(test, neededTile(test));
    }
    expect(test.session.pointerDown(1, { kind: 'tile', index: neededTile(test) })).toBe('correct');
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(tapTile(test, neededTile(test))).toBe('correct');
  });
});

describe('#220 AC6: na písmeno jde ťuknout i během hlasu', () => {
  it('správné písmeno během úvodní věty: hlas se přeruší a písmeno se zapíše', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    const stops = test.voice.stopped;
    expect(tapTile(test, neededTile(test))).toBe('correct');
    expect(test.voice.stopped).toBeGreaterThan(stops);
    expect(test.session.cell()).toBe(1);
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('špatné písmeno během diktátu: hlas se přeruší a chyba se vyhodnotí', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS + LINE_MS / 2);
    expect(tapTile(test, wrongTiles(test)[0] ?? 0)).toBe('wrong');
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('rychlé ťukání správných písmen za sebou: každé přeruší předchozí hlas, nikdy dva naráz', () => {
    const test = settled();
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#220 AC6: zamčený zvuk nebo nenačtená nahrávka hru nezastaví', () => {
  it('se zamčeným zvukem jde hrát: chyba, správná písmena i další řádek', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    expect(test.voice.blocked.length).toBeGreaterThan(0);
    expect(tapTile(test, wrongTiles(test)[0] ?? 0)).toBe('wrong');
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
    expect(test.session.phase()).toBe('waiting');
  });

  it('nenačtené nahrávky hru nezastaví: chyba, slovo i další řádek proběhnou', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    for (const line of ['intro', wordLine('duha'), wordLine('kolo')] as const) {
      test.voice.broken.add(line);
    }
    for (const letter of ['D', 'U', 'H', 'A', 'K', 'O', 'L', 'R', 'Y', 'B', 'T'] as const) {
      test.voice.broken.add(letterLine(letter));
    }
    test.timers.advance(3 * LINE_MS);
    expect(tapTile(test, wrongTiles(test)[0] ?? 0)).toBe('wrong');
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });

  it('po nenačtené nahrávce ťuknutí na obrázek zkusí slovo přehrát znovu', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.voice.broken.add(wordLine('duha'));
    test.timers.advance(3 * LINE_MS);
    const failed = test.voice.failed.filter((line) => line === wordLine('duha')).length;
    tapPicture(test);
    expect(test.voice.failed.filter((line) => line === wordLine('duha'))).toHaveLength(failed + 1);
    test.voice.broken.delete(wordLine('duha'));
    tapPicture(test);
    expect(test.voice.lines().at(-1)).toBe(wordLine('duha'));
  });

  it('diktát, který se pro zamčený zvuk nepřehrál, zazní po prvním dotyku dítěte', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    test.timers.advance(30_000);
    expect(test.voice.lines()).toEqual([]);
    test.voice.unlocked = true;
    tapElsewhere(test);
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.lines().slice(-2)).toEqual([wordLine('duha'), letterLine('D')]);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('odpočet 10 s začne až po skutečném přehrání diktátu', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    test.timers.advance(30_000);
    test.voice.unlocked = true;
    tapElsewhere(test);
    waitUntil(test, () => test.voice.lines().at(-1) === letterLine('D'));
    test.timers.advance(LINE_MS);
    const count = () => test.voice.lines().filter((line) => line === wordLine('duha')).length;
    test.timers.advance(IDLE_REPEAT_MS - 1);
    expect(count()).toBe(1);
    test.timers.advance(1);
    expect(count()).toBe(2);
  });
});

/**
 * #216: Safari odemkne zvuk až chvíli po ťuknutí v menu, kdy už hra běží.
 * Scéna pak v každém snímku volá `audioReady()`; diktát zazní sám, bez
 * dotyku dítěte, a nic se neopakuje ani nehraje přes sebe.
 */
describe('#220 AC6, #216: diktát zazní sám, když se zvuk odemkne až po otevření', () => {
  it('po odemčení zazní úvodní věta, slovo a písmeno, i když scéna volá odemčení v každém snímku', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    test.timers.advance(300);
    test.voice.unlocked = true;
    for (let frame = 0; frame < 5 * 60; frame += 1) {
      test.session.audioReady();
      test.timers.advance(16);
    }
    expect(test.voice.lines()).toEqual(['intro', wordLine('duha'), letterLine('D')]);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('když diktát už zazněl, odemčení nic nezopakuje', () => {
    const test = settled();
    const heard = test.voice.lines();
    test.session.audioReady();
    test.timers.advance(LINE_MS);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual(heard);
  });

  it('odemčení během přechodu na další řádek nic neřekne, diktát zazní s dalším řádkem', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    fillWord(test);
    test.voice.unlocked = true;
    test.session.audioReady();
    waitUntil(test, () => rowsStarted(test) > 1);
    for (let frame = 0; frame < 4 * 60; frame += 1) {
      test.session.audioReady();
      test.timers.advance(16);
    }
    expect(test.voice.lines().slice(-2)).toEqual([wordLine('kolo'), letterLine('K')]);
    expect(test.voice.lines()).not.toContain(wordLine('duha'));
  });
});
