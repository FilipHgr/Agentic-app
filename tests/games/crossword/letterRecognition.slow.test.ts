import { describe, expect, it } from 'vitest';

import {
  MAX_LETTER_DISTANCE,
  SECOND_LETTER_MARGIN,
  acceptsLetter,
  rankLetters,
} from '../../../src/shared/logic/letterRecognition';
import type { LetterRanking } from '../../../src/shared/logic/letterRecognition';
import type { Stroke } from '../../../src/shared/logic/strokes';
import { CROSSWORD_LETTERS, letterSamples, notLetters } from './letterSamples';
import type { LetterSample } from './letterSamples';

/**
 * Pomalé testy k #222 AC3 (a AC2 pro pořadí a směr tahů): rozpoznávání
 * velkých písmen napsaných prstem se vzory veřejné sady UJI Pen
 * Characters (`src/shared/logic/letterRecognition.ts`). Měří se jen
 * výsledek, vždy bez vzorů téhož pisatele (`excludeWriter`):
 * - (a) zápis potřebného písmene se přijme aspoň v 93 % všech vzorů
 *   a u každého písmene křížovek aspoň v 70 %,
 * - (b) ze všech vzorů písmene X a potřebných písmen Y ≠ X z křížovky
 *   téhož jazyka se přijme nejvýš 5 % kombinací a u žádné dvojice víc
 *   než 40 %,
 * - (c) 200 čmáranic a cikcaky 6–10 zubů se nepřijmou pro žádné písmeno
 *   křížovky jazyka aspoň v 95 % případů.
 *
 * Porovnání zápisu se všemi vzory trvá asi 30 ms, celá sada asi 17 s.
 * Proto se každý zápis porovná jednou (`rankLetters`) a přijetí pro
 * jednotlivá potřebná písmena se z pořadí odvodí podle pravidla z AC3
 * (nejpodobnější, nebo druhé nejvýš o `SECOND_LETTER_MARGIN` horší,
 * a nejlepší vzdálenost nejvýš `MAX_LETTER_DISTANCE`). Že odvození dává
 * totéž co `acceptsLetter`, ověřuje první test na vzorku zápisů.
 * Skupina `test:recognition`, `test:crossword` ji vynechává.
 */

const MIN_TOTAL_ACCEPTED = 0.93;
const MIN_CROSSWORD_LETTER_ACCEPTED = 0.7;
const MAX_CONFUSION_TOTAL = 0.05;
const MAX_CONFUSION_PAIR = 0.4;
const MIN_NOT_LETTERS_REJECTED = 0.95;

/** Porovnání celé sady trvá déle než běžný test. */
const SLOW_TEST_TIMEOUT_MS = 180_000;

/** Každý kolikátý vzor se porovná i přes `acceptsLetter`. */
const CONSISTENCY_STEP = 9;

const LANGUAGES = ['cs', 'en'] as const;

interface RankedSample {
  readonly sample: LetterSample;
  readonly ranking: LetterRanking | null;
}

let rankedCache: RankedSample[] | undefined;

/** Každý vzor UJI porovnaný se vzory ostatních pisatelů (jednou za soubor). */
function rankedSamples(): RankedSample[] {
  rankedCache ??= letterSamples().map((sample) => ({
    sample,
    ranking: rankLetters(sample.strokes, { excludeWriter: sample.writer }),
  }));
  return rankedCache;
}

/** Přijetí potřebného písmene podle pořadí (pravidlo z AC3). */
function acceptedByRanking(ranking: LetterRanking | null, needed: string): boolean {
  if (ranking === null || ranking.bestDistance > MAX_LETTER_DISTANCE) {
    return false;
  }
  const [first, second] = ranking.letters;
  const [firstDistance = Infinity, secondDistance = Infinity] = ranking.distances;
  if (first === needed) {
    return true;
  }
  return second === needed && secondDistance <= firstDistance * (1 + SECOND_LETTER_MARGIN);
}

