import { describe, expect, it } from 'vitest';

import { acceptsLetter } from '../../../src/shared/logic/letterRecognition';
import { CLEAN_LETTERS } from './cleanLetterShapes';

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
});
