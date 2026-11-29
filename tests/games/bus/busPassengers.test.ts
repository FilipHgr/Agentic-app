import { describe, expect, it } from 'vitest';

import {
  PASSENGER_KINDS,
  PASSENGER_VARIANTS,
  passengerCount,
  pickPassengers,
  planStop,
  takenSeats,
} from '../../../src/games/bus/logic/busPassengers';
import type { Seats } from '../../../src/games/bus/logic/busPassengers';
import { BUS_SEATS, allStops, passengersAfter } from '../../../src/games/bus/logic/busStops';
import { STAGE_SEATS } from '../../../src/games/bus/logic/busStage';
import { seededRandom } from './busFakes';

/**
 * Testy k #202 AC2 a AC6: cestující jsou vždy vidět (rozhodnutí
 * vlastníka). Kolik lidí sedí v oknech, odpovídá zastávce před vystupováním
 * i po ní, vystupuje jen ten, kdo sedí, a nastupující si sedne na volné
 * místo. Cestujících je šest různých (děti i dospělí).
 */

function emptySeats(): Seats {
  return Array.from({ length: BUS_SEATS }, () => null);
}

describe('#202 AC2: v oknech je vidět přesně tolik lidí, kolik jich jede', () => {
  it('autobus má v oknech 10 míst, pět oken po dvou', () => {
    expect(STAGE_SEATS).toBe(BUS_SEATS);
  });

  it('pro každou zastávku: přijede N lidí, k vystoupí ze sedadel, m si sedne na volná místa a odjede jich tolik, kolik je odpověď', () => {
    const random = seededRandom(3);
    for (let before = 0; before <= BUS_SEATS; before += 1) {
      for (const stop of allStops(before)) {
        const plan = planStop(emptySeats(), stop, random);
        const label = `${stop.before} − ${stop.off} + ${stop.on}`;
        expect(passengerCount(plan.arriving), label).toBe(stop.before);
        expect(plan.gettingOff, label).toHaveLength(stop.off);
        expect(plan.gettingOn, label).toHaveLength(stop.on);
        for (const seat of plan.gettingOff) {
          expect(plan.arriving[seat], label).not.toBeNull();
        }
        const stayed = takenSeats(plan.arriving).filter((seat) => !plan.gettingOff.includes(seat));
        for (const passenger of plan.gettingOn) {
          expect(stayed, label).not.toContain(passenger.seat);
        }
        expect(passengerCount(plan.leaving), label).toBe(passengersAfter(stop));
      }
    }
  });

  it('na další zastávku přijedou titíž cestující na stejných místech', () => {
    const random = seededRandom(9);
    const first = planStop(emptySeats(), { before: 4, off: 1, on: 2 }, random);
    const second = planStop(first.leaving, { before: 5, off: 2, on: 0 }, random);
    expect(second.arriving).toEqual(first.leaving);
  });
});

describe('#202 AC6: aspoň 6 různých cestujících, děti i dospělí', () => {
  it('cestující jsou holčička, kluk, babička, táta, máma a teenager', () => {
    expect([...PASSENGER_KINDS].sort()).toEqual(
      ['boy', 'dad', 'girl', 'grandma', 'mum', 'teen'].sort(),
    );
  });

  it('prvních šest lidí jsou různí lidé v původních barvách, teprve pak přebarvené obměny', () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const passengers = pickPassengers(
        PASSENGER_VARIANTS * PASSENGER_KINDS.length,
        seededRandom(seed),
      );
      const first = passengers.slice(0, PASSENGER_KINDS.length);
      expect(new Set(first.map((passenger) => passenger.kind)).size).toBe(PASSENGER_KINDS.length);
      expect(first.every((passenger) => passenger.variant === 0)).toBe(true);
      expect(passengers[PASSENGER_KINDS.length]?.variant).toBe(1);
    }
  });

  it('na jedné zastávce nejsou nikdy dva stejní lidé, ani mezi přijíždějícími a nastupujícími', () => {
    const random = seededRandom(5);
    for (let before = 0; before <= BUS_SEATS; before += 1) {
      for (const stop of allStops(before)) {
        const plan = planStop(emptySeats(), stop, random);
        const everyone = [
          ...plan.arriving.filter((passenger) => passenger !== null),
          ...plan.gettingOn.map((boarder) => boarder.passenger),
        ].map((passenger) => `${passenger?.kind}/${passenger?.variant}`);
        expect(new Set(everyone).size, `${stop.before} − ${stop.off} + ${stop.on}`).toBe(
          everyone.length,
        );
      }
    }
  });
});
