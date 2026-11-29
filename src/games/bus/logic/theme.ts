/**
 * Barvy Autobusu (#202) ve stylu ostatních her: tmavý velký příklad na
 * světlém pozadí, šedý otazník, zelená odpověď po správném ťuknutí
 * a číselník jako v Počítání (světle modrá tlačítka s modrými číslicemi).
 * K tomu barvy scény: tlumený interiér autobusu za okny, tmavý otvor
 * otevřených dveří, chodník vpředu a modré odznaky s čísly v nápovědě.
 * Čistý TypeScript bez Phaseru.
 */

import {
  BLUE,
  PAGE_BACKGROUND,
  SECONDARY,
  SUCCESS_GREEN,
  TEXT,
  WHITE,
} from '../../../shared/logic/theme';

export { PAGE_BACKGROUND };

/** Příklad pod autobusem. */
export const PROBLEM_STYLE = {
  color: TEXT,
  questionMarkColor: SECONDARY,
  answerColor: SUCCESS_GREEN,
  fontWeight: 'bold',
} as const;

/** Tlačítka číselníku jako v Počítání; po správné odpovědi zelené, po chybě chvíli šedé. */
export const KEY_STYLE = {
  fill: '#E5F0FF',
  border: '#B8D6FF',
  borderWidth: 2,
  digit: BLUE,
  correctFill: SUCCESS_GREEN,
  correctDigit: WHITE,
  wrongFill: '#E5E5EA',
  wrongDigit: '#8E8E93',
  fontWeight: 'bold',
  /** Než se ukáže příklad, je číselník pobledlý a ťuknutí se nepočítají. */
  disabledAlpha: 0.35,
} as const;

/** Scéna s autobusem. */
export const STAGE_STYLE = {
  /** Tlumený interiér za okny, aby okny nebyla vidět ulice. */
  interior: '#7E8C9C',
  /** Otvor otevřených dveří. */
  doorway: '#3A4552',
  /** Chodník vpředu, kde stojí čekající. */
  curb: '#D9D9DE',
  curbEdge: '#B4B4BB',
  /** Zaoblení rohů scény v CSS px. */
  cornerRadius: 16,
  /** Okno řidiče je ztmavené, aby dítě řidiče nepočítalo mezi cestující. */
  driverShade: '#2C3440',
  driverShadeAlpha: 0.72,
} as const;

/**
 * Přebarvení obměn cestujících (#202): obměna 0 je obrázek, jak je, další
 * jsou teplejší a chladnější, aby se dva stejní lidé na jedné zastávce
 * dali rozlišit. Barvy se násobí s obrázkem (Phaser `setTint`).
 */
export const PASSENGER_VARIANT_TINTS: readonly (string | null)[] = [null, '#FFC98A', '#9CC2FF'];

/** Odznak s číslem nad cestujícím v nápovědě (#202 AC3). */
export const BADGE_STYLE = {
  fill: BLUE,
  border: WHITE,
  digit: WHITE,
  fontWeight: 'bold',
} as const;
