/**
 * Časy kola v Autobusu (#202 AC2, AC3, #205, #209, #210): autobus přijede
 * a zastaví, otevřou se dveře, cestující jeden po druhém vystoupí a odejdou
 * (první z nich ukáže nad dveřmi „−N“ za celou zastávku), čekající jeden po
 * druhém nastoupí (první ukáže „+N“), dveře se zavřou a teprve pak ožije
 * číselník. Každý cestující, který projde dveřmi, zahraje svůj tón. Po
 * správné odpovědi autobus odjede doprava a přijede na další zastávku.
 * Sezení podle těchto časů ví, kdy zahrát tón, ukázat číslo a kdy pustit
 * číselník, a scéna podle nich animuje; obě strany tak zůstanou v souladu.
 *
 * Od #210 je všechno asi 1,4× pomalejší než v #205 (dvojnásobek z #209 byl
 * moc pomalý), aby dítě stihlo sledovat každého cestujícího: mezi dvěma
 * lidmi ve dveřích je vidět pauza, a přesto zastávka s 5 + 5 lidmi od
 * příjezdu po odjezd trvá asi 14 s (nejvýš 15 s).
 * Čistý TypeScript.
 */

import type { BusStop } from './busStops';

/** Jak dlouho autobus přijíždí zleva na zastávku. */
export const ARRIVE_MS = 2240;
/** Jak dlouho se otevírají (a zavírají) dveře. */
export const DOOR_MS = 560;
/**
 * Po kolika ms vyrazí další cestující (vystupující i nastupující). Je to
 * déle, než trvá poskočení v okně, takže mezi dvěma vystupujícími je chvíle,
 * kdy se nic neděje, a každého jde sledovat.
 */
export const PASSENGER_STAGGER_MS = 630;
/**
 * Jak dlouho trvá jedno vystoupení: cestující v okně poskočí
 * (`GET_OFF_HOP_MS`), objeví se ve dveřích a chvíli postojí na chodníku
 * (`GET_OFF_PAUSE_MS`) a pak odejde doprava. Dítě tak vidí, kdo vystoupil.
 */
export const GET_OFF_WALK_MS = 1820;
export const GET_OFF_HOP_MS = 420;
export const GET_OFF_PAUSE_MS = 420;
/** Jak dlouho jde nastupující od zastávky ke dveřím a do autobusu. */
export const GET_ON_WALK_MS = 1400;
/** Jak dlouho cestující mizí z okna nebo ze dveří a objevuje se v okně. */
export const SEAT_FADE_MS = 250;
/**
 * Za jak dlouho od vyražení dojde nastupující ke dveřím: zbytek chůze
 * zabere zmizení ve dveřích a objevení v okně.
 */
export const GET_ON_REACH_DOOR_MS = GET_ON_WALK_MS - SEAT_FADE_MS;
/** Pauza mezi vystupováním a nastupováním, aby šly obě části rozlišit. */
export const BETWEEN_GROUPS_MS = 350;
/** Jak dlouho autobus odjíždí doprava. */
export const DEPART_MS = 1820;
/** Po správné odpovědi chvíli zůstane nový počet lidí nad autobusem, hvězdička doletí. */
export const SOLVED_PAUSE_MS = 1200;

/** Kdy co začne, v ms od začátku zastávky (příjezdu autobusu). */
export interface StopTimeline {
  /** Autobus stojí na zastávce a dveře se začnou otevírat. */
  readonly doorOpensMs: number;
  /** Kdy vyrazí každý vystupující, podle pořadí. */
  readonly getOffMs: readonly number[];
  /** Kdy vyrazí každý nastupující ze zastávky, podle pořadí. */
  readonly getOnMs: readonly number[];
  /** Kdy vystupující projde dveřmi (tón; u prvního naskočí „−N“), podle pořadí. */
  readonly leftMs: readonly number[];
  /** Kdy nastupující projde dveřmi (tón; u prvního naskočí „+N“), podle pořadí. */
  readonly boardedMs: readonly number[];
  /** Dveře se začnou zavírat. */
  readonly doorClosesMs: number;
  /** Dveře jsou zavřené a číselník ožije; čísla nad dveřmi zůstávají. */
  readonly keypadMs: number;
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
  const leftMs = getOffMs.map((start) => start + GET_OFF_HOP_MS);
  const boardedMs = getOnMs.map((start) => start + GET_ON_REACH_DOOR_MS);
  return {
    doorOpensMs,
    getOffMs,
    getOnMs,
    leftMs,
    boardedMs,
    doorClosesMs,
    keypadMs: doorClosesMs + DOOR_MS,
  };
}
