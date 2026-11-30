/**
 * Zastávky hry Autobus (#202): autobus přijede s cestujícími, na zastávce
 * někdo vystoupí, nastoupí, nebo obojí, a dítě řekne, kolik lidí jede dál.
 * Rozsah je do 10, nebo podle nastavení do 20 (#206): autobus má tolik
 * míst, počet v autobuse ani mezistav po vystoupení nikdy neklesne pod 0
 * ani nepřeleze počet míst (#202 AC4, #206 AC3). Na jedné
 * zastávce vystoupí i nastoupí nejvýš 5 lidí, aby se čekající vešli
 * na zastávku a animace netrvala dlouho. Stejný příklad dvakrát po sobě
 * nepřijde. Čistý TypeScript bez Phaseru.
 */

/** Kolik míst má malý autobus a kam až sahá výchozí rozsah příkladů (#202 AC4). */
export const BUS_SEATS = 10;

/** Kolik míst má velký (patrový) autobus při rozsahu do 20 (#206 AC3). */
export const BIG_BUS_SEATS = 20;

/** Nejvýš tolik lidí na jedné zastávce vystoupí a nejvýš tolik nastoupí. */
export const MAX_CHANGE = 5;

/** S kolika cestujícími přijede malý autobus na první zastávku (nejméně, nejvíc). */
export const FIRST_PASSENGERS_MIN = 2;
export const FIRST_PASSENGERS_MAX = 6;

/**
 * S kolika cestujícími přijede velký autobus (do 20) na první zastávku:
 * kolem 10, aby příklady hned přecházely přes desítku.
 */
export const BIG_FIRST_PASSENGERS_MIN = 7;
export const BIG_FIRST_PASSENGERS_MAX = 14;

/** Co se na zastávce děje: jen vystupují, jen nastupují, nebo obojí. */
export type StopKind = 'off' | 'on' | 'both';

export const STOP_KINDS: readonly StopKind[] = ['off', 'on', 'both'];

/** Jedna zastávka: kolik lidí v autobuse přijelo, kolik vystoupí a kolik nastoupí. */
export interface BusStop {
  readonly before: number;
  readonly off: number;
  readonly on: number;
}

/** Druh zastávky podle toho, kdo vystupuje a nastupuje. */
export function stopKind(stop: BusStop): StopKind {
  if (stop.off > 0 && stop.on > 0) {
    return 'both';
  }
  return stop.off > 0 ? 'off' : 'on';
}

/** Kolik lidí je v autobuse po vystoupení (mezistav). */
export function afterGettingOff(stop: BusStop): number {
  return stop.before - stop.off;
}

/** Kolik lidí jede dál: správná odpověď. */
export function passengersAfter(stop: BusStop): number {
  return stop.before - stop.off + stop.on;
}

function isWhole(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Smí taková zastávka ve hře přijít do autobusu s `seats` místy? Někdo
 * vystoupí nebo nastoupí, nikdo víc než 5, počet ani mezistav nikdy pod 0
 * ani nad počet míst.
 */
export function isValidStop(stop: BusStop, seats: number = BUS_SEATS): boolean {
  return (
    isWhole(stop.before, 0, seats) &&
    isWhole(stop.off, 0, MAX_CHANGE) &&
    isWhole(stop.on, 0, MAX_CHANGE) &&
    stop.off + stop.on > 0 &&
    afterGettingOff(stop) >= 0 &&
    passengersAfter(stop) <= seats
  );
}

/**
 * Všechny zastávky, které můžou přijít, když v autobuse s `seats` místy
 * přijede `before` lidí.
 */
export function allStops(before: number, seats: number = BUS_SEATS): BusStop[] {
  const stops: BusStop[] = [];
  for (let off = 0; off <= MAX_CHANGE; off += 1) {
    for (let on = 0; on <= MAX_CHANGE; on += 1) {
      const stop = { before, off, on };
      if (isValidStop(stop, seats)) {
        stops.push(stop);
      }
    }
  }
  return stops;
}

/** Je to tentýž příklad (stejná čísla i znaménka)? */
export function isSameStop(first: BusStop, second: BusStop): boolean {
  return first.before === second.before && first.off === second.off && first.on === second.on;
}

function pick<T>(items: readonly T[], random: () => number): T {
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  const item = items[index];
  if (item === undefined) {
    throw new Error('není z čeho vybírat');
  }
  return item;
}

/**
 * Další zastávka, když v autobuse s `seats` místy jede `before` lidí.
 * Nejdřív se náhodně vybere druh (jen vystupují, jen nastupují, obojí)
 * z těch, které jdou, a pak čísla, aby se druhy střídaly rovnoměrně.
 * Stejný příklad jako `previous` nepřijde.
 */
export function nextStop(
  before: number,
  previous: BusStop | null,
  random: () => number,
  seats: number = BUS_SEATS,
): BusStop {
  const possible = allStops(before, seats).filter(
    (stop) => previous === null || !isSameStop(stop, previous),
  );
  const kinds = STOP_KINDS.filter((kind) => possible.some((stop) => stopKind(stop) === kind));
  const kind = pick(kinds, random);
  return pick(
    possible.filter((stop) => stopKind(stop) === kind),
    random,
  );
}

/**
 * S kolika lidmi přijede autobus s `seats` místy na první zastávku po
 * otevření hry nebo po změně rozsahu.
 */
export function firstPassengers(random: () => number, seats: number = BUS_SEATS): number {
  const big = seats > BUS_SEATS;
  const min = big ? BIG_FIRST_PASSENGERS_MIN : FIRST_PASSENGERS_MIN;
  const max = big ? BIG_FIRST_PASSENGERS_MAX : FIRST_PASSENGERS_MAX;
  const choices = max - min + 1;
  return min + Math.min(choices - 1, Math.floor(random() * choices));
}
