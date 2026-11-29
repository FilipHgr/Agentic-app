import { describe, expect, it } from 'vitest';

import type { BusChange } from '../../../src/games/bus/logic/busSession';
import { BUS_SOUNDS } from '../../../src/games/bus/logic/busSounds';
import { passengersAfter } from '../../../src/games/bus/logic/busStops';
import type { BusStop } from '../../../src/games/bus/logic/busStops';
import { CHANGE_SYMBOL_MS, stopTimeline } from '../../../src/games/bus/logic/busTimeline';
import { CALLOUT_STYLE, PAGE_BACKGROUND } from '../../../src/games/bus/logic/theme';
import { WHITE, contrastRatio } from '../../../src/shared/logic/theme';
import { labelOf, openBus, rightAnswer, solveStop, waitForKeypad } from './busFakes';

/**
 * Testy k #205: v Autobusu není vidět příklad, dítě jen spočítá, kolik lidí
 * jede dál. Za každého vystupujícího vyskočí nad dveřmi „−1“ s klesajícím
 * tónem, za každého nastupujícího „+1“ se stoupajícím, nejdřív všichni
 * vystupující, pak nastupující. Číselník ožije, až všechno doběhne.
 * Pravidla jdou v cyklu přes mnoho zastávek dlouhé jízdy se seedem.
 */

/** Co se mohlo stát během jedné zastávky: hra nic jako příklad neohlásí. */
const STOP_CHANGES: ReadonlySet<BusChange['kind']> = new Set([
  'stopStarted',
  'passengerLeft',
  'passengerBoarded',
  'keypadReady',
]);

/** Ohlášení „−1“ a „+1“ zastávky v pořadí, jak přišla. */
function countingOf(changes: readonly BusChange[]): BusChange['kind'][] {
  return changes
    .map((change) => change.kind)
    .filter((kind) => kind === 'passengerLeft' || kind === 'passengerBoarded');
}

/** Dlouhá jízda: pro každou zastávku vše, co hra během ní ohlásila a zahrála. */
function rideStops(seed: number, count: number) {
  const test = openBus({ seed });
  const stops: {
    readonly stop: BusStop;
    readonly changes: BusChange[];
    readonly sounds: string[];
  }[] = [];
  for (let index = 0; index < count; index += 1) {
    const changesFrom = test.changes.length - 1;
    const soundsFrom = test.sounds.played.length;
    waitForKeypad(test);
    stops.push({
      stop: test.session.stop(),
      changes: test.changes.slice(changesFrom),
      sounds: test.sounds.played.slice(soundsFrom),
    });
    solveStop(test);
  }
  return stops;
}

const RIDE = [3, 11, 20261129].flatMap((seed) => rideStops(seed, 12));

/** Výšky tónů zvuku za sebou. */
function pitches(name: 'passengerLeft' | 'passengerBoarded'): number[] {
  return BUS_SOUNDS[name].map((tone) => tone.frequencyHz);
}

describe('#205 AC1: příklad není nikde vidět', () => {
  it('během zastávky hra ohlásí jen příjezd, „−1“, „+1“ a číselník, žádný příklad', () => {
    for (const { stop, changes } of RIDE) {
      expect(changes[0]?.kind, labelOf(stop)).toBe('stopStarted');
      for (const change of changes) {
        expect(STOP_CHANGES.has(change.kind), `${labelOf(stop)}: ${change.kind}`).toBe(true);
      }
    }
  });

  it('po správné odpovědi hra ukáže jen zelené číslo odpovědi', () => {
    const test = openBus();
    waitForKeypad(test);
    const before = test.changes.length;
    test.session.answer(rightAnswer(test));
    expect(test.changes.slice(before)).toEqual([{ kind: 'solved', answer: rightAnswer(test) }]);
    expect(test.session.solvedAnswer()).toBe(passengersAfter(test.session.stop()));
  });
});

