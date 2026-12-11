import { describe, expect, it } from 'vitest';

import { letterLine, wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import { IDLE_REPEAT_MS } from '../../../src/games/crossword/logic/crosswordSession';
import { RECOGNITION_DELAY_MS } from '../../../src/shared/logic/writingBox';
import {
  FakeRecognizer,
  drawStroke,
  fillWord,
  lineStroke,
  newPointer,
  openCrossword,
  rejections,
  rowsStarted,
  secretPictureShown,
  solveWord,
  tapElsewhere,
  tapPicture,
  touchEverything,
  waitUntil,
  writeLetter,
  writeNeeded,
  writeWrong,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC6 a #222 AC6, AC7 (okrajové případy psaní):
 * - psaní a ťuknutí během tajenky a přechodu na další řádek nic nekreslí,
 *   nedělá a nepočítá se jako chyba (oslava a karta s mapou
 *   v `crosswordMap.test.ts`),
 * - při dvou prstech naráz se kreslí a počítá jen první,
 * - psát jde i během hlasu: začátek psaní hlas nepřeruší, vyhodnocení
 *   zápisu ano a hlasy se nepřekrývají,
 * - tah, který začne na velkém obrázku nebo jinde mimo plochu na psaní
 *   (domeček, hvězdičky), se nepočítá jako psaní,
 * - rozepsaný zápis se při odchodu ze hry zahodí,
 * - když se vzory rozpoznávání nenačtou (nebo rozpoznávání spadne), hra
 *   nespadne a přijme jakýkoli zápis,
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
    ink: test.session.ink(),
    traceHint: test.session.traceHint(),
    recognized: test.recognizer.calls.length,
  };
}

describe('#222 AC7: psaní během přechodu na další řádek nekreslí a nic nedělá', () => {
  // Dvě stejné hry: v jedné dítě během přechodu píše a ťuká, ve druhé ne.
  it('psaní a ťukání po posledním písmenu až do začátku dalšího řádku nic nezmění', () => {
    const tapped = settled();
    const quiet = settled();
    fillWord(tapped);
    fillWord(quiet);
    for (let step = 0; step < 3000 && rowsStarted(quiet) === 1; step += 1) {
      touchEverything(tapped, `přechod po ${step * 10} ms`);
      tapped.timers.advance(10);
      quiet.timers.advance(10);
    }
    expect(rowsStarted(quiet), 'začne právě jeden další řádek').toBe(2);
    tapped.timers.advance(2 * LINE_MS);
    quiet.timers.advance(2 * LINE_MS);
    expect(history(tapped)).toEqual(history(quiet));
    expect(tapped.session.starCount(), 'žádná hvězdička navíc').toBe(1);
    expect(rejections(tapped)).toBe(0);
  });

  it('tah začatý během přechodu nic nenakreslí a nepřenese se do dalšího řádku', () => {
    const test = settled();
    fillWord(test);
    const pointer = newPointer();
    expect(
      test.session.pointerDown(pointer, { kind: 'writing', at: { x: 300, y: 300 } }),
      'prst během přechodu',
    ).toBe('ignored');
    test.session.pointerMove(pointer, { x: 300, y: 400 });
    waitUntil(test, () => rowsStarted(test) > 1);
    test.session.pointerMove(pointer, { x: 350, y: 400 });
    test.session.pointerUp(pointer);
    test.timers.advance(5000);
    expect(test.session.ink()).toEqual([]);
    expect(test.session.cell()).toBe(0);
    expect(rejections(test)).toBe(0);
  });
});

describe('#222 AC7: psaní během tajenky nekreslí a nic nedělá', () => {
  it('psaní a ťukání během diktování tajenky nic nezmění a nepočítá se jako chyba', () => {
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
      touchEverything(tapped, `tajenka po ${step * 10} ms`);
      tapped.timers.advance(10);
      quiet.timers.advance(10);
    }
    expect(secretPictureShown(tapped)).toBe(true);
    expect(history(tapped)).toEqual(history(quiet));
    expect(rejections(tapped)).toBe(0);
  });
});

/** Prst `pointer` začne psát v bodě `at`. */
function writeDown(test: TestCrossword, pointer: number, at = { x: 300, y: 300 }) {
  return test.session.pointerDown(pointer, { kind: 'writing', at });
}

