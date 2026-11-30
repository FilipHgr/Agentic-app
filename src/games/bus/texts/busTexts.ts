/**
 * Texty hry Autobus (#202) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce texty nejsou („−3“, „+2“ i číselník jsou symboly), jen
 * název hry v menu, popisky řad nastavení pro rodiče (#206) a průvodce
 * nastavením (#207: tlačítka a věty, které zazní i v nahrávkách). Typ hlídá,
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
  /** Tlačítka průvodce nastavením (#207). */
  readonly guideButtons: {
    readonly back: string;
    readonly next: string;
    readonly startPlaying: string;
  };
  /**
   * Věty průvodce nastavením (#207): ke každé řadě vysvětlení a jedna rada,
   * ke shrnutí dvě věty. Na obrazovce každá věta od nového řádku, v nahrávce
   * zazní obě za sebou, proto jsou psané pro mluvení (čísla slovy).
   */
  readonly guideLines: {
    readonly maxNumber: readonly [string, string];
    readonly answerInput: readonly [string, string];
    readonly summary: readonly [string, string];
  };
}

const BUS_TEXTS: Record<Language, BusTexts> = { cs, en };

/** Texty hry Autobus v jazyce, bez zadání v aktuálním jazyce. */
export function busTexts(language: Language = currentLanguage()): BusTexts {
  return BUS_TEXTS[language];
}
