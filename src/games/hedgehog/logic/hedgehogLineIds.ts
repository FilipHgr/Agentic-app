/**
 * Věty ježka (#213): přání 1 až 5 jablek, čísla 1 až 5 při počítání,
 * a poděkování při papání. Jen seznam id,
 * aby ho mohly použít texty hry i logika bez vzájemného importu.
 */

export const HEDGEHOG_LINE_IDS = [
  'wish-1',
  'wish-2',
  'wish-3',
  'wish-4',
  'wish-5',
  'number-1',
  'number-2',
  'number-3',
  'number-4',
  'number-5',
  'thanks',
] as const;

export type HedgehogLineId = (typeof HEDGEHOG_LINE_IDS)[number];
