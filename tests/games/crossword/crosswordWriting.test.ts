import { describe, expect, it } from 'vitest';

import { MIN_STROKE_PX } from '../../../src/games/crossword/logic/crosswordSession';
import { INCOMPLETE_WAIT_MS, RECOGNITION_DELAY_MS } from '../../../src/shared/logic/writingBox';
import {
  drawStroke,
  lineStroke,
  newPointer,
  openCrossword,
  rejections,
  resultSince,
  waitUntil,
  writeNeeded,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #222 AC2: dítě píše písmeno prstem kamkoli na plochu hry kromě
 * velkého obrázku, domečku a hvězdiček (kde je plocha na psaní, hlídá
 * `crosswordLayout.test.ts`, sezení dostane cíl dotyku od scény).
 * - Tah je hned vidět: `ink()` vrací tahy rozepsaného zápisu včetně tahu,
 *   který se právě píše. Tah pokračuje, i když prst přejede přes obrázek
 *   nebo domeček (body tahu jdou do sezení bez ohledu na místo).
 * - Písmeno může mít víc tahů; 1 s po zvednutí prstu po posledním tahu
 *   se zápis vyhodnotí (jako psaní v Počítání) a patří vždy do
 *   zvýrazněného políčka. Rozpoznávač dostane všechny tahy zápisu.
 * - Nepřijatý zápis s méně tahy, než má potřebné písmeno nejčastěji ve
 *   vzorech, čeká na další tah, nejvýš 3 s od zvednutí prstu (jako
 *   nedokončený zápis v Počítání).
 * - Tah kratší než 10 px (ťuknutí) se nepočítá jako psaní.
 * Body tahu jsou v CSS px. Přijetí písmene a pořadí ani směr tahů řeší
 * rozpoznávání (`letterRecognition.slow.test.ts`).
 */

const LINE_MS = 500;

function settled(): TestCrossword {
  const test = openCrossword({ lineMs: LINE_MS });
  test.timers.advance(4 * LINE_MS);
  return test;
}

/** Vodorovná čára délky `length` px. */
function horizontal(length: number) {
  return [
    { x: 300, y: 300 },
    { x: 300 + length, y: 300 },
  ];
}

describe('#222 AC2: tah je hned vidět jako čára', () => {
  it('během tahu je čára vidět se všemi body, i když prst přejede přes obrázek nebo domeček', () => {
    const test = settled();
    const pointer = newPointer();
    const points = [
      { x: 400, y: 300 },
      { x: 420, y: 250 },
      // Dál přes místo, kde je velký obrázek a domeček; tah pokračuje.
      { x: 900, y: 200 },
      { x: 30, y: 30 },
      { x: 60, y: 60 },
    ];
    const [first, ...rest] = points;
    expect(
      test.session.pointerDown(pointer, { kind: 'writing', at: first ?? { x: 0, y: 0 } }),
    ).toBe('writing');
    expect(test.session.ink(), 'hned po dotyku').toEqual([[first]]);
    for (const point of rest) {
      test.session.pointerMove(pointer, point);
    }
    expect(test.session.ink(), 'během tahu').toEqual([points]);
    test.session.pointerUp(pointer);
    expect(test.session.ink(), 'po zvednutí prstu čára zůstane').toEqual([points]);
  });

  it('další tahy se přidají k čáře zápisu', () => {
    const test = settled();
    drawStroke(test, lineStroke(0));
    drawStroke(test, lineStroke(30));
    drawStroke(test, lineStroke(60));
    expect(test.session.ink()).toEqual([lineStroke(0), lineStroke(30), lineStroke(60)]);
  });
});

describe('#222 AC2: zápis se vyhodnotí 1 s po posledním tahu', () => {
  it('zápis se vyhodnotí 1 s po zvednutí prstu jako psaní v Počítání', () => {
    expect(RECOGNITION_DELAY_MS).toBe(1000);
  });

  it('dokud neuplyne 1 s od zvednutí prstu, nic se nevyhodnotí; pak se písmeno zapíše', () => {
    const test = settled();
    const from = test.changes.length;
    test.recognizer.written = 'D';
    drawStroke(test);
    test.timers.advance(RECOGNITION_DELAY_MS - 1);
    expect(resultSince(test, from), 'těsně před 1 s').toBe('nothing');
    expect(test.recognizer.calls, 'rozpoznávání ještě neběží').toEqual([]);
    test.timers.advance(1);
    expect(resultSince(test, from), 'po 1 s').toBe('accepted');
  });

  it('dokud je prst dole, nic se nevyhodnotí, ani po dlouhé době', () => {
    const test = settled();
    test.recognizer.written = 'D';
    const pointer = newPointer();
    test.session.pointerDown(pointer, { kind: 'writing', at: { x: 300, y: 300 } });
    test.session.pointerMove(pointer, { x: 300, y: 380 });
    test.timers.advance(20_000);
    expect(test.recognizer.calls).toEqual([]);
    expect(test.session.cell()).toBe(0);
    test.session.pointerUp(pointer);
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.session.cell()).toBe(1);
  });

  it('písmeno z více tahů: další tah do 1 s se přidá a rozpoznávač dostane všechny tahy najednou', () => {
    const test = settled();
    test.recognizer.written = 'H';
    test.recognizer.strokeCounts.set('H', 3);
    const strokes = [lineStroke(0), horizontal(40), lineStroke(40)];
    for (const stroke of strokes) {
      drawStroke(test, stroke);
      test.timers.advance(RECOGNITION_DELAY_MS - 100);
    }
    expect(test.recognizer.calls, 'mezi tahy se nic nevyhodnotí').toEqual([]);
    test.timers.advance(100);
    expect(test.recognizer.calls.at(-1)?.strokes).toEqual(strokes);
  });

  it('zápis patří vždy do zvýrazněného políčka a rozpoznávač dostane jeho potřebné písmeno', () => {
    const test = settled();
    const letters = test.session.puzzle().rows[0]?.letters ?? [];
    for (let cell = 0; cell < letters.length; cell += 1) {
      writeNeeded(test);
      expect(test.recognizer.calls.at(-1)?.needed, `políčko ${cell + 1}`).toBe(letters[cell]);
      expect(test.session.filled()[0]?.[cell], `políčko ${cell + 1}`).toBe(letters[cell]);
    }
  });

  it('po vyhodnocení začíná další zápis prázdný (staré tahy se k němu nepřidají)', () => {
    const test = settled();
    writeNeeded(test);
    test.recognizer.written = 'U';
    drawStroke(test, lineStroke(5));
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls.at(-1)?.strokes).toEqual([lineStroke(5)]);
  });
});

