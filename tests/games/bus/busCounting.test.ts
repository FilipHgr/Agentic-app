import { describe, expect, it } from 'vitest';

import type { BusChange, BusPhase, ShownCounts } from '../../../src/games/bus/logic/busSession';
import { BUS_SOUNDS } from '../../../src/games/bus/logic/busSounds';
import { passengersAfter } from '../../../src/games/bus/logic/busStops';
import type { BusStop } from '../../../src/games/bus/logic/busStops';
import {
  ARRIVE_MS,
  BETWEEN_GROUPS_MS,
  DEPART_MS,
  DOOR_MS,
  GET_OFF_HOP_MS,
  GET_OFF_PAUSE_MS,
  GET_OFF_WALK_MS,
  GET_ON_WALK_MS,
  PASSENGER_STAGGER_MS,
  SOLVED_PAUSE_MS,
  stopTimeline,
} from '../../../src/games/bus/logic/busTimeline';
import {
  CALLOUT_STYLE,
  COUNT_STYLE,
  KEY_STYLE,
  PAGE_BACKGROUND,
  changeLabel,
} from '../../../src/games/bus/logic/theme';
import { WHITE, contrastRatio } from '../../../src/shared/logic/theme';
import { labelOf, openBus, rightAnswer, solveStop, waitForKeypad, wrongAnswer } from './busFakes';

/**
 * Testy k #205, #209 a #210: v Autobusu není vidět příklad, dítě jen spočítá,
 * kolik lidí jede dál. Za každého vystupujícího zazní klesající tón, za
 * každého nastupujícího stoupající, nejdřív všichni vystupující, pak
 * nastupující. Nad dveřmi je jedno trvalé číslo za celou zastávku („−3“,
 * „+2“, u smíšené zastávky obě vedle sebe), vidět až do odjezdu autobusu
 * (#209 nahrazuje „−1“/„+1“ po jednom z #205 AC2–AC4). Když autobus
 * zastaví, je nad ním počet lidí, se kterými přijel; během zastávky se
 * nemění a po správné odpovědi se přepíše na nový (#210). Všechno je asi
 * 1,4× pomalejší než v #205 (#210 nahrazuje 2× z #209). Číselník ožije,
 * až všechno doběhne.
 * Pravidla jdou v cyklu přes mnoho zastávek dlouhé jízdy se seedem.
 */

/** Co se mohlo stát během jedné zastávky: hra nic jako příklad neohlásí. */
const STOP_CHANGES: ReadonlySet<BusChange['kind']> = new Set([
  'stopStarted',
  'busStopped',
  'passengerLeft',
  'passengerBoarded',
  'keypadReady',
]);

/** Ohlášení vystoupení a nastoupení zastávky v pořadí, jak přišla. */
function countingOf(changes: readonly BusChange[]): BusChange['kind'][] {
  return changes
    .map((change) => change.kind)
    .filter((kind) => kind === 'passengerLeft' || kind === 'passengerBoarded');
}

function isBeforeDeparture(phase: BusPhase): boolean {
  return phase === 'solved' || phase === 'celebrating';
}

/** Dlouhá jízda: pro každou zastávku vše, co hra během ní ohlásila a zahrála. */
function rideStops(seed: number, count: number) {
  const test = openBus({ seed });
  const stops: {
    readonly stop: BusStop;
    readonly changes: BusChange[];
    readonly sounds: string[];
    /** Čísla nad dveřmi, když ožije číselník, po chybě, po správné odpovědi a s odjezdem. */
    readonly counts: {
      readonly keypad: ShownCounts;
      readonly wrong: ShownCounts;
      readonly solved: ShownCounts;
      readonly departing: ShownCounts;
    };
  }[] = [];
  for (let index = 0; index < count; index += 1) {
    const changesFrom = test.changes.length - 1;
    const soundsFrom = test.sounds.played.length;
    waitForKeypad(test);
    const stop = test.session.stop();
    const changes = test.changes.slice(changesFrom);
    const sounds = test.sounds.played.slice(soundsFrom);
    const keypad = test.session.shownCounts();
    test.session.answer(wrongAnswer(test));
    const wrong = test.session.shownCounts();
    test.session.answer(rightAnswer(test));
    const solved = test.session.shownCounts();
    // Po 10. hvězdičce se nejdřív slaví, autobus odjede až po kartě s mapou.
    for (let step = 0; step < 400 && isBeforeDeparture(test.session.phase()); step += 1) {
      test.timers.advance(100);
    }
    expect(test.session.phase(), `${labelOf(stop)}: autobus odjíždí`).toBe('departing');
    const departing = test.session.shownCounts();
    stops.push({ stop, changes, sounds, counts: { keypad, wrong, solved, departing } });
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
  it('během zastávky hra ohlásí jen příjezd, zastavení s počtem lidí, vystupující, nastupující a číselník, žádný příklad', () => {
    for (const { stop, changes } of RIDE) {
      expect(changes[0]?.kind, labelOf(stop)).toBe('stopStarted');
      for (const change of changes) {
        expect(STOP_CHANGES.has(change.kind), `${labelOf(stop)}: ${change.kind}`).toBe(true);
      }
    }
  });

  it('po správné odpovědi hra ukáže jen nový počet lidí v autobuse, žádný příklad', () => {
    const test = openBus();
    waitForKeypad(test);
    const before = test.changes.length;
    test.session.answer(rightAnswer(test));
    expect(test.changes.slice(before)).toEqual([{ kind: 'solved', answer: rightAnswer(test) }]);
    expect(test.session.solvedAnswer()).toBe(passengersAfter(test.session.stop()));
    expect(test.session.busCount()).toBe(passengersAfter(test.session.stop()));
  });
});

