/**
 * Tóny Písmenek (#214): radostné cinknutí za správné písmeno (zároveň
 * s hvězdičkou) a slavnostní melodie po 10 hvězdičkách. Žádný chybový tón
 * (AC4: chyba nikdy netrestá, špatné písmeno jen pojmenuje hlas). Čistý
 * TypeScript bez Web Audio.
 */

import type { Tone } from '../../../shared/audio/tonePlayer';
import { MAP_SOUNDS } from '../../../shared/logic/mapSounds';
import type { MapSoundName } from '../../../shared/logic/mapSounds';

/** Tóny hry a zvuky mapy postupu (krok, cíl, #217). */
export type LettersSoundName = 'correct' | 'celebration' | MapSoundName;

const CORRECT_TONES: readonly Tone[] = [
  { frequencyHz: 659.25, startSeconds: 0, durationSeconds: 0.1, volume: 0.3 },
  { frequencyHz: 880, startSeconds: 0.09, durationSeconds: 0.12, volume: 0.3 },
  { frequencyHz: 1046.5, startSeconds: 0.19, durationSeconds: 0.22, volume: 0.3 },
];

const CELEBRATION_TONES: readonly Tone[] = [
  { frequencyHz: 523.25, startSeconds: 0, durationSeconds: 0.15, volume: 0.35 },
  { frequencyHz: 659.25, startSeconds: 0.15, durationSeconds: 0.15, volume: 0.35 },
  { frequencyHz: 783.99, startSeconds: 0.3, durationSeconds: 0.15, volume: 0.35 },
  { frequencyHz: 1046.5, startSeconds: 0.45, durationSeconds: 0.3, volume: 0.35 },
  { frequencyHz: 783.99, startSeconds: 0.8, durationSeconds: 0.15, volume: 0.35 },
  { frequencyHz: 1046.5, startSeconds: 0.95, durationSeconds: 0.15, volume: 0.35 },
  { frequencyHz: 1318.51, startSeconds: 1.1, durationSeconds: 0.25, volume: 0.35 },
  { frequencyHz: 1046.5, startSeconds: 1.4, durationSeconds: 0.6, volume: 0.35 },
];

export const LETTERS_SOUNDS: Readonly<Record<LettersSoundName, readonly Tone[]>> = {
  correct: CORRECT_TONES,
  celebration: CELEBRATION_TONES,
  ...MAP_SOUNDS,
};