describe('#222 AC7: při dvou prstech naráz se kreslí a počítá jen první', () => {
  it('druhý prst během psaní nekreslí: čára je jen z prvního prstu', () => {
    const test = settled();
    writeDown(test, 1, { x: 300, y: 300 });
    expect(writeDown(test, 2, { x: 600, y: 300 }), 'druhý prst').toBe('ignored');
    test.session.pointerMove(1, { x: 300, y: 360 });
    test.session.pointerMove(2, { x: 600, y: 360 });
    test.session.pointerUp(2);
    test.session.pointerMove(1, { x: 300, y: 400 });
    test.session.pointerUp(1);
    expect(test.session.ink()).toEqual([
      [
        { x: 300, y: 300 },
        { x: 300, y: 360 },
        { x: 300, y: 400 },
      ],
    ]);
  });

  it('do zápisu se počítá jen tah prvního prstu, i když druhý prst zvedne dřív', () => {
    const test = settled();
    test.recognizer.written = 'D';
    writeDown(test, 1);
    writeDown(test, 2, { x: 600, y: 300 });
    test.session.pointerMove(2, { x: 600, y: 400 });
    test.session.pointerUp(2);
    test.timers.advance(2 * RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls, 'zvednutí druhého prstu zápis nevyhodnotí').toEqual([]);
    test.session.pointerMove(1, { x: 300, y: 400 });
    test.session.pointerUp(1);
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls).toHaveLength(1);
    expect(test.recognizer.calls[0]?.strokes).toHaveLength(1);
    expect(test.session.cell()).toBe(1);
  });

  it('prst na obrázku a druhý píše: počítá se jen obrázek, nic se nekreslí', () => {
    const test = settled();
    expect(test.session.pointerDown(1, { kind: 'picture' })).toBe('repeated');
    expect(writeDown(test, 2)).toBe('ignored');
    test.session.pointerMove(2, { x: 300, y: 400 });
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    test.timers.advance(5000);
    expect(test.session.ink()).toEqual([]);
    expect(test.recognizer.calls).toEqual([]);
  });

  it('prst píše a druhý ťukne na obrázek: obrázek se nepočítá a hlas se nespustí', () => {
    const test = settled();
    writeDown(test, 1);
    const attempts = test.voice.attempts();
    expect(test.session.pointerDown(2, { kind: 'picture' })).toBe('ignored');
    test.session.pointerUp(2);
    expect(test.voice.attempts()).toBe(attempts);
  });

  it('po zvednutí obou prstů se další psaní počítá normálně', () => {
    const test = settled();
    test.session.pointerDown(1, { kind: 'picture' });
    writeDown(test, 2);
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(writeNeeded(test)).toBe('accepted');
  });

  it('prst, jehož zvednutí se ztratilo, nezablokuje další řádek', () => {
    const test = settled();
    fillWord(test);
    // Prst během přechodu na další řádek, jeho zvednutí se ztratí.
    test.session.pointerDown(1, { kind: 'elsewhere' });
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(writeNeeded(test)).toBe('accepted');
  });
});

describe('#222 AC7: zrušený dotyk psaní nezablokuje', () => {
  it('po zrušeném dotyku (systém zvednutí prstu nepošle) jde psát dál novým prstem', () => {
    const test = settled();
    test.recognizer.written = 'D';
    writeDown(test, 1);
    test.session.pointerMove(1, { x: 300, y: 400 });
    test.session.pointerCancel(1);
    expect(test.session.ink(), 'zrušený tah zmizí').toEqual([]);
    test.timers.advance(5000);
    expect(test.recognizer.calls, 'zrušený tah se nevyhodnotí').toEqual([]);
    expect(writeNeeded(test)).toBe('accepted');
  });

  it('zrušený dotyk dřív dopsané tahy nezahodí: vyhodnotí se jako po zvednutí prstu', () => {
    const test = settled();
    test.recognizer.written = 'D';
    drawStroke(test, lineStroke(0));
    writeDown(test, 1);
    test.session.pointerMove(1, { x: 300, y: 400 });
    test.session.pointerCancel(1);
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls.at(-1)?.strokes).toEqual([lineStroke(0)]);
    expect(test.session.cell()).toBe(1);
  });

  it('zrušený dotyk jiného prstu psaní prvního prstu nezmění', () => {
    const test = settled();
    writeDown(test, 1);
    test.session.pointerDown(2, { kind: 'picture' });
    test.session.pointerCancel(2);
    test.session.pointerMove(1, { x: 300, y: 400 });
    expect(test.session.ink()).toEqual([
      [
        { x: 300, y: 300 },
        { x: 300, y: 400 },
      ],
    ]);
  });
});

describe('#222 AC6: tah, který začne na obrázku nebo mimo plochu na psaní, se nepočítá jako psaní', () => {
  it('tah z obrázku zopakuje slovo a písmeno, ale nic nenakreslí ani nevyhodnotí', () => {
    const test = settled();
    const pointer = newPointer();
    expect(test.session.pointerDown(pointer, { kind: 'picture' })).toBe('repeated');
    for (const point of lineStroke()) {
      test.session.pointerMove(pointer, point);
    }
    expect(test.session.ink()).toEqual([]);
    test.session.pointerUp(pointer);
    test.timers.advance(5000);
    expect(test.recognizer.calls).toEqual([]);
    expect(rejections(test)).toBe(0);
  });

  it('tah z domečku nebo hvězdiček nic nenakreslí ani nevyhodnotí', () => {
    const test = settled();
    const pointer = newPointer();
    expect(test.session.pointerDown(pointer, { kind: 'elsewhere' })).toBe('ignored');
    for (const point of lineStroke()) {
      test.session.pointerMove(pointer, point);
    }
    test.session.pointerUp(pointer);
    expect(test.session.ink()).toEqual([]);
    test.timers.advance(5000);
    expect(test.recognizer.calls).toEqual([]);
    expect(test.session.cell()).toBe(0);
  });
});

