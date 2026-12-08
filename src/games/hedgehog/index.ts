/**
 * Jediný vstup hry Ježek (#213): menu stahuje z Ježka jen tento soubor,
 * a to až po ťuknutí na dlaždici. `scenes` spustí
 * `src/shared/ui/gameRunner.ts`.
 */

import { HEDGEHOG_GAME_AREA_FIT } from './logic/hedgehogLayout';
import { HedgehogScene } from './scenes/HedgehogScene';

/** Scény hry; první se spustí. */
export const scenes = [HedgehogScene];

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const gameAreaFit = HEDGEHOG_GAME_AREA_FIT;
