/**
 * Co hlas Písmenek říká (#214 AC1, AC4, AC6): úvodní věta a jedna věta
 * pro každé písmeno sady („M jako myš“, anglicky „Em, as in moon“). Texty
 * vět jsou v textech hry, zazní jen nahrávka
 * `public/voice/<jazyk>/letters/<věta>.mp3`. Čistý TypeScript.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import { lettersTexts } from '../texts/lettersTexts';
import { LETTERS } from './letterSet';
import type { Letter } from './letterSet';

export type LetterLineId = `letter-${Lowercase<Letter>}`;
export type LettersLineId = 'intro' | LetterLineId;

/** Věta s písmenem a klíčovým slovem. */
export function letterLine(letter: Letter): LetterLineId {
  return `letter-${letter.toLowerCase() as Lowercase<Letter>}`;
}

/** Všechny věty hry: úvodní a 22 písmen. */
export const LETTERS_LINE_IDS: readonly LettersLineId[] = ['intro', ...LETTERS.map(letterLine)];

/** Text věty v jazyce (pro nahrávání hlasu a testy). */
export function spokenLine(id: LettersLineId, language: Language = currentLanguage()): string {
  const lines = lettersTexts(language).lines;
  if (id === 'intro') {
    return lines.intro;
  }
  const letter = LETTERS.find((candidate) => letterLine(candidate) === id);
  return letter === undefined ? '' : lines.letters[letter];
}

/** Nahrávka věty jako soubor hry (`public/voice/<jazyk>/letters/<věta>.mp3`). */
export function lettersVoiceUrl(id: LettersLineId, language: Language = currentLanguage()): string {
  return `voice/${language}/letters/${id}.mp3`;
}
