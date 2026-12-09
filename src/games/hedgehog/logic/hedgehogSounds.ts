/**
 * Tóny Ježka (#213): jemné cinknutí při zvednutí jablka, „žbluňk“ při
 * přijetí do misky, tiché kutálení při návratu do košíku, cinknutí za
 * hvězdičku a slavnostní melodie po 10 hvězdičkách. Žádný chybový tón
 * (AC3: chyba nikdy netrestá). Čistý TypeScript bez Web Audio.
 */

import type { Tone } from '../../../shared/audio/tonePlayer';
import { MAP_SOUNDS } from '../../../shared/logic/mapSounds';
import type { MapSoundName } from '../../../shared/logic/mapSounds';

/** Tóny hry a zvuky mapy postupu (krok, cíl, #217). */
export type HedgehogSoundName = 'grab' | 'drop' | 'roll' | 'star' | 'celebration' | MapSoundName;

const GRAB_TONES: readonly Tone[] = [
  { frequencyHz: 784, startSeconds: 0, durationSeconds: 0.06, volume: 0.12 },
];

const DROP_TONES: readonly Tone[] = [
  { frequencyHz: 392, startSeconds: 0, durationSeconds: 0.08, volume: 0.25 },
  { frequencyHz: 587.33, startSeconds: 0.06, durationSeconds: 0.12, volume: 0.22 },
];

/** Kutálení zpět: tři tiché klesající ťuknutí, nic, co by znělo jako chyba. */
const ROLL_TONES: readonly Tone[] = [
  { frequencyHz: 523.25, startSeconds: 0, durationSeconds: 0.05, volume: 0.08 },
  { frequencyHz: 493.88, startSeconds: 0.09, durationSeconds: 0.05, volume: 0.07 },
  { frequencyHz: 440, startSeconds: 0.18, durationSeconds: 0.05, volume: 0.06 },
];

const STAR_TONES: readonly Tone[] = [
  { frequencyHz: 659.25, startSeconds: 0, durationSeconds: 0.1, volume: 0.3 },
  { frequencyHz: 880, startSeconds: 0.09, durationSeconds: 0.12, volume: 0.3 },
  { frequencyHz: 1046.5, startSeconds: 0.19, durationSeconds: 0.2, volume: 0.3 },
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

export const HEDGEHOG_SOUNDS: Readonly<Record<HedgehogSoundName, readonly Tone[]>> = {
  grab: GRAB_TONES,
  drop: DROP_TONES,
  roll: ROLL_TONES,
  star: STAR_TONES,
  celebration: CELEBRATION_TONES,
  ...MAP_SOUNDS,
};
