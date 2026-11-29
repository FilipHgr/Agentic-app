/**
 * Zastávky hry Autobus (#202): autobus přijede s cestujícími, na zastávce
 * někdo vystoupí, nastoupí, nebo obojí, a dítě řekne, kolik lidí jede dál.
 * Rozsah je do 10 (autobus má 10 míst): počet v autobuse ani mezistav po
 * vystoupení nikdy neklesne pod 0 ani nepřeleze 10 (#202 AC4). Na jedné
 * zastávce vystoupí i nastoupí nejvýš 5 lidí, aby se čekající vešli
 * na zastávku a animace netrvala dlouho. Stejný příklad dvakrát po sobě
 * nepřijde. Čistý TypeScript bez Phaseru.
 */

/** Kolik míst má autobus a kam až sahá rozsah příkladů (#202 AC4). */
export const BUS_SEATS = 10;

/** Nejvýš tolik lidí na jedné zastávce vystoupí a nejvýš tolik nastoupí. */
export const MAX_CHANGE = 5;

/** S kolika cestujícími přijede autobus na první zastávku (nejméně, nejvíc). */
export const FIRST_PASSENGERS_MIN = 2;
export const FIRST_PASSENGERS_MAX = 6;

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
 * Smí taková zastávka ve hře přijít? Někdo vystoupí nebo nastoupí, nikdo
 * víc než 5, počet ani mezistav nikdy pod 0 ani nad 10.
 */
export function isValidStop(stop: BusStop): boolean {
  return (
    isWhole(stop.before, 0, BUS_SEATS) &&
    isWhole(stop.off, 0, MAX_CHANGE) &&
    isWhole(stop.on, 0, MAX_CHANGE) &&
    stop.off + stop.on > 0 &&
    afterGettingOff(stop) >= 0 &&
    passengersAfter(stop) <= BUS_SEATS
  );
}

/** Všechny zastávky, které můžou přijít, když v autobuse přijede `before` lidí. */
export function allStops(before: number): BusStop[] {
  const stops: BusStop[] = [];
  for (let off = 0; off <= MAX_CHANGE; off += 1) {
    for (let on = 0; on <= MAX_CHANGE; on += 1) {
      const stop = { before, off, on };
      if (isValidStop(stop)) {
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
 * Další zastávka, když v autobuse jede `before` lidí. Nejdřív se náhodně
 * vybere druh (jen vystupují, jen nastupují, obojí) z těch, které jdou,
 * a pak čísla, aby se druhy střídaly rovnoměrně. Stejný příklad jako
 * `previous` nepřijde.
 */
export function nextStop(before: number, previous: BusStop | null, random: () => number): BusStop {
  const possible = allStops(before).filter(
    (stop) => previous === null || !isSameStop(stop, previous),
  );
  const kinds = STOP_KINDS.filter((kind) => possible.some((stop) => stopKind(stop) === kind));
  const kind = pick(kinds, random);
  return pick(
    possible.filter((stop) => stopKind(stop) === kind),
    random,
  );
}

/** S kolika lidmi přijede autobus na první zastávku po otevření hry. */
export function firstPassengers(random: () => number): number {
  const choices = FIRST_PASSENGERS_MAX - FIRST_PASSENGERS_MIN + 1;
  return FIRST_PASSENGERS_MIN + Math.min(choices - 1, Math.floor(random() * choices));
}

/**
 * Příklad podle toho, co se na zastávce stalo: „5 − 2 = ?“, „3 + 2 = ?“,
 * při obojím „5 − 2 + 1 = ?“ (#202 AC2). Znaménka, „=“ a „?“ jsou
 * symboly, ne texty jazyka.
 */
export function problemText(stop: BusStop): string {
  const parts = [String(stop.before)];
  if (stop.off > 0) {
    parts.push('−', String(stop.off));
  }
  if (stop.on > 0) {
    parts.push('+', String(stop.on));
  }
  parts.push('=', '?');
  return parts.join(' ');
}

/** Příklad s doplněnou odpovědí („5 − 2 = 3“) po správné odpovědi. */
export function solvedText(stop: BusStop): string {
  return problemText(stop).replace('?', String(passengersAfter(stop)));
}

/** Nejdelší příklad, podle kterého se počítá písmo: „10 − 5 + 5 = ?“. */
export const WIDEST_STOP: BusStop = { before: 10, off: 5, on: 5 };