describe('#205 AC2, AC3: kdo vystoupí, ukáže „−1“, kdo nastoupí, „+1“', () => {
  it('každý vystupující má své „−1“ a každý nastupující své „+1“', () => {
    for (const { stop, changes } of RIDE) {
      const counting = countingOf(changes);
      expect(
        counting.filter((kind) => kind === 'passengerLeft'),
        labelOf(stop),
      ).toHaveLength(stop.off);
      expect(
        counting.filter((kind) => kind === 'passengerBoarded'),
        labelOf(stop),
      ).toHaveLength(stop.on);
    }
  });

  it('nejdřív vystupují všichni, pak nastupují: všechna „−1“ jsou před prvním „+1“', () => {
    for (const { stop, changes } of RIDE) {
      const expected = [
        ...Array.from({ length: stop.off }, () => 'passengerLeft'),
        ...Array.from({ length: stop.on }, () => 'passengerBoarded'),
      ];
      expect(countingOf(changes), labelOf(stop)).toEqual(expected);
    }
  });

  it('„−1“ a „+1“ přicházejí postupně jeden po druhém, jak lidé procházejí dveřmi', () => {
    for (const stop of [
      { before: 5, off: 2, on: 0 },
      { before: 3, off: 0, on: 2 },
      { before: 10, off: 5, on: 5 },
    ]) {
      const timeline = stopTimeline(stop);
      const moments = [...timeline.leftMs, ...timeline.boardedMs];
      expect(moments, labelOf(stop)).toHaveLength(stop.off + stop.on);
      for (let index = 1; index < moments.length; index += 1) {
        expect(moments[index], labelOf(stop)).toBeGreaterThan(moments[index - 1] ?? Infinity);
      }
      for (const [index, start] of timeline.getOffMs.entries()) {
        expect(timeline.leftMs[index], 'vystoupí po vyražení').toBeGreaterThan(start);
      }
      for (const [index, start] of timeline.getOnMs.entries()) {
        expect(timeline.boardedMs[index], 'nastoupí po vyražení').toBeGreaterThan(start);
      }
    }
  });

  it('„−1“ zazní s klesajícím tónem a „+1“ se stoupajícím, ke každému cestujícímu jeden', () => {
    const left = pitches('passengerLeft');
    const boarded = pitches('passengerBoarded');
    expect(left.at(-1)).toBeLessThan(left[0] ?? 0);
    expect(boarded.at(-1)).toBeGreaterThan(boarded[0] ?? Infinity);
    for (const { stop, sounds } of RIDE) {
      expect(
        sounds.filter((name) => name === 'passengerLeft'),
        labelOf(stop),
      ).toHaveLength(stop.off);
      expect(
        sounds.filter((name) => name === 'passengerBoarded'),
        labelOf(stop),
      ).toHaveLength(stop.on);
    }
  });

  it('„−1“ je teplé (oranžovočervené) a „+1“ zelené, obojí s kontrastem aspoň 3 : 1', () => {
    expect(CALLOUT_STYLE.leftSymbol).toBe('−1');
    expect(CALLOUT_STYLE.boardedSymbol).toBe('+1');
    const channels = (color: string): number[] =>
      [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
    const [leftRed = 0, leftGreen = 0, leftBlue = 0] = channels(CALLOUT_STYLE.leftColor);
    expect(leftRed, 'teplá barva').toBeGreaterThan(leftGreen);
    expect(leftGreen, 'teplá barva').toBeGreaterThanOrEqual(leftBlue);
    const [boardedRed = 0, boardedGreen = 0, boardedBlue = 0] = channels(
      CALLOUT_STYLE.boardedColor,
    );
    expect(boardedGreen, 'zelená').toBeGreaterThan(Math.max(boardedRed, boardedBlue));
    for (const color of [CALLOUT_STYLE.leftColor, CALLOUT_STYLE.boardedColor]) {
      for (const background of [PAGE_BACKGROUND, WHITE]) {
        expect(contrastRatio(color, background), `${color} na ${background}`).toBeGreaterThan(3);
      }
    }
  });

  it('po odchodu z hry uprostřed vystupování už žádné „−1“ ani „+1“ nepřijde a nic nezazní', () => {
    const test = openBus();
    const timeline = stopTimeline(test.session.stop());
    test.timers.advance(timeline.doorOpensMs);
    test.session.leave();
    const changes = test.changes.length;
    const sounds = test.sounds.played.length;
    test.timers.advance(20_000);
    expect(test.changes).toHaveLength(changes);
    expect(test.sounds.played).toHaveLength(sounds);
  });
});

describe('#205 AC4: „−1“ a „+1“ zmizí do 1 s', () => {
  it('symbol je vidět nejvýš 1 s', () => {
    expect(CHANGE_SYMBOL_MS).toBeLessThanOrEqual(1000);
  });
});

describe('#205 AC5: číselník až po doběhu nástupu i výstupu', () => {
  it('číselník ožije až po posledním „−1“ nebo „+1“, zavření dveří a zmizení symbolu', () => {
    for (const { stop, changes } of RIDE) {
      const kinds = changes.map((change) => change.kind);
      expect(kinds.at(-1), labelOf(stop)).toBe('keypadReady');
      const timeline = stopTimeline(stop);
      const last = Math.max(0, ...timeline.leftMs, ...timeline.boardedMs);
      expect(timeline.keypadMs, labelOf(stop)).toBeGreaterThanOrEqual(last + CHANGE_SYMBOL_MS);
      expect(timeline.keypadMs, labelOf(stop)).toBeGreaterThan(timeline.doorClosesMs);
    }
  });

  it('dokud lidé vystupují a nastupují, ťuknutí do číselníku se nepočítá', () => {
    const test = openBus({ seed: 5 });
    const timeline = stopTimeline(test.session.stop());
    let nowMs = 0;
    for (const ms of [...timeline.leftMs, ...timeline.boardedMs]) {
      test.timers.advance(ms - nowMs);
      nowMs = ms;
      expect(test.session.answer(rightAnswer(test)), `v ${ms} ms`).toBe('ignored');
    }
    test.timers.advance(timeline.keypadMs - nowMs);
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);
  });
});
