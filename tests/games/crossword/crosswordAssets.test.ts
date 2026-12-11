/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import licenceText from '../../../public/licence.txt?raw';
import {
  crosswordLineIds,
  crosswordVoiceUrl,
} from '../../../src/games/crossword/logic/crosswordLines';
import { CROSSWORD_PICTURES } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { readMp3FrameInfo } from '../../../tools/voice/mp3Header';

/**
 * Testy k #220 AC1, AC6 a AC7 (soubory hry):
 * - nahrávky jsou pro každý jazyk ze seznamu
 *   v `public/voice/<jazyk>/crossword/<věta>.mp3`: `intro`,
 *   `word-<slovo>` (4 slova a tajenka) a `letter-<písmeno malým>`
 *   (jen písmena křížovky jazyka); cs 17, en 14, celkem 31. Mono mp3 jako
 *   ostatní hlasy (nejvýš 64 kb/s),
 * - obrázky slov jsou `src/games/crossword/pictures/<slovo>.webp`
 *   (8 slov obou jazyků a společný dort `cake`),
 * - dlaždice `src/games/crossword/tile.webp` (rozměr a velikost hlídá pro
 *   každou hru `tests/menu/tileImageFiles.test.ts`),
 * - původ hlasu, obrázků i dlaždice (ElevenLabs) je v `public/licence.txt`,
 * - obrázky se stáhnou až po otevření hry: importuje je jen scéna hry.
 */

const MAX_BITRATE_KBPS = 64;
const MAX_RECORDING_BYTES = 150 * 1024;
/** Obrázek slova je malý soubor (navrženo jako u Autobusu, #202). */
const MAX_PICTURE_BYTES = 40 * 1024;
const RECORDINGS_PER_LANGUAGE = { cs: 17, en: 14 } as const;

function bytesOfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

const RECORDINGS: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../public/voice/*/crossword/**/*.mp3', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [path.replace('../../../', ''), bytesOfDataUrl(dataUrl)]),
);

