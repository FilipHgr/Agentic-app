import { describe, expect, it } from 'vitest';

import {
  canConfirmBusWriting,
  clearBusWriting,
  confirmBusWriting,
  createBusWriting,
  finishBusStroke,
  resizeBusWriting,
  startBusStroke,
  updateBusWriting,
  writtenNumber,
} from '../../../src/games/bus/logic/busWriting';
import type {
  BusWriting,
  BusWritingBox,
  DigitRecognizer,
} from '../../../src/games/bus/logic/busWriting';
import { createRecognizerLoading } from '../../../src/games/bus/logic/recognizerLoading';
import type { BusSettings } from '../../../src/games/bus/logic/busSettings';
import { recognizeDigit } from '../../../src/shared/logic/digitRecognition';
import type { Stroke } from '../../../src/shared/logic/strokes';
import { RECOGNITION_DELAY_MS, REJECTED_FADE_MS } from '../../../src/shared/logic/writingBox';
import { openBus, rightAnswer, waitForKeypad, wrongAnswer } from './busFakes';

/**
 * Testy k #206 AC4: odpověď psaná prstem do dvou okének jako v Počítání
 * (desítky vlevo, jednotky vpravo). Číslice se rozpozná 1 s po zvednutí
 * prstu, ukáže se v okénku, dítě ji potvrdí ✓ (vyhodnotí se jako ťuknutí na
 * číselník) nebo přepíše; nerozpoznaný zápis vybledne a nic se nepočítá.
 * Rozpoznávání je sdílené (`src/shared/logic/digitRecognition.ts`) a stáhne
 * se až při psaní; když se nestáhne, dítě odpovídá číselníkem.
 */

const AREA = { width: 200, height: 200 };

/**
 * Falešné rozpoznávání: tah, který začíná v bodě x = číslice (0 až 9),
 * je ta číslice; cokoli jiného se nerozpozná.
 */
const fakeRecognizer: DigitRecognizer = (strokes) => {
  const start = strokes[0]?.[0]?.x;
  return start !== undefined && Number.isInteger(start) && start >= 0 && start <= 9 ? start : null;
};

/** Tah, který falešné rozpoznávání přečte jako `digit`. */
function digitStroke(digit: number): Stroke {
  return [
    { x: digit, y: 20 },
    { x: digit + 0.5, y: 180 },
  ];
}

/** Čmáranice, kterou nic nerozpozná. */
const SCRIBBLE: Stroke = [
  { x: 50.5, y: 50 },
  { x: 60.5, y: 70 },
];

/** Dítě napíše tah do okénka `box` v čase `nowMs` (prst dolů a hned nahoru). */
function write(writing: BusWriting, box: BusWritingBox, stroke: Stroke, nowMs: number) {
  return finishBusStroke(startBusStroke(writing, box, nowMs), stroke, nowMs + 100);
}

function later(
  writing: BusWriting,
  nowMs: number,
  recognize: DigitRecognizer | null = fakeRecognizer,
) {
  return updateBusWriting(writing, nowMs, recognize);
}

