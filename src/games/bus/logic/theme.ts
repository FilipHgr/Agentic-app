/**
 * Barvy Autobusu (#202, #205) ve stylu ostatních her: teplé „−1“ a zelené
 * „+1“ nad dveřmi, zelené číslo odpovědi po správném ťuknutí a číselník
 * jako v Počítání (světle modrá tlačítka s modrými číslicemi).
 * K tomu barvy scény: tlumený interiér autobusu za okny, tmavý otvor
 * otevřených dveří, chodník vpředu a modré odznaky s čísly v nápovědě.
 * Čistý TypeScript bez Phaseru.
 */

import { BLUE, PAGE_BACKGROUND, SUCCESS_GREEN, WHITE } from '../../../shared/logic/theme';

export { PAGE_BACKGROUND };

/**
 * „−1“ a „+1“ nad dveřmi (#205 AC2, AC3) a zelené číslo odpovědi nad
 * autobusem (#205 AC5). Symboly jsou v kódu, ne v textech jazyka. Bílý
 * obrys je drží čitelné i nad pestrou ulicí; barvy mají i bez obrysu
 * kontrast aspoň 3 : 1 proti světlému pozadí.
 */
export const CALLOUT_STYLE = {
  leftSymbol: '−1',
  boardedSymbol: '+1',
  /** Teplá oranžovočervená: ubylo. */
  leftColor: '#C2410C',
  /** Zelená: přibylo. */
  boardedColor: SUCCESS_GREEN,
  answerColor: SUCCESS_GREEN,
  outline: WHITE,
  /** Tloušťka obrysu jako díl písma. */
  outlineShare: 0.12,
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
  /** Než doběhne vystupování a nastupování, je číselník pobledlý a ťuknutí se nepočítají. */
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
