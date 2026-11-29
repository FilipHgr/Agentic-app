/**
 * Texty hry Autobus (#202) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce texty nejsou (příklad „5 − 2 + 1 = ?“ i číselník jsou
 * symboly), jen název hry v menu. Typ hlídá, že žádnému jazyku nechybí
 * klíč, takže chybějící překlad zastaví už `npm run build`.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import cs from './cs';
import en from './en';

export interface BusTexts {
  /** Název hry pro menu. */
  readonly title: string;
}

const BUS_TEXTS: Record<Language, BusTexts> = { cs, en };

/** Texty hry Autobus v jazyce, bez zadání v aktuálním jazyce. */
export function busTexts(language: Language = currentLanguage()): BusTexts {
  return BUS_TEXTS[language];
}
