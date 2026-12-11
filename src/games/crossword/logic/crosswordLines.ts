/**
 * Co hlas Křížovky říká (#220 AC3, AC4, AC5, AC6, #225 AC6): úvodní věta,
 * slovo („ryba“) a název písmene („er“), jen pro slova a písmena křížovek
 * jazyka. Texty vět jsou v textech hry, zazní jen nahrávka
 * `public/voice/<jazyk>/crossword/<věta>.mp3`. Čistý TypeScript.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import { crosswordTexts } from '../texts/crosswordTexts';
import { crosswordsFor, puzzleLetters } from './crosswordPuzzle';
import type { CrosswordLetter, CrosswordPuzzle, CrosswordWord } from './crosswordPuzzle';

export type CrosswordWordLineId = `word-${CrosswordWord}`;
export type CrosswordLetterLineId = `letter-${Lowercase<CrosswordLetter>}`;
export type CrosswordLineId = 'intro' | CrosswordWordLineId | CrosswordLetterLineId;

/** Věta se slovem („Ryba.“). */
export function wordLine(word: CrosswordWord): CrosswordWordLineId {
  return `word-${word}`;
}

/** Věta s názvem písmene („Er.“). */
export function letterLine(letter: CrosswordLetter): CrosswordLetterLineId {
  return `letter-${letter.toLowerCase() as Lowercase<CrosswordLetter>}`;
}

/** Věty jedné křížovky: úvodní, slova řádků, tajenka a písmena. */
export function puzzleLineIds(puzzle: CrosswordPuzzle): CrosswordLineId[] {
  return [
    'intro',
    ...puzzle.rows.map((row) => wordLine(row.word)),
    wordLine(puzzle.secretWord),
    ...puzzleLetters(puzzle).map(letterLine),
  ];
}

/** Všechny věty všech křížovek jazyka (#225 AC6), každá jednou. */
export function crosswordLineIds(language: Language = currentLanguage()): CrosswordLineId[] {
  return [...new Set(crosswordsFor(language).flatMap(puzzleLineIds))];
}

/** Text věty v jazyce (pro nahrávání hlasu a testy); neznámá věta je prázdná. */
export function spokenLine(id: CrosswordLineId, language: Language = currentLanguage()): string {
  const lines = crosswordTexts(language).lines;
  if (id === 'intro') {
    return lines.intro;
  }
  if (id.startsWith('word-')) {
    return lines.words[id.slice('word-'.length) as CrosswordWord] ?? '';
  }
  return lines.letters[id.slice('letter-'.length).toUpperCase() as CrosswordLetter] ?? '';
}

/** Nahrávka věty jako soubor hry (`public/voice/<jazyk>/crossword/<věta>.mp3`). */
export function crosswordVoiceUrl(
  id: CrosswordLineId,
  language: Language = currentLanguage(),
): string {
  return `voice/${language}/crossword/${id}.mp3`;
}
