/**
 * Jediný vstup hry Písmenka (#214): menu stahuje z Písmenek jen tento
 * soubor, a to až po ťuknutí na dlaždici. `scenes` spustí
 * `src/shared/ui/gameRunner.ts`.
 */

import { LETTERS_GAME_AREA_FIT } from './logic/lettersLayout';
import { LettersScene } from './scenes/LettersScene';

/** Scény hry; první se spustí. */
export const scenes = [LettersScene];

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const gameAreaFit = LETTERS_GAME_AREA_FIT;