describe('#222 AC6: psát jde i během hlasu', () => {
  it('začátek psaní hlas nepřeruší: úvodní věta, slovo a písmeno dozní, dokud dítě píše', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    const stops = test.voice.stopped;
    writeDown(test, 1);
    test.session.pointerMove(1, { x: 300, y: 400 });
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.stopped).toBe(stops);
    expect(test.voice.lines()).toEqual(['intro', wordLine('duha'), letterLine('D')]);
  });

  it('vyhodnocení správného písmene během hlasu ho přeruší a písmeno se zapíše', () => {
    const test = openCrossword({ lineMs: 3 * LINE_MS });
    test.recognizer.written = 'D';
    drawStroke(test);
    const stops = test.voice.stopped;
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.voice.stopped).toBeGreaterThan(stops);
    expect(test.session.cell()).toBe(1);
    test.timers.advance(10 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('vyhodnocení nepřijatého zápisu během diktátu ho přeruší, hlasy se nepřekrývají', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    expect(writeWrong(test)).toBe('rejected');
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('rychlé psaní správných písmen za sebou: nikdy dva hlasy naráz', () => {
    const test = settled();
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#222 AC7: rozepsaný zápis se při odchodu ze hry zahodí', () => {
  it('odchod s prstem na ploše ani po zvednutí prstu nic nezapíše, neozve se a nespadne', () => {
    const cases = [
      { label: 'prst ještě píše', lift: false },
      { label: 'zápis čeká na vyhodnocení', lift: true },
    ];
    for (const { label, lift } of cases) {
      const test = settled();
      test.recognizer.written = 'D';
      writeDown(test, 1);
      test.session.pointerMove(1, { x: 300, y: 400 });
      if (lift) {
        test.session.pointerUp(1);
        test.timers.advance(RECOGNITION_DELAY_MS / 2);
      }
      const tones = test.sounds.played.length;
      const attempts = test.voice.attempts();
      test.session.leave();
      expect(test.session.ink(), `${label}: čára zmizí`).toEqual([]);
      test.session.pointerMove(1, { x: 350, y: 400 });
      test.session.pointerUp(1);
      test.timers.advance(10_000);
      expect(test.recognizer.calls, label).toEqual([]);
      expect(test.session.filled()[0]?.[0], label).toBeNull();
      expect(test.sounds.played.length, label).toBe(tones);
      expect(test.voice.attempts(), label).toBe(attempts);
    }
  });
});

describe('#222 AC7: když se vzory rozpoznávání nenačtou, dá se hrát dál', () => {
  it('bez načtených vzorů se přijme jakýkoli zápis, i čmáranice', () => {
    const recognizer = new FakeRecognizer();
    recognizer.loaded = false;
    const test = openCrossword({ lineMs: LINE_MS, recognizer });
    test.timers.advance(3 * LINE_MS);
    expect(writeLetter(test, null)).toBe('accepted');
    expect(test.session.filled()[0]?.[0]).toBe('D');
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });

  it('když rozpoznávání spadne s výjimkou, hra nespadne a zápis přijme', () => {
    const recognizer = new FakeRecognizer();
    recognizer.broken = true;
    const test = openCrossword({ lineMs: LINE_MS, recognizer });
    test.timers.advance(3 * LINE_MS);
    expect(() => writeLetter(test, null)).not.toThrow();
    expect(test.session.cell()).toBe(1);
    expect(test.session.phase()).toBe('waiting');
  });

  it('vzory, které se načtou až během hry, se od dalšího zápisu použijí', () => {
    const recognizer = new FakeRecognizer();
    recognizer.loaded = false;
    const test = openCrossword({ lineMs: LINE_MS, recognizer });
    test.timers.advance(3 * LINE_MS);
    writeLetter(test, null);
    recognizer.loaded = true;
    expect(writeLetter(test, null)).toBe('rejected');
  });
});

describe('#220 AC6: zamčený zvuk nebo nenačtená nahrávka hru nezastaví', () => {
  it('se zamčeným zvukem jde hrát: chyba, správná písmena i další řádek', () => {
    const test = openCrossword({ lineMs: LINE_MS, audioUnlocked: false });
    expect(test.voice.blocked.length).toBeGreaterThan(0);
    expect(writeWrong(test)).toBe('rejected');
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
    expect(writeWrong(test)).toBe('rejected');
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
