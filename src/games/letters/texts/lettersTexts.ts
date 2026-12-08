/**
 * Texty hry Písmenka (#214) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce žádný text není (hra je pro děti, které nečtou), jen
 * název v menu a věty hlasu (`public/voice/<jazyk>/letters/<věta>.mp3`).
 * Typ hlídá, že žádnému jazyku nechybí klíč ani písmeno.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import type { Letter } from '../logic/letterSet';
import cs from './cs';
import en from './en';

export interface LettersLineTexts {
  /** Úvodní věta při otevření hry. */
  readonly intro: string;
  /** Písmeno s klíčovým slovem („M jako myš.“) pro každé písmeno sady. */
  readonly letters: Readonly<Record<Letter, string>>;
}

export interface LettersTexts {
  /** Název hry pro menu. */
  readonly title: string;
  /** Věty hlasu; zazní jen nahrávka, na obrazovce text není. */
  readonly lines: LettersLineTexts;
}

const LETTERS_TEXTS: Record<Language, LettersTexts> = { cs, en };

/** Texty hry Písmenka v jazyce, bez zadání v aktuálním jazyce. */
export function lettersTexts(language: Language = currentLanguage()): LettersTexts {
  return LETTERS_TEXTS[language];
}
