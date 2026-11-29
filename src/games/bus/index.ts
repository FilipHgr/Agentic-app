/**
 * Jediný vstup hry Autobus (#202): menu stahuje z Autobusu jen tento
 * soubor, a to až po ťuknutí na dlaždici. `scenes` spustí
 * `src/shared/ui/gameRunner.ts`.
 */

import { BUS_GAME_AREA_FIT } from './logic/busLayout';
import { BusScene } from './scenes/BusScene';

/** Scény hry; první se spustí. */
export const scenes = [BusScene];

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const gameAreaFit = BUS_GAME_AREA_FIT;
