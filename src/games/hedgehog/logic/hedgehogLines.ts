/**
 * Co ježek říká (#213 AC1, AC2): věty a jejich nahrávky v jazyce zvoleném
 * v menu. Texty vět jsou v textech hry, zazní jen nahrávka
 * `public/voice/<jazyk>/hedgehog/<věta>.mp3`. Čistý TypeScript.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import { hedgehogTexts } from '../texts/hedgehogTexts';
import { HEDGEHOG_LINE_IDS } from './hedgehogLineIds';
import type { HedgehogLineId } from './hedgehogLineIds';

export { HEDGEHOG_LINE_IDS };
export type { HedgehogLineId };

/** Nejmenší a největší přání (počet jablek). */
export const MIN_WISH = 1;
export const MAX_WISH = 5;

/** Věta s přáním „Dám si N jablíček“. */
export function wishLine(count: number): HedgehogLineId {
  return `wish-${clampCount(count)}` as HedgehogLineId;
}

/** Věta s číslem při počítání („jedna“, „dvě“, …). */
export function numberLine(count: number): HedgehogLineId {
  return `number-${clampCount(count)}` as HedgehogLineId;
}

function clampCount(count: number): number {
  return Math.min(MAX_WISH, Math.max(MIN_WISH, Math.round(count)));
}

/** Věta zadaná i jako `wish-<číslo>` nebo `number-<číslo>` (číslo mimo 1 až 5 nemá text). */
export type SpokenLineId = HedgehogLineId | `wish-${number}` | `number-${number}`;

function isLineId(id: string): id is HedgehogLineId {
  return (HEDGEHOG_LINE_IDS as readonly string[]).includes(id);
}

/** Text věty v jazyce (pro nahrávání hlasu a testy); neznámá věta je prázdný text. */
export function spokenLine(id: SpokenLineId, language: Language = currentLanguage()): string {
  if (!isLineId(id)) {
    return '';
  }
  const lines = hedgehogTexts(language).lines;
  if (id === 'thanks') {
    return lines[id];
  }
  const [kind, count] = id.split('-');
  const list = kind === 'wish' ? lines.wishes : lines.numbers;
  return list[Number(count) - 1] ?? '';
}

/** Nahrávka věty jako soubor hry (`public/voice/<jazyk>/hedgehog/<věta>.mp3`). */
export function hedgehogVoiceUrl(
  id: HedgehogLineId,
  language: Language = currentLanguage(),
): string {
  return `voice/${language}/hedgehog/${id}.mp3`;
}
