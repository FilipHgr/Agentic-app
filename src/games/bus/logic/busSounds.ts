/**
 * Tóny Autobusu (#202): veselá melodie za správnou odpověď, jeden tichý
 * hluboký tón za chybu (žádný bzučák, chyba netrestá), jemné ťuknutí při
 * rozsvícení každého cestujícího v nápovědě, krátké „cink“ dveří
 * a slavnostní melodie po zaplnění řady hvězdiček. Za každého
 * vystupujícího zazní krátký klesající tón a za každého nastupujícího
 * stoupající (#205 AC2, AC3, #209 AC3), aby dítě slyšelo, že ubylo nebo
 * přibylo. Zvuky mapy postupu
 * (krok, cíl, půlka klíče) jsou společné všem hrám (#193). Čistý
 * TypeScript bez Web Audio.
 */

import type { Tone } from '../../../shared/audio/tonePlayer';
import { MAP_SOUNDS } from '../../../shared/logic/mapSounds';
import type { MapSoundName } from '../../../shared/logic/mapSounds';

export type BusSoundName =
  | 'correct'
  | 'wrong'
  | 'celebration'
  | 'door'
  | 'hintCount'
  | 'passengerLeft'
  | 'passengerBoarded'
  | MapSoundName;

const CORRECT_TONES: readonly Tone[] = [
  { frequencyHz: 523.25, startSeconds: 0, durationSeconds: 0.12, volume: 0.35 },
  { frequencyHz: 659.25, startSeconds: 0.1, durationSeconds: 0.12, volume: 0.35 },
  { frequencyHz: 783.99, startSeconds: 0.2, durationSeconds: 0.22, volume: 0.35 },
];

const WRONG_TONES: readonly Tone[] = [
  { frequencyHz: 220, startSeconds: 0, durationSeconds: 0.18, volume: 0.2 },
];

/** Dveře se otevřou: dvojité jemné cinknutí jako zvonek v autobuse. */
const DOOR_TONES: readonly Tone[] = [
  { frequencyHz: 880, startSeconds: 0, durationSeconds: 0.09, volume: 0.12 },
  { frequencyHz: 698.46, startSeconds: 0.11, durationSeconds: 0.12, volume: 0.12 },
];

/** Rozsvícení cestujícího s číslem v nápovědě: krátké tiché ťuknutí. */
const HINT_COUNT_TONES: readonly Tone[] = [
  { frequencyHz: 987.77, startSeconds: 0, durationSeconds: 0.07, volume: 0.12 },
];

/** Vystoupil cestující: dva tóny dolů. */
const PASSENGER_LEFT_TONES: readonly Tone[] = [
  { frequencyHz: 659.25, startSeconds: 0, durationSeconds: 0.1, volume: 0.18 },
  { frequencyHz: 440, startSeconds: 0.09, durationSeconds: 0.14, volume: 0.18 },
];

/** Nastoupil cestující: dva tóny nahoru. */
const PASSENGER_BOARDED_TONES: readonly Tone[] = [
  { frequencyHz: 440, startSeconds: 0, durationSeconds: 0.1, volume: 0.18 },
  { frequencyHz: 659.25, startSeconds: 0.09, durationSeconds: 0.14, volume: 0.18 },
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

export const BUS_SOUNDS: Readonly<Record<BusSoundName, readonly Tone[]>> = {
  correct: CORRECT_TONES,
  wrong: WRONG_TONES,
  celebration: CELEBRATION_TONES,
  door: DOOR_TONES,
  hintCount: HINT_COUNT_TONES,
  passengerLeft: PASSENGER_LEFT_TONES,
  passengerBoarded: PASSENGER_BOARDED_TONES,
  ...MAP_SOUNDS,
};
