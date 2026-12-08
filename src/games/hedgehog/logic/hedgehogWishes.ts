/**
 * Přání ježka (#213 AC1, AC4): chce 1 až 5 jablek, nikdy dvakrát po sobě
 * stejný počet, a v košíku jsou vždy o 2 jablka víc. Čistý TypeScript.
 */

import { MAX_WISH, MIN_WISH } from './hedgehogLines';

/** O kolik jablek víc je v košíku, než ježek chce. */
export const EXTRA_APPLES = 2;

/** Kolik jablek je v košíku na začátku kola s přáním `wish`. */
export function basketSize(wish: number): number {
  return wish + EXTRA_APPLES;
}

/** Největší košík (pro rozložení, které se mezi koly nemění). */
export const MAX_BASKET_SIZE = basketSize(MAX_WISH);

/**
 * Další přání: náhodně 1 až 5, jiné než `previous`. `random` vrací číslo
 * z [0, 1); i na krajích (0, těsně pod 1) zůstane výsledek v rozsahu.
 */
export function nextWish(previous: number | null, random: () => number): number {
  const choices: number[] = [];
  for (let count = MIN_WISH; count <= MAX_WISH; count += 1) {
    if (count !== previous) {
      choices.push(count);
    }
  }
  const index = Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)));
  return choices[index] ?? MIN_WISH;
}
