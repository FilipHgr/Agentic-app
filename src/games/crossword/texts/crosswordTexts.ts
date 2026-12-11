/**
 * Texty hry Křížovka (#220) v souborech podle kódu jazyka (`cs.ts`). Na
 * herní obrazovce žádný text není (hra je pro děti, které nečtou), jen
 * název v menu a věty hlasu (`public/voice/<jazyk>/crossword/<věta>.mp3`).
 * Každý jazyk má vlastní křížovky, proto má slova a písmena jen svých
 * křížovek; úplnost hlídají testy (`crosswordMenu.test.ts`).
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import type { CrosswordLetter, CrosswordWord } from '../logic/crosswordPuzzle';
import cs from './cs';
import en from './en';

export interface CrosswordLineTexts {
  /** Úvodní věta při otevření hry. */
  readonly intro: string;
  /** Slova řádků a tajenky („Duha.“), jak je hlas říká. */
  readonly words: Readonly<Partial<Record<CrosswordWord, string>>>;
  /** Názvy písmen („Ká.“, anglicky „Kay.“), ne hlásky. */
  readonly letters: Readonly<Partial<Record<CrosswordLetter, string>>>;
}

export interface CrosswordTexts {
  /** Název hry pro menu. */
  readonly title: string;
  /** Věty hlasu; zazní jen nahrávka, na obrazovce text není. */
  readonly lines: CrosswordLineTexts;
}

const CROSSWORD_TEXTS: Record<Language, CrosswordTexts> = { cs, en };

/** Texty hry Křížovka v jazyce, bez zadání v aktuálním jazyce. */
export function crosswordTexts(language: Language = currentLanguage()): CrosswordTexts {
  return CROSSWORD_TEXTS[language];
}
