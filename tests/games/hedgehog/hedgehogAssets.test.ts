/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import licenceText from '../../../public/licence.txt?raw';
import {
  HEDGEHOG_LINE_IDS,
  hedgehogVoiceUrl,
} from '../../../src/games/hedgehog/logic/hedgehogLines';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { readMp3FrameInfo } from '../../../tools/voice/mp3Header';

/**
 * Testy k #213 AC1, AC2 (hlas v jazyce profilu) a AC7 (obrázky až po
 * otevření hry). Nahrávky ježka jsou pro každý jazyk ze seznamu
 * v `public/voice/<jazyk>/hedgehog/<věta>.mp3`: přání 1–5, čísla 1–5,
 * a „Mňam, děkuju!“; mono mp3 jako ostatní hlasy
 * (nejvýš 64 kb/s). Původ hlasu je v `public/licence.txt`. Obrázky hry
 * importuje jen scéna hry, takže se nestáhnou s menu.
 */

const MAX_BITRATE_KBPS = 64;
const MAX_RECORDING_BYTES = 150 * 1024;

const RECORDINGS: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../public/voice/*/hedgehog/**/*.mp3', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [path.replace('../../../', ''), bytesOfDataUrl(dataUrl)]),
);

const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../src/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, text]) => [path.replace('../../../', ''), text]),
);

function bytesOfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

describe('#213 AC1, AC2: nahrávky hlasu ježka', () => {
  it('každá věta má v každém jazyce nahrávku ve složce hry a žádná není navíc', () => {
    for (const language of LANGUAGES) {
      expect(hedgehogVoiceUrl('wish-3', language)).toBe(`voice/${language}/hedgehog/wish-3.mp3`);
    }
    const expected = LANGUAGES.flatMap((language) =>
      HEDGEHOG_LINE_IDS.map((id) => `public/${hedgehogVoiceUrl(id, language)}`),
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
    for (const id of HEDGEHOG_LINE_IDS) {
      const czech = RECORDINGS[`public/${hedgehogVoiceUrl(id, 'cs')}`];
      const english = RECORDINGS[`public/${hedgehogVoiceUrl(id, 'en')}`];
      expect(english, id).toBeDefined();
      expect(english?.join(','), id).not.toBe(czech?.join(','));
    }
    for (const language of LANGUAGES) {
      const contents = HEDGEHOG_LINE_IDS.map(
        (id) => RECORDINGS[`public/${hedgehogVoiceUrl(id, language)}`]?.join(',') ?? id,
      );
      expect(new Set(contents).size, language).toBe(HEDGEHOG_LINE_IDS.length);
    }
  });

  it('licence.txt uvádí původ nahrávek ježka (ElevenLabs) pro každý jazyk', () => {
    const licence = licenceText.replace(/\s+/g, ' ');
    expect(licence).toContain('ElevenLabs');
    for (const language of LANGUAGES) {
      expect(licence).toContain(`public/voice/${language}/hedgehog/`);
    }
  });
});

describe('#213 AC1, AC7: obrázky Ježka', () => {
  it('licence.txt uvádí původ obrázků hry a dlaždice', () => {
    const licence = licenceText.replace(/\s+/g, ' ');
    expect(licence).toContain('src/games/hedgehog/images/');
    expect(licence).toContain('src/games/hedgehog/tile.webp');
  });

  it('obrázky hry importují jen scény hry, ne meta.ts, logika, menu ani vstup stránky', () => {
    const importers = Object.entries(SOURCES)
      .filter(([, text]) =>
        /from '[^']*hedgehog\/images\/[^']+'|from '[^']*images\/[^']+\.webp'/.test(text),
      )
      .filter(([path]) => path.startsWith('src/games/hedgehog/') || !path.startsWith('src/games/'))
      .map(([path]) => path);
    expect(importers.length, 'nějaký soubor obrázky ježka načítá').toBeGreaterThan(0);
    for (const path of importers) {
      expect(path).toMatch(/^src\/games\/hedgehog\/scenes\//);
    }
  });
});