function share(part: number, whole: number): number {
  return whole === 0 ? 0 : part / whole;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)} %`;
}

describe('#222 AC3: měření se dá odvodit z pořadí písmen', () => {
  it(
    'přijetí odvozené z pořadí je stejné jako acceptsLetter (vzorek zápisů, potřebné i jiné písmeno)',
    () => {
      const ranked = rankedSamples();
      for (let index = 0; index < ranked.length; index += CONSISTENCY_STEP) {
        const entry = ranked[index];
        if (entry === undefined) {
          continue;
        }
        const { sample, ranking } = entry;
        const other = ranking?.letters[1] ?? 'A';
        for (const needed of [sample.letter, other]) {
          expect(
            acceptsLetter(sample.strokes, needed, { excludeWriter: sample.writer }),
            `${sample.label} jako ${needed}`,
          ).toBe(acceptedByRanking(ranking, needed));
        }
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

describe('#222 AC3 a: zápis potřebného písmene se přijme', () => {
  it(
    'přijme se aspoň 93 % všech vzorů UJI velkých písmen, vždy bez vzorů téhož pisatele',
    () => {
      const ranked = rankedSamples();
      const letters = new Set(ranked.map((entry) => entry.sample.letter));
      expect([...letters].sort().join(''), 'všech 26 písmen').toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
      const accepted = ranked.filter(({ sample, ranking }) =>
        acceptedByRanking(ranking, sample.letter),
      ).length;
      const rate = share(accepted, ranked.length);
      expect(rate, `přijato ${percent(rate)} z ${ranked.length}`).toBeGreaterThanOrEqual(
        MIN_TOTAL_ACCEPTED,
      );
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'každé písmeno křížovek se přijme aspoň v 70 % svých vzorů',
    () => {
      const ranked = rankedSamples();
      for (const language of LANGUAGES) {
        for (const letter of CROSSWORD_LETTERS[language]) {
          const own = ranked.filter((entry) => entry.sample.letter === letter);
          const accepted = own.filter(({ ranking }) => acceptedByRanking(ranking, letter)).length;
          const rate = share(accepted, own.length);
          expect(own.length, `${language} ${letter}: vzory existují`).toBeGreaterThan(0);
          expect(rate, `${language} ${letter}: přijato ${percent(rate)}`).toBeGreaterThanOrEqual(
            MIN_CROSSWORD_LETTER_ACCEPTED,
          );
        }
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

describe('#222 AC3 b: jiné písmeno křížovky se za potřebné skoro nikdy nepřijme', () => {
  it(
    'z kombinací vzor písmene X a potřebné písmeno Y ≠ X téže křížovky se přijme nejvýš 5 % a u žádné dvojice víc než 40 %',
    () => {
      const ranked = rankedSamples();
      for (const language of LANGUAGES) {
        const letters = CROSSWORD_LETTERS[language];
        let combinations = 0;
        let acceptedTotal = 0;
        for (const written of letters) {
          const samples = ranked.filter((entry) => entry.sample.letter === written);
          for (const needed of letters) {
            if (needed === written) {
              continue;
            }
            const accepted = samples.filter(({ ranking }) =>
              acceptedByRanking(ranking, needed),
            ).length;
            combinations += samples.length;
            acceptedTotal += accepted;
            const rate = share(accepted, samples.length);
            expect(
              rate,
              `${language}: ${written} napsané za ${needed} přijato v ${percent(rate)}`,
            ).toBeLessThanOrEqual(MAX_CONFUSION_PAIR);
          }
        }
        const rate = share(acceptedTotal, combinations);
        expect(
          rate,
          `${language}: přijato ${percent(rate)} z ${combinations} kombinací`,
        ).toBeLessThanOrEqual(MAX_CONFUSION_TOTAL);
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

describe('#222 AC3 c: čmáranice se nepřijme', () => {
  it(
    '200 čmáranic a cikcaky 6–10 zubů se nepřijmou pro žádné písmeno křížovky aspoň v 95 % případů',
    () => {
      const cases = notLetters();
      const rankings = cases.map((entry) => ({
        label: entry.label,
        ranking: rankLetters(entry.strokes),
      }));
      for (const language of LANGUAGES) {
        const letters = CROSSWORD_LETTERS[language];
        const rejected = rankings.filter(({ ranking }) =>
          letters.every((letter) => !acceptedByRanking(ranking, letter)),
        ).length;
        const rate = share(rejected, rankings.length);
        expect(
          rate,
          `${language}: odmítnuto ${percent(rate)} z ${rankings.length}`,
        ).toBeGreaterThanOrEqual(MIN_NOT_LETTERS_REJECTED);
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'zápis bez bodů se nepřijme pro žádné písmeno',
    () => {
      for (const letter of [...CROSSWORD_LETTERS.cs, ...CROSSWORD_LETTERS.en]) {
        expect(acceptsLetter([], letter), `${letter}: žádný tah`).toBe(false);
        expect(acceptsLetter([[]], letter), `${letter}: prázdný tah`).toBe(false);
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

/** Tahy v obráceném pořadí a každý tah obráceně. */
function reversedStrokes(strokes: readonly Stroke[]): Stroke[] {
  return [...strokes].reverse().map((stroke) => [...stroke].reverse());
}

describe('#222 AC2: na pořadí a směru tahů nezáleží', () => {
  it(
    'písmeno z více tahů (A, E, H, K, T …) se přijme stejně, i když dítě píše tahy v opačném pořadí a směru',
    () => {
      const ranked = rankedSamples().filter(
        ({ sample }) =>
          ['A', 'E', 'H', 'K', 'T'].includes(sample.letter) && sample.strokes.length > 1,
      );
      expect(ranked.length, 'vzory z více tahů existují').toBeGreaterThan(20);
      for (const { sample, ranking } of ranked) {
        expect(
          acceptsLetter(reversedStrokes(sample.strokes), sample.letter, {
            excludeWriter: sample.writer,
          }),
          `${sample.label}, ${sample.strokes.length} tahy obráceně`,
        ).toBe(acceptedByRanking(ranking, sample.letter));
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});