describe('#222 AC2: nedopsané písmeno čeká na další tah nejvýš 3 s', () => {
  it('nedopsaný zápis čeká 3 s od zvednutí prstu jako v Počítání', () => {
    expect(INCOMPLETE_WAIT_MS).toBe(3000);
  });

  it('nepřijatý zápis s méně tahy, než má písmeno obvykle, po 1 s nezmizí a čeká', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 2);
    test.recognizer.written = null;
    drawStroke(test);
    test.timers.advance(INCOMPLETE_WAIT_MS - 1);
    expect(rejections(test), 'před 3 s').toBe(0);
    expect(test.session.ink(), 'čára zůstane').toHaveLength(1);
    test.timers.advance(1);
    expect(rejections(test), 'po 3 s').toBe(1);
    expect(test.session.ink()).toEqual([]);
  });

  it('druhý tah během čekání dopíše písmeno: oba tahy se vyhodnotí spolu a písmeno se přijme', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 2);
    test.recognizer.written = null;
    drawStroke(test, lineStroke(0));
    test.timers.advance(2000);
    test.recognizer.written = 'D';
    drawStroke(test, lineStroke(30));
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls.at(-1)?.strokes).toEqual([lineStroke(0), lineStroke(30)]);
    expect(test.session.cell()).toBe(1);
    expect(rejections(test)).toBe(0);
  });

  it('přijatý zápis s méně tahy, než je obvyklé, se zapíše hned po 1 s', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 2);
    test.recognizer.written = 'D';
    drawStroke(test);
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.session.cell()).toBe(1);
  });

  it('nepřijatý zápis s obvyklým nebo větším počtem tahů zmizí hned po 1 s', () => {
    for (const strokes of [2, 3]) {
      const test = settled();
      test.recognizer.strokeCounts.set('D', 2);
      test.recognizer.written = null;
      for (let stroke = 0; stroke < strokes; stroke += 1) {
        drawStroke(test, lineStroke(stroke * 20));
      }
      test.timers.advance(RECOGNITION_DELAY_MS);
      expect(rejections(test), `${strokes} tahy`).toBe(1);
    }
  });
});

describe('#222 AC2: ťuknutí (tah kratší než 10 px) se nepočítá jako psaní', () => {
  it('nejkratší tah, který se počítá, má 10 px', () => {
    expect(MIN_STROKE_PX).toBe(10);
  });

  it('ťuknutí ani krátký tah nic nenapíše, nevyhodnotí ani nepočítá jako chybu', () => {
    const cases = [
      { label: 'ťuknutí jedním bodem', points: [{ x: 300, y: 300 }] },
      { label: 'ťuknutí s chvěním prstu', points: [...horizontal(3), { x: 301, y: 302 }] },
      { label: 'tah 9 px', points: horizontal(9) },
    ];
    for (const { label, points } of cases) {
      const test = settled();
      test.recognizer.written = null;
      drawStroke(test, points);
      expect(test.session.ink(), `${label}: nic nezůstane`).toEqual([]);
      test.timers.advance(5000);
      expect(test.recognizer.calls, label).toEqual([]);
      expect(rejections(test), label).toBe(0);
      expect(test.session.cell(), label).toBe(0);
    }
  });

  it('tah 12 px se počítá jako psaní', () => {
    const test = settled();
    test.recognizer.written = 'D';
    drawStroke(test, horizontal(12));
    test.timers.advance(RECOGNITION_DELAY_MS);
    expect(test.recognizer.calls).toHaveLength(1);
    expect(test.session.cell()).toBe(1);
  });

  it('ťuknutí mezi tahy písmene zápis nezkazí: vyhodnotí se jen skutečné tahy', () => {
    const test = settled();
    test.recognizer.written = 'D';
    test.recognizer.strokeCounts.set('D', 2);
    drawStroke(test, lineStroke(0));
    drawStroke(test, [{ x: 500, y: 500 }]);
    drawStroke(test, horizontal(40));
    waitUntil(test, () => test.recognizer.calls.length > 0, 2000);
    expect(test.recognizer.calls.at(-1)?.strokes).toEqual([lineStroke(0), horizontal(40)]);
  });
});
