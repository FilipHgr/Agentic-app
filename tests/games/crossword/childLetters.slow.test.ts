import { describe, expect, it } from 'vitest';

import {
  MAX_LETTER_DISTANCE,
  SECOND_LETTER_MARGIN,
  rankLetters,
} from '../../../src/shared/logic/letterRecognition';
import type { LetterRanking } from '../../../src/shared/logic/letterRecognition';
import { childWriting } from './childWriting';
import { CLEAN_LETTERS } from './cleanLetterShapes';
import { CROSSWORD_LETTERS, letterSamples } from './letterSamples';

/**
 * Pomalé testy k #224: rozpoznávání velkých písmen zvládne dětské písmo.
 * Dětské zápisy (AC1) vznikají pomůckou `childWriting.ts` (popis zkreslení
 * je tam) se pevnými semínky:
 * - každý vzor UJI ve 2 zkresleních, vždy porovnaný bez vzorů téhož
 *   pisatele (`excludeWriter`),
 * - každé čistě napsané písmeno křížovek (`cleanLetterShapes.ts`) ve 20
 *   zkresleních.
 * Měří se:
 * - AC2: přijme se aspoň 90 % zkreslených vzorů UJI, u každého písmene
 *   křížovek aspoň 75 % a aspoň 95 % zkreslených čistých písmen,
 * - AC3: zkreslené písmeno X za potřebné písmeno Y ≠ X téže křížovky se
 *   přijme nejvýš v 8 % kombinací (čmáranice a nezkreslené vzory hlídá
 *   dál `letterRecognition.slow.test.ts`, #222 AC3 a, c),
 * - AC4: rozpoznání jednoho zápisu trvá průměrně nejvýš 80 ms.
 * Každý zápis se porovná jednou (`rankLetters`) a přijetí se odvodí podle
 * pravidla z #222 AC3 jako v `letterRecognition.slow.test.ts`.
 * Skupina `test:recognition`, `test:crossword` ji vynechává.
 */

const UJI_DISTORTIONS = 2;
const CLEAN_DISTORTIONS = 20;
const MIN_TOTAL_ACCEPTED = 0.9;
const MIN_CROSSWORD_LETTER_ACCEPTED = 0.75;
const MIN_CLEAN_ACCEPTED = 0.95;
const MAX_CONFUSION_TOTAL = 0.08;
const MAX_MEAN_MS = 80;

/** Porovnání celé sady trvá déle než běžný test. */
const SLOW_TEST_TIMEOUT_MS = 300_000;

const LANGUAGES = ['cs', 'en'] as const;

interface RankedChildSample {
  readonly letter: string;
  readonly label: string;
  readonly ranking: LetterRanking | null;
}

interface RankedSet {
  readonly samples: readonly RankedChildSample[];
  readonly meanMs: number;
}

let ujiCache: RankedSet | undefined;
let cleanCache: RankedChildSample[] | undefined;

/** Semínko zkreslení: pořadí vzoru a číslo zkreslení (1, 2, …). */
function ujiSeed(sampleIndex: number, distortion: number): number {
  return distortion * 1000 + sampleIndex;
}

/** Zkreslené vzory UJI porovnané bez vzorů téhož pisatele (jednou za soubor). */
function rankedUji(): RankedSet {
  if (ujiCache === undefined) {
    const samples: RankedChildSample[] = [];
    let elapsedMs = 0;
    const source = letterSamples();
    for (let distortion = 1; distortion <= UJI_DISTORTIONS; distortion += 1) {
      source.forEach((sample, index) => {
        const strokes = childWriting(sample.strokes, ujiSeed(index, distortion));
        const start = performance.now();
        const ranking = rankLetters(strokes, { excludeWriter: sample.writer });
        elapsedMs += performance.now() - start;
        samples.push({
          letter: sample.letter,
          label: `${sample.label}, zkreslení ${distortion}`,
          ranking,
        });
      });
    }
    ujiCache = { samples, meanMs: elapsedMs / samples.length };
  }
  return ujiCache;
}

/** Zkreslená čistě napsaná písmena křížovek (jednou za soubor). */
function rankedClean(): RankedChildSample[] {
  cleanCache ??= Object.entries(CLEAN_LETTERS).flatMap(([name, strokes]) =>
    Array.from({ length: CLEAN_DISTORTIONS }, (_, index) => ({
      letter: name.charAt(0),
      label: `${name}, zkreslení ${index + 1}`,
      ranking: rankLetters(childWriting(strokes, index + 1)),
    })),
  );
  return cleanCache;
}

/** Přijetí potřebného písmene podle pořadí (pravidlo z #222 AC3). */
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

