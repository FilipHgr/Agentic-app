/**
 * Texty hry Ježek (#213) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce žádný text není (hra je pro děti, které nečtou), jen
 * název v menu a věty, které ježek říká nahrávkou
 * (`public/voice/<jazyk>/hedgehog/<věta>.mp3`). Typ hlídá, že žádnému
 * jazyku nechybí klíč, takže chybějící překlad zastaví už `npm run build`.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import cs from './cs';
import en from './en';

/** Pět vět, jedna pro každý počet 1 až 5. */
export type FiveLines = readonly [string, string, string, string, string];

export interface HedgehogLineTexts {
  /** Přání „Dám si N jablíček“ pro 1 až 5 jablek. */
  readonly wishes: FiveLines;
  /** Čísla při počítání („jedna“ až „pět“). */
  readonly numbers: FiveLines;
  /** Poděkování při papání. */
  readonly thanks: string;
}

export interface HedgehogTexts {
  /** Název hry pro menu. */
  readonly title: string;
  /** Věty ježka; zazní jen nahrávka, na obrazovce text není. */
  readonly lines: HedgehogLineTexts;
}

const HEDGEHOG_TEXTS: Record<Language, HedgehogTexts> = { cs, en };

/** Texty hry Ježek v jazyce, bez zadání v aktuálním jazyce. */
export function hedgehogTexts(language: Language = currentLanguage()): HedgehogTexts {
  return HEDGEHOG_TEXTS[language];
}
