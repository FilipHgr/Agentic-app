import { describe, expect, it } from 'vitest';

import { BUS_META, BUS_OVERVIEW } from '../../../src/games/bus/meta';
import { overviewKeyOf } from '../../../src/games/bus/logic/busSession';
import { BIG_BUS_SEATS, BUS_SEATS, allStops } from '../../../src/games/bus/logic/busStops';
import {
  formatOverviewProblem,
  isProblemOf,
  twoStepsKey,
} from '../../../src/shared/logic/overviewProblems';
import { readGameOverview } from '../../../src/shared/storage/activityStorage';
import type { GameOverview } from '../../../src/shared/storage/activityStorage';
import {
  MemoryStorage,
  openBus,
  rightAnswer,
  solveStop,
  waitForKeypad,
  wrongAnswer,
} from './busFakes';
import type { TestBus } from './busFakes';

/**
 * Testy k #202 AC5 a #205 AC6: Autobus zapisuje do přehledu pro rodiče
 * (#192) jako ostatní hry matematiky: vyřešené zastávky, kolik z nich napoprvé, chyby
 * u příkladů („5 − 2“, „3 + 2“, „5 − 2 + 1“) a ukázanou nápovědu. Co rodič
 * uvidí, čte menu z úložiště hry přes sdílenou logiku s popisem z `meta.ts`.
 * Dítě příklad nevidí (#205), záznamy pro rodiče se tím nemění.
 */

/** Neděle 29. 11. 2026 v poledne podle kalendáře zařízení. */
const SUNDAY = new Date(2026, 10, 29, 12, 0, 0);

interface OverviewBus extends TestBus {
  shown(): GameOverview;
}

function play(storage: MemoryStorage, seed?: number): OverviewBus {
  const test = openBus({ storage, seed, today: () => SUNDAY });
  return { ...test, shown: () => readGameOverview(storage, BUS_OVERVIEW, SUNDAY) };
}

function today(test: OverviewBus): { solved: number; firstTry: number } {
  const day = test.shown().week.days.at(-1);
  return { solved: day?.solved ?? -1, firstTry: day?.firstTry ?? -1 };
}

describe('#202 AC5: přehled pro rodiče', () => {
  it('Autobus má v menu přehled pro rodiče s příklady do 20 (podle nastavení) a nápovědou', () => {
    expect(BUS_META.overview).toBe(BUS_OVERVIEW);
    expect(BUS_OVERVIEW).toMatchObject({ maxNumber: BIG_BUS_SEATS, hints: true });
  });

  it('po dvou zastávkách napoprvé ukáže přehled u dneška 2 a z toho 2 napoprvé', () => {
    const test = play(new MemoryStorage());
    solveStop(test);
    solveStop(test);
    expect(today(test)).toEqual({ solved: 2, firstTry: 2 });
  });

  it('zastávka vyřešená po chybách se přičte, ale ne mezi napoprvé, a chyby se zapíšou k příkladu', () => {
    const test = play(new MemoryStorage());
    waitForKeypad(test);
    const stop = test.session.stop();
    test.session.answer(wrongAnswer(test));
    test.session.answer(wrongAnswer(test));
    test.session.answer(rightAnswer(test));
    expect(today(test)).toEqual({ solved: 1, firstTry: 0 });
    expect(test.shown().mistakes.frequent).toEqual([{ problem: overviewKeyOf(stop), mistakes: 2 }]);
  });

  it('ukázaná nápověda po 2. chybě se počítá jako nápověda', () => {
    const test = play(new MemoryStorage());
    waitForKeypad(test);
    test.session.answer(wrongAnswer(test));
    expect(test.shown().mistakes.hintsUsed).toBe(0);
    test.session.answer(wrongAnswer(test));
    expect(test.shown().mistakes.hintsUsed).toBe(1);
  });

  it('každý příklad, který Autobus může dát do 10 i do 20, se v přehledu smí objevit a rodič ho vidí jako zastávku (#206 AC5)', () => {
    const cases = [BUS_SEATS, BIG_BUS_SEATS].flatMap((seats) =>
      Array.from({ length: seats + 1 }, (_, before) => allStops(before, seats)).flat(),
    );
    for (const stop of cases) {
      const key = overviewKeyOf(stop);
      expect(isProblemOf(key, BUS_OVERVIEW), key).toBe(true);
      const shown = formatOverviewProblem(key);
      const expected = [String(stop.before)];
      if (stop.off > 0) {
        expected.push('−', String(stop.off));
      }
      if (stop.on > 0) {
        expected.push('+', String(stop.on));
      }
      expect(shown, key).toBe(expected.join(' '));
    }
  });

  it('příklad mimo rozsah autobusu (mezistav pod 0 nebo víc než 20) je v záznamu poškozený', () => {
    expect(isProblemOf(twoStepsKey(3, 5, 1), BUS_OVERVIEW)).toBe(false);
    expect(isProblemOf(twoStepsKey(18, 1, 5), BUS_OVERVIEW)).toBe(false);
    expect(isProblemOf(twoStepsKey(14, 2, 5), BUS_OVERVIEW)).toBe(true);
    expect(isProblemOf(twoStepsKey(5, 2, 1), BUS_OVERVIEW)).toBe(true);
    expect(formatOverviewProblem(twoStepsKey(5, 2, 1))).toBe('5 − 2 + 1');
  });
});
