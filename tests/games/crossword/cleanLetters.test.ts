import { describe, expect, it } from 'vitest';

import { acceptsLetter } from '../../../src/shared/logic/letterRecognition';
import { CLEAN_LETTERS } from './cleanLetterShapes';
import { CROSSWORD_LETTERS } from './letterSamples';

/**
 * Test k #222 AC2 a AC3: čistě napsaná velká písmena křížovek (rovné čáry
 * a oblouky, jak je píše dítě podle předlohy) se přijmou, i když mají jiný
 * počet tahů než vzory (E ze 4 čar, M ze 4 čar, A a K ze 3 čar).
 */

describe('#222 čistě napsaná písmena', () => {
  it('každé čistě napsané písmeno křížovek se přijme jako to písmeno', () => {
    for (const [name, strokes] of Object.entries(CLEAN_LETTERS)) {
      expect(acceptsLetter(strokes, name.charAt(0)), name).toBe(true);
    }
  }, 60_000);

  it('čistě napsaná předloha je pro každé písmeno všech křížovek obou jazyků (#225 AC7)', () => {
    const covered = new Set(Object.keys(CLEAN_LETTERS).map((name) => name.charAt(0)));
    for (const letter of [...CROSSWORD_LETTERS.cs, ...CROSSWORD_LETTERS.en]) {
      expect(covered.has(letter), letter).toBe(true);
    }
  });
});
