/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import templatesSource from '../../../src/shared/logic/letterTemplates.ts?raw';

/**
 * Test k rozhodnutí #222: vzory písmen pro rozpoznávání
 * (`src/shared/logic/letterTemplates.ts`, generovaný soubor) mají nejvýš
 * 48 KB, aby se Křížovka i se vzory rychle stáhla.
 */

const MAX_TEMPLATES_BYTES = 48 * 1024;

describe('#222: vzory písmen jsou malý soubor', () => {
  it('vzory písmen mají nejvýš 48 KB (49 152 B)', () => {
    const bytes = new TextEncoder().encode(templatesSource).length;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThanOrEqual(MAX_TEMPLATES_BYTES);
  });
});
