/**
 * Seznam her v pořadí, v jakém je menu ukáže (#67). Leží vedle vstupu
 * stránky, protože importuje hry a sdílená část hry importovat nesmí.
 * Z každé hry se hned načte jen malý `meta.ts`, celá hra (`index.ts`)
 * se stáhne až po ťuknutí na její dlaždici.
 */

import { BUS_META } from './games/bus/meta';
import { COLORING_META } from './games/coloring/meta';
import { COMPARE_META } from './games/compare/meta';
import { COUNTING_META } from './games/counting/meta';
import { CROSSWORD_META } from './games/crossword/meta';
import { HEDGEHOG_META } from './games/hedgehog/meta';
import { LETTERS_META } from './games/letters/meta';
import { gameEntry } from './shared/logic/gameRegistry';
import type { GameEntry, GameMeta } from './shared/logic/gameRegistry';

/** Údaje všech her pro menu, ve stejném pořadí jako `GAMES`. */
export const GAME_METAS: readonly GameMeta[] = [
  COUNTING_META,
  COLORING_META,
  COMPARE_META,
  BUS_META,
  HEDGEHOG_META,
  LETTERS_META,
  CROSSWORD_META,
];

export const GAMES: readonly GameEntry[] = [
  gameEntry(COUNTING_META, () => import('./games/counting')),
  gameEntry(COLORING_META, () => import('./games/coloring')),
  gameEntry(COMPARE_META, () => import('./games/compare')),
  gameEntry(BUS_META, () => import('./games/bus')),
  gameEntry(HEDGEHOG_META, () => import('./games/hedgehog')),
  gameEntry(LETTERS_META, () => import('./games/letters')),
  gameEntry(CROSSWORD_META, () => import('./games/crossword')),
];