function acceptedShare(samples: readonly RankedChildSample[]): number {
  if (samples.length === 0) {
    return 0;
  }
  const accepted = samples.filter(({ ranking, letter }) => acceptedByRanking(ranking, letter));
  return accepted.length / samples.length;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)} %`;
}

function sameStrokes(a: ReturnType<typeof childWriting>, b: ReturnType<typeof childWriting>) {
  return JSON.stringify(a) === JSON.stringify(b);
}

describe('#224 AC1: sada dětských zápisů', () => {
  it('stejné semínko dá vždy stejný zápis, jiné semínko jiný', () => {
    for (const [name, strokes] of Object.entries(CLEAN_LETTERS)) {
      expect(sameStrokes(childWriting(strokes, 7), childWriting(strokes, 7)), name).toBe(true);
      expect(sameStrokes(childWriting(strokes, 7), childWriting(strokes, 8)), name).toBe(false);
    }
  });

  it('zkreslení nic nesmaže: zápis má stejný počet neprázdných tahů jako předloha', () => {
    for (const [name, strokes] of Object.entries(CLEAN_LETTERS)) {
      for (let seed = 1; seed <= CLEAN_DISTORTIONS; seed += 1) {
        const written = childWriting(strokes, seed);
        expect(written.length, `${name}, zkreslení ${seed}`).toBe(strokes.length);
        expect(
          written.every((stroke) => stroke.length > 1),
          `${name}, zkreslení ${seed}: tahy mají body`,
        ).toBe(true);
      }
    }
  });
});

describe('#224 AC2: dětsky napsané potřebné písmeno se přijme', () => {
  it(
    'přijme se aspoň 90 % zkreslených vzorů UJI všech 26 písmen, vždy bez vzorů téhož pisatele',
    () => {
      const { samples } = rankedUji();
      const letters = new Set(samples.map((sample) => sample.letter));
      expect([...letters].sort().join(''), 'všech 26 písmen').toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
      const rate = acceptedShare(samples);
      expect(rate, `přijato ${percent(rate)} z ${samples.length}`).toBeGreaterThanOrEqual(
        MIN_TOTAL_ACCEPTED,
      );
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'každé písmeno všech křížovek se ve zkreslených vzorech přijme aspoň v 75 %',
    () => {
      const { samples } = rankedUji();
      for (const language of LANGUAGES) {
        for (const letter of CROSSWORD_LETTERS[language]) {
          const own = samples.filter((sample) => sample.letter === letter);
          const rate = acceptedShare(own);
          expect(own.length, `${language} ${letter}: zápisy existují`).toBeGreaterThan(0);
          expect(rate, `${language} ${letter}: přijato ${percent(rate)}`).toBeGreaterThanOrEqual(
            MIN_CROSSWORD_LETTER_ACCEPTED,
          );
        }
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );

  it(
    'zkreslená čistě napsaná písmena křížovek se přijmou aspoň v 95 %',
    () => {
      const samples = rankedClean();
      const rate = acceptedShare(samples);
      expect(rate, `přijato ${percent(rate)} z ${samples.length}`).toBeGreaterThanOrEqual(
        MIN_CLEAN_ACCEPTED,
      );
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

describe('#224 AC3: jiné dětsky napsané písmeno křížovky se za potřebné skoro nikdy nepřijme', () => {
  it(
    'z kombinací zkreslené písmeno X a potřebné písmeno Y ≠ X téže křížovky se přijme nejvýš 8 %',
    () => {
      const { samples } = rankedUji();
      for (const language of LANGUAGES) {
        const letters = CROSSWORD_LETTERS[language];
        let combinations = 0;
        let accepted = 0;
        for (const written of letters) {
          const own = samples.filter((sample) => sample.letter === written);
          for (const needed of letters) {
            if (needed === written) {
              continue;
            }
            combinations += own.length;
            accepted += own.filter(({ ranking }) => acceptedByRanking(ranking, needed)).length;
          }
        }
        const rate = combinations === 0 ? 1 : accepted / combinations;
        expect(
          rate,
          `${language}: přijato ${percent(rate)} z ${combinations} kombinací`,
        ).toBeLessThanOrEqual(MAX_CONFUSION_TOTAL);
      }
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});

describe('#224 AC4: rozpoznání nezdrží hru', () => {
  it(
    'rozpoznání jednoho dětského zápisu trvá průměrně nejvýš 80 ms',
    () => {
      const { meanMs, samples } = rankedUji();
      expect(samples.length).toBeGreaterThan(0);
      expect(meanMs, `průměrně ${meanMs.toFixed(1)} ms na zápis`).toBeLessThanOrEqual(MAX_MEAN_MS);
    },
    SLOW_TEST_TIMEOUT_MS,
  );
});
