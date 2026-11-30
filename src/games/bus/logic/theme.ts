/**
 * Barvy Autobusu (#202, #205, #209, #210) ve stylu ostatních her: teplé „−N“
 * a zelené „+N“ nad dveřmi, bílý štítek s počtem lidí v autobuse a číselník
 * jako v Počítání (světle modrá tlačítka s modrými číslicemi).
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

/**
 * Čísla zastávky nad dveřmi (#209: „−3“ za vystupující, „+2“ za
 * nastupující). Znaménka jsou symboly v kódu, ne v textech jazyka. Bílý
 * obrys je drží čitelné i nad pestrou ulicí; barvy mají i bez obrysu
 * kontrast aspoň 3 : 1 proti světlému pozadí.
 */
export const CALLOUT_STYLE = {
  leftSign: '−',
  boardedSign: '+',
  /** Teplá oranžovočervená: ubylo. */
  leftColor: '#C2410C',
  /** Zelená: přibylo. */
  boardedColor: SUCCESS_GREEN,
  outline: WHITE,
  /** Tloušťka obrysu jako díl písma. */
  outlineShare: 0.12,
  fontWeight: 'bold',
} as const;

/**
 * Štítek s počtem lidí v autobuse (#210): tmavé číslo v bílé kulaté
 * bublině (pilulce) s tmavým okrajem, aby se nepletl s barevnými „−N“
 * a „+N“ bez štítku ani se světle modrými zaoblenými tlačítky číselníku
 * a byl vidět i nad pestrou ulicí. Nahrazuje zelené číslo odpovědi z #205.
 */
export const COUNT_STYLE = {
  fill: WHITE,
  border: TEXT,
  /** Tloušťka okraje v CSS px. */
  borderWidth: 2,
  digit: TEXT,
  /** Zaoblení rohů jako díl výšky štítku: polovina dává kulaté konce (pilulka). */
  cornerShare: 0.5,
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
  /**
   * Patrový autobus (#206): v horním patře je místo dveří žlutá barva
   * autobusu a okno nad řidičem je celé tmavé (bez řidiče).
   */
  bodyYellow: '#FDD712',
} as const;

/**
 * Přebarvení obměn cestujících (#202): obměna 0 je obrázek, jak je, další
 * jsou teplejší a chladnější, aby se dva stejní lidé na jedné zastávce
 * dali rozlišit. Barvy se násobí s obrázkem (Phaser `setTint`).
 */
export const PASSENGER_VARIANT_TINTS: readonly (string | null)[] = [
  null,
  '#FFC98A',
  '#9CC2FF',
  // Další dvě obměny pro patrový autobus do 20 (#206): zelenavá a fialková.
  '#B6E3A0',
  '#E2B8F5',
];

/** Odznak s číslem nad cestujícím v nápovědě (#202 AC3). */
export const BADGE_STYLE = {
  fill: BLUE,
  border: WHITE,
  digit: WHITE,
  fontWeight: 'bold',
} as const;

/** Text čísla zastávky nad dveřmi: „−3“ za vystupující, „+2“ za nastupující (#209). */
export function changeLabel(kind: 'left' | 'boarded', count: number): string {
  return `${kind === 'left' ? CALLOUT_STYLE.leftSign : CALLOUT_STYLE.boardedSign}${count}`;
}

/**
 * Okénka na psaní (#206 AC4) jako v Počítání a ve Znaménkách: bílá
 * s šedým okrajem a tmavým inkoustem, smazání jako tlačítka číselníku,
 * zelené ✓ (pobledlé, dokud nejde potvrdit) a rozpoznaná číslice modře.
 */
export const WRITING_PAD_LOOK = {
  areaBackground: WHITE,
  areaBorder: SECONDARY,
  areaBorderWidth: 2,
  ink: TEXT,
  clearBackground: KEY_STYLE.fill,
  clearBorder: KEY_STYLE.border,
  clearBorderWidth: KEY_STYLE.borderWidth,
  clearIcon: SECONDARY,
  confirmBackground: SUCCESS_GREEN,
  tick: WHITE,
  disabledAlpha: 0.35,
  label: BLUE,
  /** Po správné odpovědi je pobledlé i smazání, jako ✓. */
  dimClearWhenLocked: true,
} as const;

// ---------------------------------------------------------------------------
// Nastavení pro rodiče (#206) ve stejném světlém vzhledu jako ve Znaménkách.
// ---------------------------------------------------------------------------

/** Pozadí panelu: stejné jako stránka, neprůhledné, aby ťuknutí nepropadla do hry. */
export const SETTINGS_PANEL_BACKGROUND = PAGE_BACKGROUND;

/** Nevybraná volba jako tlačítka číselníku, vybraná plná modrá s bílým obsahem. */
export const SETTINGS_OPTION_STYLE = {
  unselected: { fill: KEY_STYLE.fill, border: KEY_STYLE.border, content: BLUE },
  selected: { fill: BLUE, border: BLUE, content: WHITE },
} as const;

/** Popisky řad: druhotná šedá jako popisky skupin v iOS. */
export const SETTINGS_LABEL_COLOR = '#6E6E73';

export const CONFIRM_BUTTON_STYLE = {
  fill: SUCCESS_GREEN,
  tick: WHITE,
  /** Zaoblení a tloušťka fajfky jako díl strany tlačítka. */
  cornerShare: 0.25,
  tickShare: 0.13,
} as const;

/** Kolečko stránky je při otevřeném nastavení ztlumené. */
export const GEAR_OPACITY = { open: 0.3, closed: 1, transitionMs: 150 } as const;

/**
 * Průvodce nastavením (#207) jako v Počítání: tmavý text, tlačítka jako
 * číselník s modrým textem, zelené „Začít hrát“ a modrý rámeček kolem
 * zvýrazněné řady.
 */
export const GUIDE_STYLE = {
  textColor: TEXT,
  buttonBackground: KEY_STYLE.fill,
  buttonBorderColor: KEY_STYLE.border,
  buttonBorderWidth: KEY_STYLE.borderWidth,
  buttonTextColor: BLUE,
  speakerIconColor: BLUE,
  startPlayingBackground: SUCCESS_GREEN,
  startPlayingTextColor: WHITE,
  frameColor: BLUE,
  frameLineWidth: 4,
} as const;
