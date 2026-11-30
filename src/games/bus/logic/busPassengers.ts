/**
 * Kdo sedí v kterém okně autobusu v Autobusu (#202): autobus má 5 oken po
 * 2 místech (10 míst), patrový autobus do 20 (#206) dvakrát tolik.
 * Cestující jsou vždy vidět (rozhodnutí vlastníka), proto se tu drží, kdo kde sedí, kdo na zastávce vystoupí a na které
 * volné místo si sedne, kdo nastoupí. Hra počítá jen počty (`busStops.ts`);
 * tady jde jen o to, aby obrázek odpovídal příkladu. Čistý TypeScript.
 */

import { BUS_SEATS } from './busStops';
import type { BusStop } from './busStops';

/** Šest různých cestujících, děti i dospělí (#202 AC6). */
export const PASSENGER_KINDS = ['girl', 'boy', 'grandma', 'dad', 'mum', 'teen'] as const;

export type PassengerKind = (typeof PASSENGER_KINDS)[number];

/**
 * Kolik obměn má každý cestující: 0 je obrázek, jak je, další jsou
 * přebarvené. Na jedné zastávce může být až 25 lidí (do 20 přijede 20
 * a 5 nastoupí, #206), proto 6 cestujících × 5 obměn.
 */
export const PASSENGER_VARIANTS = 5;

/** Jeden cestující: kdo to je a v jaké obměně (přebarvení). */
export interface Passenger {
  readonly kind: PassengerKind;
  readonly variant: number;
}

/** Místa v autobuse zleva doprava; `null` je volné místo. */
export type Seats = readonly (Passenger | null)[];

/** Co se na zastávce stane s místy v autobuse. */
export interface StopPlan {
  /** Kdo sedí v autobuse, když přijede. */
  readonly arriving: Seats;
  /** Místa, ze kterých lidé vystoupí, v pořadí vystupování. */
  readonly gettingOff: readonly number[];
  /** Kdo čeká na zastávce a na které místo si po nastoupení sedne, v pořadí nastupování. */
  readonly gettingOn: readonly { readonly seat: number; readonly passenger: Passenger }[];
  /** Kdo sedí v autobuse, když odjíždí. */
  readonly leaving: Seats;
}

function randomIndex(length: number, random: () => number): number {
  return Math.min(length - 1, Math.floor(random() * length));
}

function isSamePassenger(first: Passenger, second: Passenger): boolean {
  return first.kind === second.kind && first.variant === second.variant;
}

/**
 * `count` cestujících, kteří se navzájem ani s `present` neopakují:
 * nejdřív šest různých lidí v původních barvách, pak jejich přebarvené
 * obměny. Dva stejní lidé na jedné zastávce by dítě mátli.
 */
export function pickPassengers(
  count: number,
  random: () => number,
  present: readonly (Passenger | null)[] = [],
): Passenger[] {
  const taken = present.filter((passenger): passenger is Passenger => passenger !== null);
  const deck: Passenger[] = [];
  for (let variant = 0; variant < PASSENGER_VARIANTS; variant += 1) {
    for (const kind of shuffled(PASSENGER_KINDS, random)) {
      const passenger = { kind, variant };
      if (!taken.some((other) => isSamePassenger(other, passenger))) {
        deck.push(passenger);
      }
    }
  }
  return deck.slice(0, count);
}

/** Obsazená místa zleva doprava. */
export function takenSeats(seats: Seats): number[] {
  return seats.flatMap((kind, seat) => (kind === null ? [] : [seat]));
}

/** Kolik lidí sedí v autobuse. */
export function passengerCount(seats: Seats): number {
  return takenSeats(seats).length;
}

/** Náhodně zamíchané pořadí (Fisher–Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = randomIndex(index + 1, random);
    const here = result[index] as T;
    result[index] = result[other] as T;
    result[other] = here;
  }
  return result;
}

/** Autobus s `seatCount` místy a `count` náhodnými cestujícími na náhodných místech. */
export function randomSeats(
  count: number,
  random: () => number,
  seatCount: number = BUS_SEATS,
): Seats {
  const chosen = new Set(
    shuffled(
      Array.from({ length: seatCount }, (_, seat) => seat),
      random,
    ).slice(0, count),
  );
  const passengers = pickPassengers(count, random);
  let next = 0;
  return Array.from({ length: seatCount }, (_, seat) => {
    if (!chosen.has(seat)) {
      return null;
    }
    next += 1;
    return passengers[next - 1] ?? null;
  });
}

/**
 * Plán zastávky v autobuse s `seatCount` místy: kdo vystoupí (náhodní
 * cestující) a kam si sednou nastupující (náhodná volná místa). Když
 * počet v autobuse nesedí se zastávkou (první zastávka) nebo má autobus
 * jiný počet míst (změna rozsahu, #206), přijede s novými cestujícími.
 */
export function planStop(
  seats: Seats,
  stop: BusStop,
  random: () => number,
  seatCount: number = seats.length,
): StopPlan {
  const keepsSeats = seats.length === seatCount && passengerCount(seats) === stop.before;
  const arriving = keepsSeats ? seats : randomSeats(stop.before, random, seatCount);
  const gettingOff = shuffled(takenSeats(arriving), random).slice(0, stop.off);
  const afterOff = arriving.map((kind, seat) => (gettingOff.includes(seat) ? null : kind));
  const freeSeats = afterOff.flatMap((kind, seat) => (kind === null ? [seat] : []));
  // Nastupující se neopakují s nikým, kdo na této zastávce přijel (ani s vystupujícími).
  const boarding = pickPassengers(stop.on, random, arriving);
  const gettingOn = shuffled(freeSeats, random)
    .slice(0, stop.on)
    .flatMap((seat, index) => {
      const passenger = boarding[index];
      return passenger === undefined ? [] : [{ seat, passenger }];
    });
  const leaving = afterOff.map(
    (sitting, seat) => gettingOn.find((boarder) => boarder.seat === seat)?.passenger ?? sitting,
  );
  return { arriving, gettingOff, gettingOn, leaving };
}
