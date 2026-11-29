/**
 * Časy kola v Autobusu (#202 AC2, AC3): autobus přijede a zastaví, otevřou
 * se dveře, cestující jeden po druhém vystoupí a odejdou, čekající jeden po
 * druhém nastoupí, dveře se zavřou a teprve pak se ukáže příklad
 * s číselníkem. Po správné odpovědi autobus odjede doprava a přijede na
 * další zastávku. Sezení podle těchto časů ví, kdy ukázat příklad, a scéna
 * podle nich animuje; obě strany tak zůstanou v souladu. Čistý TypeScript.
 */

import type { BusStop } from './busStops';

/** Jak dlouho autobus přijíždí zleva na zastávku. */
export const ARRIVE_MS = 1600;
/** Jak dlouho se otevírají (a zavírají) dveře. */
export const DOOR_MS = 400;
/** Po kolika ms vyrazí další cestující (vystupující i nastupující). */
export const PASSENGER_STAGGER_MS = 450;
/**
 * Jak dlouho trvá jedno vystoupení: cestující v okně poskočí
 * (`GET_OFF_HOP_MS`), objeví se ve dveřích a chvíli postojí na chodníku
 * (`GET_OFF_PAUSE_MS`) a pak odejde doprava. Dítě tak vidí, kdo vystoupil.
 */
export const GET_OFF_WALK_MS = 1300;
export const GET_OFF_HOP_MS = 300;
export const GET_OFF_PAUSE_MS = 300;
/** Jak dlouho jde nastupující od zastávky ke dveřím a do autobusu. */
export const GET_ON_WALK_MS = 1000;
/** Pauza mezi vystupováním a nastupováním, aby šly obě části rozlišit. */
export const BETWEEN_GROUPS_MS = 250;
/** Jak dlouho autobus odjíždí doprava. */
export const DEPART_MS = 1300;
/** Po správné odpovědi chvíli zůstane vyřešený příklad, hvězdička doletí. */
export const SOLVED_PAUSE_MS = 1200;

/** Kdy co začne, v ms od začátku zastávky (příjezdu autobusu). */
export interface StopTimeline {
  /** Autobus stojí na zastávce a dveře se začnou otevírat. */
  readonly doorOpensMs: number;
  /** Kdy vyrazí každý vystupující, podle pořadí. */
  readonly getOffMs: readonly number[];
  /** Kdy vyrazí každý nastupující ze zastávky, podle pořadí. */
  readonly getOnMs: readonly number[];
  /** Dveře se začnou zavírat. */
  readonly doorClosesMs: number;
  /** Dveře jsou zavřené a ukáže se příklad s číselníkem. */
  readonly problemMs: number;
}

function startsOf(count: number, firstMs: number): number[] {
  return Array.from({ length: count }, (_, index) => firstMs + index * PASSENGER_STAGGER_MS);
}

/** Konec skupiny, která vyrazí v časech `starts` a jde `walkMs`; bez lidí `fromMs`. */
function groupEnd(starts: readonly number[], walkMs: number, fromMs: number): number {
  const last = starts[starts.length - 1];
  return last === undefined ? fromMs : last + walkMs;
}

/** Časy jedné zastávky podle toho, kolik lidí vystoupí a nastoupí. */
export function stopTimeline(stop: BusStop): StopTimeline {
  const doorOpensMs = ARRIVE_MS;
  const doorOpenMs = doorOpensMs + DOOR_MS;
  const getOffMs = startsOf(stop.off, doorOpenMs);
  const offEnd = groupEnd(getOffMs, GET_OFF_WALK_MS, doorOpenMs);
  const onFrom = stop.off > 0 ? offEnd + BETWEEN_GROUPS_MS : doorOpenMs;
  const getOnMs = startsOf(stop.on, onFrom);
  const onEnd = groupEnd(getOnMs, GET_ON_WALK_MS, onFrom);
  const doorClosesMs = Math.max(offEnd, onEnd);
  return {
    doorOpensMs,
    getOffMs,
    getOnMs,
    doorClosesMs,
    problemMs: doorClosesMs + DOOR_MS,
  };
}