describe('#205 AC2, AC3, #209 AC3: každý, kdo vystoupí nebo nastoupí, se ohlásí', () => {
  it('hra ohlásí každého vystupujícího i každého nastupujícího', () => {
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

  it('nejdřív vystupují všichni, pak nastupují', () => {
    for (const { stop, changes } of RIDE) {
      const expected = [
        ...Array.from({ length: stop.off }, () => 'passengerLeft'),
        ...Array.from({ length: stop.on }, () => 'passengerBoarded'),
      ];
      expect(countingOf(changes), labelOf(stop)).toEqual(expected);
    }
  });

  it('lidé procházejí dveřmi postupně jeden po druhém', () => {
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

  it('za každého vystupujícího zazní klesající tón a za každého nastupujícího stoupající (#209 AC3)', () => {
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

  it('„−N“ je teplé (oranžovočervené) a „+N“ zelené, obojí s kontrastem aspoň 3 : 1 (#209 AC1)', () => {
    expect(CALLOUT_STYLE.leftSign).toBe('−');
    expect(CALLOUT_STYLE.boardedSign).toBe('+');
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

  it('po odchodu z hry uprostřed vystupování už nikdo nevystoupí ani nenastoupí a nic nezazní', () => {
    const test = openBus();
    const timeline = stopTimeline(test.session.stop());
    test.timers.advance(timeline.doorOpensMs);
    test.session.leave();
    const changes = test.changes.length;
    const sounds = test.sounds.played.length;
    test.timers.advance(40_000);
    expect(test.changes).toHaveLength(changes);
    expect(test.sounds.played).toHaveLength(sounds);
  });
});

/** Co má být nad dveřmi po celé zastávce: „−N“ jen když někdo vystoupil, „+N“ jen když nastoupil. */
function countsOf(stop: BusStop): ShownCounts {
  return { left: stop.off > 0 ? stop.off : null, boarded: stop.on > 0 ? stop.on : null };
}

describe('#209 AC1, AC2: jedno trvalé číslo za celou zastávku', () => {
  it('nad dveřmi je jedno číslo s počtem všech, kdo vystoupili, a jedno za všechny, kdo nastoupili', () => {
    for (const { stop, counts } of RIDE) {
      expect(counts.keypad, labelOf(stop)).toEqual(countsOf(stop));
    }
    expect(changeLabel('left', 3)).toBe('−3');
    expect(changeLabel('boarded', 2)).toBe('+2');
  });

  it('u zastávky, kde někdo vystoupí i nastoupí, jsou vidět obě čísla zároveň', () => {
    const mixed = RIDE.filter(({ stop }) => stop.off > 0 && stop.on > 0);
    expect(mixed.length, 'jízda má smíšené zastávky').toBeGreaterThan(3);
    for (const { stop, counts } of mixed) {
      expect(counts.keypad.left, labelOf(stop)).toBe(stop.off);
      expect(counts.keypad.boarded, labelOf(stop)).toBe(stop.on);
    }
  });

  it('číslo naskočí, když dveřmi projde první vystupující (nastupující), a celý počet se už nemění', () => {
    const test = openBus({ seed: 5 });
    const played = test.session.stop();
    const timeline = stopTimeline(played);
    expect(test.session.shownCounts()).toEqual({ left: null, boarded: null });
    const moments = [
      ...timeline.leftMs.map((ms) => ({ ms, kind: 'left' as const })),
      ...timeline.boardedMs.map((ms) => ({ ms, kind: 'boarded' as const })),
    ];
    let nowMs = 0;
    for (const { ms, kind } of moments) {
      test.timers.advance(ms - 1 - nowMs);
      const before = test.session.shownCounts();
      test.timers.advance(1);
      nowMs = ms;
      const after = test.session.shownCounts();
      if (kind === 'left') {
        expect(after.left, `${labelOf(played)} v ${ms} ms`).toBe(played.off);
        expect(after.boarded, `${labelOf(played)} v ${ms} ms`).toBe(before.boarded);
      } else {
        expect(after.boarded, `${labelOf(played)} v ${ms} ms`).toBe(played.on);
        expect(after.left, `${labelOf(played)} v ${ms} ms`).toBe(before.left);
      }
    }
  });

  it('čísla zůstanou vidět i při odpovídání, po chybě taky', () => {
    for (const { stop, counts } of RIDE) {
      expect(counts.wrong, `${labelOf(stop)} po chybě`).toEqual(countsOf(stop));
    }
  });

  it('po správné odpovědi čísla zastávky zmizí, aby se s novým počtem nečetla jako špatný příklad (#210 AC2)', () => {
    for (const { stop, counts } of RIDE) {
      expect(counts.solved, `${labelOf(stop)} po správné odpovědi`).toEqual({
        left: null,
        boarded: null,
      });
    }
  });

  it('čísla zmizí, když autobus odjíždí, a nová zastávka začne bez čísel', () => {
    for (const { stop, counts } of RIDE) {
      expect(counts.departing, labelOf(stop)).toEqual({ left: null, boarded: null });
    }
    const test = openBus();
    solveStop(test);
    expect(test.session.phase()).toBe('arriving');
    expect(test.session.shownCounts()).toEqual({ left: null, boarded: null });
  });
});

/** Co bylo ve štítku nad autobusem během jedné zastávky (#210). */
interface CountWatch {
  readonly stop: BusStop;
  /** Počet ve štítku před zastavením autobusu (při příjezdu). */
  readonly whileArriving: (number | null)[];
  /** Počet ve štítku od zastavení až do ožití číselníku, po kouscích 50 ms. */
  readonly duringStop: (number | null)[];
  readonly afterWrong: number | null;
  readonly afterRight: number | null;
  readonly departing: number | null;
}

/** Dlouhá jízda po kouscích 50 ms: co bylo ve štítku s počtem v každé chvíli zastávky. */
function watchCounts(seed: number, count: number): CountWatch[] {
  const test = openBus({ seed });
  const watched: CountWatch[] = [];
  for (let index = 0; index < count; index += 1) {
    const stop = test.session.stop();
    const changesFrom = test.changes.length;
    const stopped = (): boolean =>
      test.changes.slice(changesFrom).some((change) => change.kind === 'busStopped');
    const whileArriving: (number | null)[] = [];
    const duringStop: (number | null)[] = [];
    for (let step = 0; step < 400 && !test.session.countingDone(); step += 1) {
      (stopped() ? duringStop : whileArriving).push(test.session.busCount());
      test.timers.advance(50);
    }
    duringStop.push(test.session.busCount());
    test.session.answer(wrongAnswer(test));
    const afterWrong = test.session.busCount();
    test.session.answer(rightAnswer(test));
    const afterRight = test.session.busCount();
    for (let step = 0; step < 400 && isBeforeDeparture(test.session.phase()); step += 1) {
      test.timers.advance(100);
    }
    const departing = test.session.busCount();
    watched.push({ stop, whileArriving, duringStop, afterWrong, afterRight, departing });
    for (let step = 0; step < 400 && test.session.phase() !== 'arriving'; step += 1) {
      test.timers.advance(50);
    }
  }
  return watched;
}

const COUNT_RIDE = [7, 20261130].flatMap((seed) => watchCounts(seed, 12));

describe('#210 AC1, AC2, AC5: počet lidí nad autobusem', () => {
  it('když autobus zastaví, ukáže se počet lidí, se kterými přijel; při příjezdu ještě není', () => {
    for (const { stop, whileArriving, duringStop } of COUNT_RIDE) {
      expect(whileArriving.length, `${labelOf(stop)}: autobus nejdřív přijíždí`).toBeGreaterThan(0);
      for (const shown of whileArriving) {
        expect(shown, `${labelOf(stop)} při příjezdu`).toBeNull();
      }
      expect(duringStop[0], `${labelOf(stop)} po zastavení`).toBe(stop.before);
    }
  });

  it('počet se ohlásí, přesně když autobus zastaví a začnou se otevírat dveře', () => {
    const test = openBus({ seed: 5 });
    const stop = test.session.stop();
    const timeline = stopTimeline(stop);
    test.timers.advance(timeline.doorOpensMs - 1);
    expect(test.session.busCount()).toBeNull();
    test.timers.advance(1);
    expect(test.session.busCount()).toBe(stop.before);
    expect(test.changes.at(-1)).toEqual({ kind: 'busStopped', count: stop.before });
  });

  it('během vystupování a nastupování se počet nemění, ani po chybné odpovědi', () => {
    for (const { stop, duringStop, afterWrong } of COUNT_RIDE) {
      for (const shown of duringStop) {
        expect(shown, `${labelOf(stop)} během zastávky`).toBe(stop.before);
      }
      expect(afterWrong, `${labelOf(stop)} po chybě`).toBe(stop.before);
    }
  });

  it('po správné odpovědi se počet přepíše na nový, ten jede dál a na další zastávce je výchozí', () => {
    for (const [index, { stop, afterRight }] of COUNT_RIDE.entries()) {
      expect(afterRight, `${labelOf(stop)} po správné odpovědi`).toBe(passengersAfter(stop));
      const next = COUNT_RIDE[index + 1];
      if (next !== undefined && index % 12 !== 11) {
        expect(next.stop.before, `${labelOf(stop)}: další zastávka`).toBe(afterRight);
        expect(next.duringStop[0], `${labelOf(stop)}: další zastávka`).toBe(afterRight);
      }
    }
  });

  it('po správné odpovědi není vidět zároveň nový počet a čísla zastávky, jen nový počet (#210 AC2)', () => {
    for (const seed of [3, 11, 20261129]) {
      const test = openBus({ seed });
      for (let index = 0; index < 12; index += 1) {
        waitForKeypad(test);
        const stop = test.session.stop();
        expect(test.session.shownCounts(), `${labelOf(stop)} před odpovědí`).toEqual(
          countsOf(stop),
        );
        test.session.answer(rightAnswer(test));
        const shown = test.session.shownCounts();
        expect(test.session.busCount(), labelOf(stop)).toBe(passengersAfter(stop));
        expect(shown.left === null && shown.boarded === null, labelOf(stop)).toBe(true);
        solveStop(test);
      }
    }
  });

  it('štítek s počtem má tmavé číslo v bílém štítku, jinak než barevná „−N“ a „+N“ i světle modrá tlačítka', () => {
    expect(COUNT_STYLE.fill).toBe(WHITE);
    expect(COUNT_STYLE.fill).not.toBe(KEY_STYLE.fill);
    expect(COUNT_STYLE.digit).not.toBe(KEY_STYLE.digit);
    expect(contrastRatio(COUNT_STYLE.digit, COUNT_STYLE.fill)).toBeGreaterThanOrEqual(7);
    expect(COUNT_STYLE.digit).not.toBe(CALLOUT_STYLE.leftColor);
    expect(COUNT_STYLE.digit).not.toBe(CALLOUT_STYLE.boardedColor);
    expect(contrastRatio(COUNT_STYLE.border, PAGE_BACKGROUND)).toBeGreaterThan(3);
  });

  it('když autobus odjíždí, štítek zmizí s čísly zastávky', () => {
    for (const { stop, departing } of COUNT_RIDE) {
      expect(departing, labelOf(stop)).toBeNull();
    }
  });
});

/** Časy z #205, proti kterým má být #210 asi 1,4× pomalejší (#209 byl 2×). */
const SPEED_205 = {
  příjezd: { now: ARRIVE_MS, before: 1600 },
  dveře: { now: DOOR_MS, before: 400 },
  'další cestující': { now: PASSENGER_STAGGER_MS, before: 450 },
  vystoupení: { now: GET_OFF_WALK_MS, before: 1300 },
  'poskočení v okně': { now: GET_OFF_HOP_MS, before: 300 },
  'postání na chodníku': { now: GET_OFF_PAUSE_MS, before: 300 },
  nastoupení: { now: GET_ON_WALK_MS, before: 1000 },
  'mezi vystupováním a nastupováním': { now: BETWEEN_GROUPS_MS, before: 250 },
  odjezd: { now: DEPART_MS, before: 1300 },
} as const;

/** Nejdelší zastávka: 5 lidí vystoupí a 5 nastoupí. */
const LONGEST_STOP = { before: 10, off: 5, on: 5 };

/**
 * Jak dlouho trvala zastávka v #205 od příjezdu po odjezd (stejný výpočet
 * jako `stopTimeline` s časy z #205), aby šlo porovnat celou zastávku.
 */
function durationIn205(stop: BusStop): number {
  const t = SPEED_205;
  const doorOpen = t.příjezd.before + t.dveře.before;
  const stagger = t['další cestující'].before;
  const offEnd =
    stop.off > 0 ? doorOpen + (stop.off - 1) * stagger + t.vystoupení.before : doorOpen;
  const onFrom = stop.off > 0 ? offEnd + t['mezi vystupováním a nastupováním'].before : doorOpen;
  const onEnd = stop.on > 0 ? onFrom + (stop.on - 1) * stagger + t.nastoupení.before : onFrom;
  return Math.max(offEnd, onEnd) + t.dveře.before + t.odjezd.before;
}

describe('#210 AC3: zastávka je asi 1,4× pomalejší než v #205 (místo 2× z #209 AC4)', () => {
  it('příjezd, dveře, vystoupení, nastoupení a odjezd trvají 1,3× až 1,5× déle než v #205', () => {
    for (const [name, { now, before }] of Object.entries(SPEED_205)) {
      expect(now / before, name).toBeGreaterThanOrEqual(1.3);
      expect(now / before, name).toBeLessThanOrEqual(1.5);
    }
  });

  it('celá zastávka od příjezdu po odjezd trvá 1,3× až 1,5× déle než v #205', () => {
    for (const stop of [LONGEST_STOP, { before: 6, off: 3, on: 2 }, { before: 2, off: 0, on: 4 }]) {
      const ratio = (stopTimeline(stop).keypadMs + DEPART_MS) / durationIn205(stop);
      expect(ratio, labelOf(stop)).toBeGreaterThanOrEqual(1.3);
      expect(ratio, labelOf(stop)).toBeLessThanOrEqual(1.5);
    }
  });

  it('mezi dvěma lidmi ve dveřích je vidět pauza: další poskočí v okně, až předchozí z okna zmizí', () => {
    for (const stop of [LONGEST_STOP, { before: 6, off: 3, on: 2 }, { before: 2, off: 0, on: 4 }]) {
      const timeline = stopTimeline(stop);
      for (let index = 1; index < timeline.getOffMs.length; index += 1) {
        const previousOut = (timeline.getOffMs[index - 1] ?? 0) + GET_OFF_HOP_MS;
        expect(timeline.getOffMs[index], labelOf(stop)).toBeGreaterThan(previousOut);
      }
      for (const passes of [timeline.leftMs, timeline.boardedMs]) {
        for (let index = 1; index < passes.length; index += 1) {
          expect(
            (passes[index] ?? 0) - (passes[index - 1] ?? 0),
            `${labelOf(stop)}: odstup ve dveřích`,
          ).toBeGreaterThanOrEqual(600);
        }
      }
    }
  });

  it('i zastávka s 5 + 5 lidmi trvá od příjezdu po odjezd asi 14 s, nejvýš 15 s', () => {
    const timeline = stopTimeline(LONGEST_STOP);
    expect(timeline.keypadMs + DEPART_MS).toBeGreaterThanOrEqual(13_000);
    expect(timeline.keypadMs + DEPART_MS).toBeLessThanOrEqual(15_000);
  });

  it('i s chvílí na novém počtu po správné odpovědi se 5 + 5 vejde do 15 s', () => {
    const timeline = stopTimeline(LONGEST_STOP);
    expect(timeline.keypadMs + SOLVED_PAUSE_MS + DEPART_MS).toBeLessThanOrEqual(15_000);
  });
});

describe('#205 AC5, #209 AC6: číselník až po doběhu nástupu i výstupu', () => {
  it('číselník ožije až po posledním vystupujícím a nastupujícím a po zavření dveří', () => {
    for (const { stop, changes } of RIDE) {
      const kinds = changes.map((change) => change.kind);
      expect(kinds.at(-1), labelOf(stop)).toBe('keypadReady');
      const timeline = stopTimeline(stop);
      const last = Math.max(0, ...timeline.leftMs, ...timeline.boardedMs);
      expect(timeline.keypadMs, labelOf(stop)).toBeGreaterThan(last);
      expect(timeline.keypadMs, labelOf(stop)).toBeGreaterThanOrEqual(
        timeline.doorClosesMs + DOOR_MS,
      );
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