describe('#206 AC4: číslice se rozpozná 1 s po zvednutí prstu a ukáže se v okénku', () => {
  it('napsaná číslice se rozpozná až 1 s po zvednutí prstu, předtím ✓ nejde', () => {
    let writing = write(createBusWriting(AREA), 1, digitStroke(7), 0);
    writing = later(writing, 100 + RECOGNITION_DELAY_MS - 1);
    expect(writtenNumber(writing)).toBeNull();
    expect(canConfirmBusWriting(writing)).toBe(false);
    writing = later(writing, 100 + RECOGNITION_DELAY_MS);
    expect(writing.boxes[1].value).toBe(7);
    expect(writtenNumber(writing)).toBe(7);
    expect(canConfirmBusWriting(writing)).toBe(true);
  });

  it('desítky vlevo a jednotky vpravo dají dvouciferné číslo: 1 a 5 je 15, 2 a 0 je 20', () => {
    for (const [tens, ones] of [
      [1, 5],
      [2, 0],
      [0, 7],
    ] as const) {
      let writing = write(createBusWriting(AREA), 0, digitStroke(tens), 0);
      writing = write(writing, 1, digitStroke(ones), 300);
      writing = later(writing, 5000);
      expect(writtenNumber(writing)).toBe(tens * 10 + ones);
    }
  });

  it('jediná číslice v kterémkoli okénku je jednociferné číslo', () => {
    for (const box of [0, 1] as const) {
      const writing = later(write(createBusWriting(AREA), box, digitStroke(4), 0), 5000);
      expect(writtenNumber(writing), `okénko ${box}`).toBe(4);
    }
  });

  it('dokud má dítě prst na druhém okénku, nic se nerozpozná', () => {
    let writing = write(createBusWriting(AREA), 0, digitStroke(1), 0);
    writing = startBusStroke(writing, 1, 900);
    writing = later(writing, 2500);
    expect(writing.boxes[0].value).toBeNull();
    writing = finishBusStroke(writing, digitStroke(3), 2600);
    writing = later(writing, 2600 + RECOGNITION_DELAY_MS);
    expect(writtenNumber(writing)).toBe(13);
  });

  it('další tah do okénka rozpoznanou číslici zruší a dítě ji přepíše', () => {
    let writing = later(write(createBusWriting(AREA), 1, digitStroke(3), 0), 2000);
    expect(writtenNumber(writing)).toBe(3);
    writing = startBusStroke(writing, 1, 3000);
    expect(writing.boxes[1].value).toBeNull();
    expect(canConfirmBusWriting(writing)).toBe(false);
  });

  it('nerozpoznaný zápis vybledne, okénko je zase prázdné a nic se nepočítá', () => {
    let writing = write(createBusWriting(AREA), 1, SCRIBBLE, 0);
    writing = later(writing, 100 + RECOGNITION_DELAY_MS);
    expect(writing.boxes[1].strokes).toEqual([]);
    expect(writing.boxes[1].fading).toHaveLength(1);
    expect(canConfirmBusWriting(writing)).toBe(false);
    writing = later(writing, 100 + RECOGNITION_DELAY_MS + REJECTED_FADE_MS);
    expect(writing.boxes[1].fading).toEqual([]);
  });

  it('smazání vyprázdní obě okénka a není to chyba', () => {
    let writing = write(createBusWriting(AREA), 0, digitStroke(1), 0);
    writing = later(write(writing, 1, digitStroke(2), 200), 5000);
    writing = clearBusWriting(writing);
    expect(writtenNumber(writing)).toBeNull();
    expect(writing.boxes.every((box) => box.strokes.length === 0)).toBe(true);
  });

  it('bez staženého rozpoznávání zápis počká a rozpozná se, až se stáhne', () => {
    let writing = write(createBusWriting(AREA), 1, digitStroke(6), 0);
    writing = later(writing, 10_000, null);
    expect(writing.boxes[1].strokes).toHaveLength(1);
    expect(writtenNumber(writing)).toBeNull();
    writing = later(writing, 10_001);
    expect(writtenNumber(writing)).toBe(6);
  });

  it('po otočení zařízení zůstane zápis i rozpoznaná číslice', () => {
    const writing = later(write(createBusWriting(AREA), 1, digitStroke(8), 0), 2000);
    const resized = resizeBusWriting(writing, { width: 100, height: 100 });
    expect(writtenNumber(resized)).toBe(8);
    expect(resized.boxes[1].strokes[0]?.[1]).toEqual({ x: 4.25, y: 90 });
  });

  it('sdílené rozpoznávání ze sdílené části přečte svislou čáru jako 1', () => {
    const line: Stroke = Array.from({ length: 20 }, (_, index) => ({ x: 100, y: 20 + index * 8 }));
    expect(recognizeDigit([line], AREA)).toBe(1);
  });
});

