import { describe, expect, it } from 'vitest';

import {
  BUS_SEATS,
  MAX_CHANGE,
  allStops,
  afterGettingOff,
  firstPassengers,
  isSameStop,
  nextStop,
  passengersAfter,
  stopKind,
} from '../../../src/games/bus/logic/busStops';
import type { BusStop } from '../../../src/games/bus/logic/busStops';
import { labelOf, seededRandom } from './busFakes';

/**
 * Testy k #202 AC2 a AC4: kolik lidí jede dál podle toho, co se na
 * zastávce stalo, rozsah do 10 (autobus s 10 místy), výsledek ani mezistav nikdy pod 0
 * ani nad 10 a stejná zastávka dvakrát po sobě ne. Pravidla jdou v cyklu
 * přes všechny počty v autobuse a dlouhou jízdu se seedem.
 */

/** Dlouhá jízda: zastávky za sebou od první, jak je hra dává. */
function ride(seed: number, stops = 400): BusStop[] {
  const random = seededRandom(seed);
  const result: BusStop[] = [];
  let stop = nextStop(firstPassengers(random), null, random);
  for (let index = 0; index < stops; index += 1) {
    result.push(stop);
    stop = nextStop(passengersAfter(stop), stop, random);
  }
  return result;
}

const RIDES = [1, 2, 3, 20261129].flatMap((seed) => ride(seed));

describe('#202 AC4: počet v autobuse je vždy 0 až 10', () => {
  it('autobus má 10 míst a rozsah příkladů je do 10', () => {
    expect(BUS_SEATS).toBe(10);
  });

  it('výsledek ani mezistav po vystoupení nikdy neklesne pod 0 ani nepřeleze 10', () => {
    for (let before = 0; before <= BUS_SEATS; before += 1) {
      for (const stop of allStops(before)) {
        const label = labelOf(stop);
        expect(afterGettingOff(stop), label).toBeGreaterThanOrEqual(0);
        expect(afterGettingOff(stop), label).toBeLessThanOrEqual(BUS_SEATS);
        expect(passengersAfter(stop), label).toBeGreaterThanOrEqual(0);
        expect(passengersAfter(stop), label).toBeLessThanOrEqual(BUS_SEATS);
      }
    }
  });

  it('na každé zastávce někdo vystoupí nebo nastoupí, nikdy víc než 5 najednou', () => {
    for (const stop of RIDES) {
      expect(stop.off + stop.on, labelOf(stop)).toBeGreaterThan(0);
      expect(stop.off, labelOf(stop)).toBeLessThanOrEqual(MAX_CHANGE);
      expect(stop.on, labelOf(stop)).toBeLessThanOrEqual(MAX_CHANGE);
    }
  });

  it('při dlouhé jízdě autobus přijede vždy s tolika lidmi, kolik jich jelo dál', () => {
    for (let index = 1; index < RIDES.length / 4; index += 1) {
      const previous = RIDES[index - 1] as BusStop;
      expect(RIDES[index]?.before).toBe(passengersAfter(previous));
    }
  });

  it('prázdný autobus jen nabírá a plný autobus nikoho nenabere, dokud nikdo nevystoupí', () => {
    expect(allStops(0).every((stop) => stopKind(stop) === 'on')).toBe(true);
    expect(allStops(BUS_SEATS).every((stop) => stop.off >= stop.on && stop.off > 0)).toBe(true);
  });

  it('první zastávka začíná s 2 až 6 cestujícími', () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const count = firstPassengers(seededRandom(seed));
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(6);
    }
  });
});

describe('#202 AC4: autobus má vždy kam jet dál', () => {
  it('pro každý počet 0 až 10 je na výběr víc zastávek, takže další zastávka přijde vždy', () => {
    for (let before = 0; before <= BUS_SEATS; before += 1) {
      const stops = allStops(before);
      expect(stops.length, `${before} v autobuse`).toBeGreaterThan(1);
      for (const previous of stops) {
        for (let seed = 0; seed < 5; seed += 1) {
          const next = nextStop(before, previous, seededRandom(seed));
          expect(isSameStop(next, previous), `${before} v autobuse`).toBe(false);
        }
      }
    }
  });
});

describe('#202 AC4: stejný příklad dvakrát po sobě nepřijde', () => {
  it('při dlouhé jízdě nejsou dvě stejné zastávky za sebou', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const stops = ride(seed);
      for (let index = 1; index < stops.length; index += 1) {
        expect(isSameStop(stops[index - 1] as BusStop, stops[index] as BusStop)).toBe(false);
      }
    }
  });

  it('ani když se počet nezmění („5 − 2 + 2“), nepřijde hned tentýž příklad', () => {
    const previous = { before: 5, off: 2, on: 2 };
    for (let seed = 0; seed < 200; seed += 1) {
      expect(isSameStop(nextStop(5, previous, seededRandom(seed)), previous)).toBe(false);
    }
  });
});

describe('#202 AC2: kolik lidí jede dál, odpovídá tomu, co se na zastávce stalo', () => {
  it('jen vystupují: 5 přijelo, 2 vystoupili, dál jedou 3', () => {
    expect(passengersAfter({ before: 5, off: 2, on: 0 })).toBe(3);
  });

  it('jen nastupují: 3 přijeli, 2 nastoupili, dál jede 5', () => {
    expect(passengersAfter({ before: 3, off: 0, on: 2 })).toBe(5);
  });

  it('obojí: 5 přijelo, 2 vystoupili, 1 nastoupil, dál jedou 4', () => {
    expect(passengersAfter({ before: 5, off: 2, on: 1 })).toBe(4);
  });

  it('při jízdě přijdou všechny tři druhy zastávek', () => {
    const kinds = new Set(RIDES.map(stopKind));
    expect([...kinds].sort()).toEqual(['both', 'off', 'on']);
  });
});
