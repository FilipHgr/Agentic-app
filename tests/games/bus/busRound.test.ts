import { describe, expect, it } from 'vitest';

import { HINT_AFTER_MISTAKES } from '../../../src/games/bus/logic/busSession';
import { passengersAfter } from '../../../src/games/bus/logic/busStops';
import {
  ARRIVE_MS,
  DEPART_MS,
  DOOR_MS,
  SOLVED_PAUSE_MS,
  stopTimeline,
} from '../../../src/games/bus/logic/busTimeline';
import { BUS_PROGRESS_KEY } from '../../../src/games/bus/storage/progressStorage';
import {
  MemoryStorage,
  openBus,
  rightAnswer,
  solveStop,
  waitForKeypad,
  wrongAnswer,
} from './busFakes';

/**
 * Testy k #202 AC2 a AC3 a #205 AC5: kolo na zastávce. Autobus přijede,
 * otevřou se dveře, lidé vystoupí a nastoupí, dveře se zavřou a teprve pak
 * ožije číselník (příklad se neukazuje, viz `busCounting.test.ts`).
 * Správně: hvězdička, autobus odjede a přijede na další zastávku s novým
 * počtem. Chyba: tichý tón, nic se nebere, po 2. chybě
 * nápověda s očíslovanými cestujícími.
 */

describe('#202 AC2, #205 AC5: číselník ožije, až se zavřou dveře', () => {
  it('po otevření hry autobus přijíždí a číselník ještě nejde', () => {
    const test = openBus();
    expect(test.changes[0]?.kind).toBe('stopStarted');
    expect(test.session.phase()).toBe('arriving');
    expect(test.session.countingDone()).toBe(false);
    expect(test.session.answer(rightAnswer(test))).toBe('ignored');
  });

  it('číselník ožije přesně po příjezdu, vystoupení, nastoupení a zavření dveří', () => {
    const test = openBus();
    const timeline = stopTimeline(test.session.stop());
    test.timers.advance(timeline.keypadMs - 1);
    expect(test.session.countingDone()).toBe(false);
    expect(test.session.answer(rightAnswer(test))).toBe('ignored');
    test.timers.advance(1);
    expect(test.session.countingDone()).toBe(true);
    expect(test.changes.at(-1)?.kind).toBe('keypadReady');
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
  });

  it('dveře se otevřou až po příjezdu, vystupující jdou dřív než nastupující a dveře se zavřou po všech', () => {
    for (const stop of [
      { before: 5, off: 2, on: 0 },
      { before: 3, off: 0, on: 2 },
      { before: 5, off: 2, on: 1 },
      { before: 10, off: 5, on: 5 },
    ]) {
      const timeline = stopTimeline(stop);
      expect(timeline.doorOpensMs).toBe(ARRIVE_MS);
      expect(timeline.getOffMs).toHaveLength(stop.off);
      expect(timeline.getOnMs).toHaveLength(stop.on);
      const firstOn = timeline.getOnMs[0] ?? Infinity;
      for (const off of timeline.getOffMs) {
        expect(off).toBeGreaterThanOrEqual(ARRIVE_MS + DOOR_MS);
        expect(off).toBeLessThan(firstOn);
      }
      const lastWalk = Math.max(...timeline.getOffMs, ...timeline.getOnMs);
      expect(timeline.doorClosesMs).toBeGreaterThan(lastWalk);
      expect(timeline.keypadMs).toBeGreaterThanOrEqual(timeline.doorClosesMs + DOOR_MS);
    }
  });

  it('ani nejdelší zastávka (5 vystoupí a 5 nastoupí) netrvá do číselníku déle než 15 s (#210 AC3, v #209 20 s)', () => {
    expect(stopTimeline({ before: 10, off: 5, on: 5 }).keypadMs).toBeLessThanOrEqual(15_000);
  });
});

