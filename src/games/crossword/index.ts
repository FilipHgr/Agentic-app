/**
 * Jediný vstup hry Křížovka (#220): menu stahuje z Křížovky jen tento
 * soubor, a to až po ťuknutí na dlaždici. `scenes` spustí
 * `src/shared/ui/gameRunner.ts`.
 */

import { CROSSWORD_GAME_AREA_FIT } from './logic/crosswordLayout';
import { CrosswordScene } from './scenes/CrosswordScene';

/** Scény hry; první se spustí. */
export const scenes = [CrosswordScene];

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const gameAreaFit = CROSSWORD_GAME_AREA_FIT;
