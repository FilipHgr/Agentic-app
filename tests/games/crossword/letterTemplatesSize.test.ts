/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import templatesSource from '../../../src/shared/logic/letterTemplates.ts?raw';

/**
 * Test k rozhodnutí #222 a k #224 AC4: vzory písmen pro rozpoznávání
 * (`src/shared/logic/letterTemplates.ts`, generovaný soubor) mají nejvýš
 * 48 KB, aby se Křížovka i se vzory rychle stáhla, a stáhnou se až
 * s Křížovkou: rozpoznávání písmen (a s ním vzory) nikdo neimportuje
 * staticky, Křížovka ho načte dynamickým importem.
 */

const MAX_TEMPLATES_BYTES = 48 * 1024;

const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../../../', ''), text]),
);

const RECOGNITION_MODULE = 'letterRecognition';
const TEMPLATES_MODULE = 'letterTemplates';

describe('#222: vzory písmen jsou malý soubor', () => {
  it('vzory písmen mají nejvýš 48 KB (49 152 B)', () => {
    const bytes = new TextEncoder().encode(templatesSource).length;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThanOrEqual(MAX_TEMPLATES_BYTES);
  });
});

describe('#224 AC4: vzory písmen se načítají až s Křížovkou', () => {
  it('rozpoznávání písmen a vzory nikdo neimportuje staticky, kromě rozpoznávání samotného', () => {
    for (const [path, text] of Object.entries(SOURCES)) {
      const staticImports = [...text.matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
      const importsRecognition = staticImports.some((source) =>
        source.endsWith(`/${RECOGNITION_MODULE}`),
      );
      const importsTemplates = staticImports.some((source) =>
        source.endsWith(`/${TEMPLATES_MODULE}`),
      );
      expect(importsRecognition, `${path} importuje rozpoznávání staticky`).toBe(false);
      expect(
        importsTemplates && !path.endsWith(`${RECOGNITION_MODULE}.ts`),
        `${path} importuje vzory staticky`,
      ).toBe(false);
    }
  });

  it('Křížovka načítá rozpoznávání písmen dynamickým importem', () => {
    const loaders = Object.entries(SOURCES)
      .filter(([, text]) => text.includes(`import('../../../shared/logic/${RECOGNITION_MODULE}')`))
      .map(([path]) => path);
    expect(loaders.length, 'rozpoznávání někdo načítá').toBeGreaterThan(0);
    for (const path of loaders) {
      expect(path).toMatch(/^src\/games\/crossword\//);
    }
  });
});