const PICTURES: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/games/crossword/pictures/*', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [
    path.replace('../../../src/games/crossword/pictures/', ''),
    bytesOfDataUrl(dataUrl),
  ]),
);

const TILES = import.meta.glob('../../../src/games/crossword/tile.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../../../', ''), text]),
);

function licence(): string {
  return licenceText.replace(/\s+/g, ' ');
}

describe('#220 AC6: nahrávky hlasu Křížovky', () => {
  it('nahrávky jsou v public/voice/<jazyk>/crossword/<věta>.mp3', () => {
    for (const language of LANGUAGES) {
      expect(crosswordVoiceUrl('intro', language)).toBe(`voice/${language}/crossword/intro.mp3`);
    }
    expect(crosswordVoiceUrl('word-ryba', 'cs')).toBe('voice/cs/crossword/word-ryba.mp3');
    expect(crosswordVoiceUrl('letter-k', 'en')).toBe('voice/en/crossword/letter-k.mp3');
  });

  it('každá věta křížovky jazyka má nahrávku v tom jazyce a žádná není navíc (cs 17, en 14)', () => {
    for (const language of LANGUAGES) {
      expect(crosswordLineIds(language), language).toHaveLength(RECORDINGS_PER_LANGUAGE[language]);
    }
    const expected = LANGUAGES.flatMap((language) =>
      crosswordLineIds(language).map((id) => `public/${crosswordVoiceUrl(id, language)}`),
    ).sort();
    expect(Object.keys(RECORDINGS).sort()).toEqual(expected);
    expect(Object.keys(RECORDINGS)).toHaveLength(31);
  });

  it('každá nahrávka je mono mp3 s nejvýš 64 kb/s a nejvýš 150 KB', () => {
    expect(Object.keys(RECORDINGS).length).toBeGreaterThan(0);
    for (const [path, bytes] of Object.entries(RECORDINGS)) {
      const info = readMp3FrameInfo(bytes);
      expect(info, path).not.toBeNull();
      expect(info?.channels, path).toBe(1);
      expect(info?.bitrateKbps ?? Infinity, path).toBeLessThanOrEqual(MAX_BITRATE_KBPS);
      expect(bytes.byteLength, path).toBeLessThanOrEqual(MAX_RECORDING_BYTES);
    }
  });

  it('věty jednoho jazyka se navzájem liší a společné věty (A, K, T, H, úvod) nejsou kopie z druhého jazyka', () => {
    for (const language of LANGUAGES) {
      const contents = crosswordLineIds(language).map(
        (id) => RECORDINGS[`public/${crosswordVoiceUrl(id, language)}`]?.join(',') ?? id,
      );
      expect(new Set(contents).size, language).toBe(contents.length);
    }
    const shared = crosswordLineIds('cs').filter((id) => crosswordLineIds('en').includes(id));
    expect(shared.length).toBeGreaterThan(0);
    for (const id of shared) {
      const czech = RECORDINGS[`public/${crosswordVoiceUrl(id, 'cs')}`];
      const english = RECORDINGS[`public/${crosswordVoiceUrl(id, 'en')}`];
      expect(english, id).toBeDefined();
      expect(english?.join(','), id).not.toBe(czech?.join(','));
    }
  });

  it('licence.txt uvádí původ nahrávek Křížovky (ElevenLabs) pro každý jazyk', () => {
    expect(licence()).toContain('ElevenLabs');
    for (const language of LANGUAGES) {
      expect(licence()).toContain(`public/voice/${language}/crossword/`);
    }
  });
});

describe('#220 AC1: obrázky slov a dortu', () => {
  it('ve složce pictures/ je obrázek každého slova obou jazyků a dortu, nic navíc', () => {
    expect(Object.keys(PICTURES).sort()).toEqual(
      CROSSWORD_PICTURES.map((picture) => `${picture}.webp`).sort(),
    );
  });

  it('každý obrázek je WebP a malý soubor (nejvýš 40 KiB)', () => {
    expect(Object.keys(PICTURES).length).toBeGreaterThan(0);
    for (const [name, bytes] of Object.entries(PICTURES)) {
      expect(ascii(bytes, 0, 4), name).toBe('RIFF');
      expect(ascii(bytes, 8, 4), name).toBe('WEBP');
      expect(bytes.length, name).toBeLessThanOrEqual(MAX_PICTURE_BYTES);
    }
  });

  it('licence.txt uvádí původ obrázků Křížovky', () => {
    expect(licence()).toContain('src/games/crossword/pictures/');
  });
});

describe('#220 AC1: obrázek dlaždice', () => {
  it('hra má obrázek dlaždice src/games/crossword/tile.webp', () => {
    expect(Object.keys(TILES)).toHaveLength(1);
  });

  it('licence.txt uvádí původ dlaždice Křížovky', () => {
    expect(licence()).toContain('src/games/crossword/tile.webp');
  });
});

describe('#220 AC7: obrázky a nahrávky se stáhnou až po otevření hry', () => {
  it('obrázky slov importuje jen scéna hry, ne meta.ts, menu, seznam her ani vstup stránky', () => {
    const importers = Object.entries(SOURCES)
      .filter(([, text]) => /from '[^']*pictures\/[a-z]+\.webp'/.test(text))
      .map(([path]) => path);
    expect(importers.length, 'obrázky někdo importuje').toBeGreaterThan(0);
    for (const path of importers) {
      expect(path).toMatch(/^src\/games\/crossword\/scenes\//);
    }
  });

  it('meta.ts Křížovky neimportuje nic kromě textů a dlaždice', () => {
    const meta = SOURCES['src/games/crossword/meta.ts'] ?? '';
    const imports = [...meta.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    for (const source of imports) {
      expect(source, source).toMatch(
        /^(\.\.\/\.\.\/shared\/logic\/gameRegistry|\.\/texts\/[a-z]+|\.\/tile\.webp)$/,
      );
    }
  });

  it('nahrávky se nevkládají do kódu (žádný import mp3), hra je načítá podle adresy', () => {
    const embedding = Object.entries(SOURCES)
      .filter(([path]) => path.startsWith('src/games/crossword/'))
      .filter(([, text]) => /from '[^']*\.mp3/.test(text))
      .map(([path]) => path);
    expect(embedding).toEqual([]);
  });
});