describe('#206 AC4: rozpoznané číslo se vyhodnotí až po ✓', () => {
  /** Napíše do okének číslo `value` (0 až 20) a počká na rozpoznání. */
  function written(value: number): BusWriting {
    const tens = Math.floor(value / 10);
    let writing = createBusWriting(AREA);
    if (tens > 0) {
      writing = write(writing, 0, digitStroke(tens), 0);
    }
    writing = write(writing, 1, digitStroke(value % 10), 200);
    return later(writing, 5000);
  }

  it('po ✓ se správně napsané číslo počítá jako správná odpověď a přičte se hvězdička', () => {
    const test = openBus();
    waitForKeypad(test);
    const result = confirmBusWriting(written(rightAnswer(test)), test.session.answer);
    expect(result.outcome).toBe('correct');
    expect(test.session.starCount()).toBe(1);
    expect(test.changes.at(-1)).toEqual({ kind: 'solved', answer: rightAnswer(test) });
  });

  it('dokud dítě neťukne na ✓, nic se nevyhodnotí', () => {
    const test = openBus();
    waitForKeypad(test);
    written(rightAnswer(test));
    expect(test.session.starCount()).toBe(0);
    expect(test.session.phase()).toBe('waiting');
  });

  it('po ✓ se špatným číslem se okénka vyprázdní, dítě píše znovu a chyba nic nebere', () => {
    const test = openBus();
    waitForKeypad(test);
    const result = confirmBusWriting(written(wrongAnswer(test)), test.session.answer);
    expect(result.outcome).toBe('wrong');
    expect(writtenNumber(result.writing)).toBeNull();
    expect(test.session.starCount()).toBe(0);
    expect(confirmBusWriting(written(rightAnswer(test)), test.session.answer).outcome).toBe(
      'correct',
    );
  });

  it('do 20 jde napsat i odpověď nad 10', () => {
    const test = openBus({ seed: 3 });
    test.gear.hold();
    test.session.chooseSetting({ maxNumber: 20, answerInput: 'writing' });
    test.session.confirmSettings();
    for (let index = 0; index < 40 && rightAnswer(test) <= 10; index += 1) {
      waitForKeypad(test);
      confirmBusWriting(written(rightAnswer(test)), test.session.answer);
      for (let step = 0; step < 400 && test.session.phase() !== 'arriving'; step += 1) {
        test.timers.advance(100);
      }
    }
    expect(rightAnswer(test)).toBeGreaterThan(10);
    waitForKeypad(test);
    expect(confirmBusWriting(written(rightAnswer(test)), test.session.answer).outcome).toBe(
      'correct',
    );
  });

  it('✓ dřív, než lidé dovystupují a donastupují, se nepočítá a zápis zůstane', () => {
    const test = openBus();
    const writing = written(rightAnswer(test));
    const result = confirmBusWriting(writing, test.session.answer);
    expect(result.outcome).toBe('ignored');
    expect(result.writing).toBe(writing);
  });

  it('prázdná okénka ✓ nepotvrdí', () => {
    const test = openBus();
    waitForKeypad(test);
    const result = confirmBusWriting(createBusWriting(AREA), test.session.answer);
    expect(result.outcome).toBe('ignored');
    expect(test.session.starCount()).toBe(0);
  });
});

describe('#206 AC4: rozpoznávání se stáhne až při psaní', () => {
  const keypad: BusSettings = { maxNumber: 10, answerInput: 'keypad' };
  const writing: BusSettings = { maxNumber: 20, answerInput: 'writing' };

  it('s číselníkem se rozpoznávání nestahuje', () => {
    let loads = 0;
    const loading = createRecognizerLoading(() => {
      loads += 1;
      return Promise.resolve(fakeRecognizer);
    });
    loading.stopStarted(keypad);
    expect(loads).toBe(0);
    expect(loading.answerInput(keypad)).toBe('keypad');
  });

  it('s psaním se stáhne jednou a dítě píše do okének i během stahování', async () => {
    let loads = 0;
    const loading = createRecognizerLoading(() => {
      loads += 1;
      return Promise.resolve(fakeRecognizer);
    });
    loading.stopStarted(writing);
    loading.stopStarted(writing);
    expect(loads).toBe(1);
    expect(loading.answerInput(writing)).toBe('writing');
    await Promise.resolve();
    await Promise.resolve();
    expect(loading.status()).toBe('ready');
    expect(loading.recognizer()).toBe(fakeRecognizer);
  });

  it('když se stažení nepovede, dítě odpovídá číselníkem a u další zastávky se to zkusí znovu', async () => {
    let loads = 0;
    let changes = 0;
    const loading = createRecognizerLoading(() => {
      loads += 1;
      return loads === 1 ? Promise.reject(new Error('bez sítě')) : Promise.resolve(fakeRecognizer);
    });
    loading.onChange(() => {
      changes += 1;
    });
    loading.stopStarted(writing);
    await Promise.resolve();
    await Promise.resolve();
    expect(loading.status()).toBe('failed');
    expect(loading.answerInput(writing)).toBe('keypad');
    loading.stopStarted(writing);
    await Promise.resolve();
    await Promise.resolve();
    expect(loads).toBe(2);
    expect(loading.answerInput(writing)).toBe('writing');
    expect(changes).toBeGreaterThanOrEqual(3);
  });
});
