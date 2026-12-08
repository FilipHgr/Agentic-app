/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import licenceText from '../../../public/licence.txt?raw';
import { LETTERS_LINE_IDS, lettersVoiceUrl } from '../../../src/games/letters/logic/lettersLines';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { readMp3FrameInfo } from '../../../tools/voice/mp3Header';

/**
 * Testy k #214 AC1, AC4 a AC6 (hlas česky i anglicky, dlaždice
 * z ElevenLabs). Nahrávky Písmenek jsou pro každý jazyk ze seznamu
 * v `public/voice/<jazyk>/letters/<věta>.mp3`: `letter-<písmeno malým>`
 * pro 22 písmen sady a `intro` (úvodní věta); mono mp3 jako ostatní
 * hlasy (nejvýš 64 kb/s). Původ hlasu i dlaždice je v `public/licence.txt`.
 * Velikost a rozměr dlaždice hlídá pro každou hru `tileImageFiles.test.ts`.
 */

const MAX_BITRATE_KBPS = 64;
const MAX_RECORDING_BYTES = 150 * 1024;

const RECORDINGS: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../public/voice/*/letters/**/*.mp3', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [path.replace('../../../', ''), bytesOfDataUrl(dataUrl)]),
);

const TILES = import.meta.glob('../../../src/games/letters/tile.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

function bytesOfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

describe('#214 AC1, AC4, AC6: nahrávky hlasu Písmenek', () => {
  it('nahrávky jsou v public/voice/<jazyk>/letters/<věta>.mp3', () => {
    for (const language of LANGUAGES) {
      expect(lettersVoiceUrl('letter-m', language)).toBe(`voice/${language}/letters/letter-m.mp3`);
      expect(lettersVoiceUrl('intro', language)).toBe(`voice/${language}/letters/intro.mp3`);
    }
  });

  it('každá věta (22 písmen a úvodní věta) má v každém jazyce nahrávku a žádná není navíc', () => {
    expect(LETTERS_LINE_IDS).toHaveLength(23);
    const expected = LANGUAGES.flatMap((language) =>
      LETTERS_LINE_IDS.map((id) => `public/${lettersVoiceUrl(id, language)}`),
    ).sort();
    expect(Object.keys(RECORDINGS).sort()).toEqual(expected);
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

  it('anglická nahrávka žádné věty není kopie české a věty se navzájem liší', () => {
    for (const id of LETTERS_LINE_IDS) {
      const czech = RECORDINGS[`public/${lettersVoiceUrl(id, 'cs')}`];
      const english = RECORDINGS[`public/${lettersVoiceUrl(id, 'en')}`];
      expect(english, id).toBeDefined();
      expect(english?.join(','), id).not.toBe(czech?.join(','));
    }
    for (const language of LANGUAGES) {
      const contents = LETTERS_LINE_IDS.map(
        (id) => RECORDINGS[`public/${lettersVoiceUrl(id, language)}`]?.join(',') ?? id,
      );
      expect(new Set(contents).size, language).toBe(LETTERS_LINE_IDS.length);
    }
  });

  it('licence.txt uvádí původ nahrávek Písmenek (ElevenLabs) pro každý jazyk', () => {
    const licence = licenceText.replace(/\s+/g, ' ');
    expect(licence).toContain('ElevenLabs');
    for (const language of LANGUAGES) {
      expect(licence).toContain(`public/voice/${language}/letters/`);
    }
  });
});

describe('#214 AC6: obrázek dlaždice', () => {
  it('hra má obrázek dlaždice src/games/letters/tile.webp', () => {
    expect(Object.keys(TILES)).toHaveLength(1);
  });

  it('licence.txt uvádí původ dlaždice Písmenek', () => {
    const licence = licenceText.replace(/\s+/g, ' ');
    expect(licence).toContain('src/games/letters/tile.webp');
  });
});
