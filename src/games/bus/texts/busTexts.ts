/**
 * Texty hry Autobus (#202) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce texty nejsou („−3“, „+2“ i číselník jsou symboly), jen
 * název hry v menu a popisky řad nastavení pro rodiče (#206). Typ hlídá,
 * že žádnému jazyku nechybí klíč, takže chybějící překlad zastaví už
 * `npm run build`.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import cs from './cs';
import en from './en';

export interface BusTexts {
  /** Název hry pro menu. */
  readonly title: string;
  /** Popisky řad nastavení pro rodiče (#206): „Do kolika“ a „Odpověď“. */
  readonly rowLabels: {
    readonly maxNumber: string;
    readonly answerInput: string;
  };
}

const BUS_TEXTS: Record<Language, BusTexts> = { cs, en };

/** Texty hry Autobus v jazyce, bez zadání v aktuálním jazyce. */
export function busTexts(language: Language = currentLanguage()): BusTexts {
  return BUS_TEXTS[language];
}
