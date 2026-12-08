/**
 * Hvězdičky Ježka, které přežijí zavření hry (#213 AC6), stejně jako
 * v Porovnávání (#178): chybějící, poškozený nebo nesmyslný záznam
 * i plná řada (hra se zavřela uprostřed oslavy) dají prázdnou řadu.
 * Čistý TypeScript; uložení řeší `storage/progressStorage.ts`.
 */

import { STARS_PER_SET, createStarProgress } from '../../../shared/logic/stars';
import type { StarProgress } from '../../../shared/logic/stars';

function isStarCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= STARS_PER_SET;
}

/** Převede postup na text pro uložení v zařízení. */
export function serializeProgress(progress: StarProgress): string {
  return JSON.stringify({ earned: progress.earned });
}

/** Postup, se kterým hra začne po znovuotevření. */
export function parseProgress(saved: string | null | undefined): StarProgress {
  if (typeof saved !== 'string' || saved === '') {
    return createStarProgress();
  }
  let data: unknown;
  try {
    data = JSON.parse(saved);
  } catch {
    // Poškozený záznam je stejný případ jako chybějící.
    return createStarProgress();
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return createStarProgress();
  }
  const earned = (data as Record<string, unknown>).earned;
  if (!isStarCount(earned) || earned === STARS_PER_SET) {
    return createStarProgress();
  }
  return { earned };
}