describe('#202 AC3: správná odpověď dá hvězdičku a autobus jede dál', () => {
  it('po správné odpovědi se přičte hvězdička a zazní veselá melodie', () => {
    const test = openBus();
    waitForKeypad(test);
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);
    expect(test.sounds.played).toContain('correct');
    expect(test.session.solvedAnswer()).toBe(rightAnswer(test));
  });

  it('chvíli zůstane nový počet lidí nad autobusem, pak autobus odjede doprava a přijede na další zastávku', () => {
    const test = openBus();
    waitForKeypad(test);
    const stop = test.session.stop();
    test.session.answer(rightAnswer(test));
    test.timers.advance(SOLVED_PAUSE_MS);
    expect(test.session.phase()).toBe('departing');
    expect(test.session.countingDone()).toBe(false);
    test.timers.advance(DEPART_MS);
    expect(test.session.phase()).toBe('arriving');
    expect(test.session.stop().before).toBe(passengersAfter(stop));
  });

  it('autobus přijede na další zastávku s tolika lidmi, kolik jich jelo dál, i po mnoha zastávkách', () => {
    const test = openBus({ seed: 7 });
    for (let index = 0; index < 25; index += 1) {
      waitForKeypad(test);
      const answer = rightAnswer(test);
      solveStop(test);
      expect(test.session.stop().before).toBe(answer);
    }
  });

  it('během odjezdu a příjezdu se ťuknutí do číselníku nepočítají', () => {
    const test = openBus();
    waitForKeypad(test);
    test.session.answer(rightAnswer(test));
    expect(test.session.answer(rightAnswer(test))).toBe('ignored');
    test.timers.advance(SOLVED_PAUSE_MS);
    expect(test.session.answer(0)).toBe('ignored');
    expect(test.session.starCount()).toBe(1);
  });

  it('hvězdičky se uloží a po znovuotevření hry zůstanou', () => {
    const storage = new MemoryStorage();
    const test = openBus({ storage });
    solveStop(test);
    solveStop(test);
    expect(storage.data.get(BUS_PROGRESS_KEY)).toBe('{"earned":2}');
    expect(openBus({ storage }).session.starCount()).toBe(2);
  });

  it('když úložiště nejde, hra jede dál s hvězdičkami v paměti a dítě nic nevidí', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const test = openBus({ storage });
    solveStop(test);
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#202 AC3: chyba netrestá', () => {
  it('po špatné odpovědi zazní tichý tón, hvězdička se nebere a zastávka zůstává', () => {
    const storage = new MemoryStorage();
    const test = openBus({ storage });
    solveStop(test);
    waitForKeypad(test);
    const stop = test.session.stop();
    expect(test.session.answer(wrongAnswer(test))).toBe('wrong');
    expect(test.sounds.played).toContain('wrong');
    expect(test.session.starCount()).toBe(1);
    expect(test.session.stop()).toBe(stop);
    expect(test.session.phase()).toBe('waiting');
  });

  it('po chybě jde odpovědět znovu a správná odpověď dá hvězdičku', () => {
    const test = openBus();
    waitForKeypad(test);
    test.session.answer(wrongAnswer(test));
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#202 AC3: po 2. chybě nápověda', () => {
  it('nápověda se ukáže po 2. chybě, po 1. ještě ne', () => {
    expect(HINT_AFTER_MISTAKES).toBe(2);
    const test = openBus();
    waitForKeypad(test);
    test.session.answer(wrongAnswer(test));
    expect(test.session.hintVisible()).toBe(false);
    test.session.answer(wrongAnswer(test));
    expect(test.session.hintVisible()).toBe(true);
    expect(test.changes.filter((change) => change.kind === 'hintShown')).toHaveLength(1);
  });

  it('další chyby nápovědu neopakují a nová zastávka začne bez nápovědy', () => {
    const test = openBus();
    waitForKeypad(test);
    for (let mistake = 0; mistake < 4; mistake += 1) {
      test.session.answer(wrongAnswer(test));
    }
    expect(test.changes.filter((change) => change.kind === 'hintShown')).toHaveLength(1);
    solveStop(test);
    expect(test.session.hintVisible()).toBe(false);
  });
});

describe('odchod z hry', () => {
  it('domečkem jde odejít kdykoli; po odchodu nic nedoběhne a zvuky ztichnou', () => {
    const test = openBus();
    expect(test.session.homeAvailable()).toBe(true);
    test.session.leave();
    const changes = test.changes.length;
    test.timers.advance(60_000);
    expect(test.changes).toHaveLength(changes);
    expect(test.sounds.stopped).toBe(1);
    expect(test.session.answer(rightAnswer(test))).toBe('ignored');
  });
});
