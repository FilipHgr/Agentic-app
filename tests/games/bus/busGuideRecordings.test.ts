/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import {
  GUIDE_LINE_IDS,
  guideVoiceUrl,
  voiceSentences,
} from '../../../src/games/bus/logic/busGuide';
import { busTexts } from '../../../src/games/bus/texts/busTexts';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { readMp3FrameInfo } from '../../../tools/voice/mp3Header';
import {
  MANIFEST_PATH,
  gameGuideSection,
  importGameGuideVoice,
  voiceFingerprint,
} from '../../../tools/voice/voiceCore';
import type { VoiceConfig, VoiceFiles } from '../../../tools/voice/voiceCore';
import fingerprintsJson from '../../../tools/voice/fingerprints.json?raw';
import licenceText from '../../../public/licence.txt?raw';
import voiceConfigJson from '../../../tools/voice/voice.config.json?raw';

/**
 * Testy k #207 AC3 a AC5: nahrávky průvodce nastavením Autobusu existují
 * pro každý jazyk ze seznamu v `public/voice/<jazyk>/bus/guide/<věta>.mp3`
 * a splňují limity nahrávek průvodce z #50 (mono, nejvýš 64 kb/s
 * a 150 KB), jejich otisky v oddílu `guide:bus` sedí na text a hlas
 * jazyka a nástroj `npm run voice:bus-guide` je uloží jen celé a v pořádku.
 */

const VOICES = JSON.parse(voiceConfigJson) as Record<string, VoiceConfig>;
const FINGERPRINTS = JSON.parse(fingerprintsJson) as Record<string, unknown>;
const BUS_SECTION = FINGERPRINTS[gameGuideSection('bus')] as
  Record<string, Record<string, string>> | undefined;

const MAX_BITRATE_KBPS = 64;
const MAX_RECORDING_BYTES = 150 * 1024;

const RECORDINGS: Record<string, Uint8Array> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('../../../public/voice/*/bus/**/*.mp3', {
      query: '?inline',
      import: 'default',
      eager: true,
    }),
  ).map(([path, dataUrl]) => [path.replace('../../../', ''), bytesOfDataUrl(dataUrl)]),
);

function bytesOfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

describe('#207 AC3: nahrávky průvodce Autobusu', () => {
  it('každá věta průvodce má v každém jazyce ze seznamu nahrávku a žádná není navíc', () => {
    const expected = LANGUAGES.flatMap((language) =>
      GUIDE_LINE_IDS.map((id) => `public/${guideVoiceUrl(id, language)}`),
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

  it('nahrávka žádné věty v jiném jazyce není kopie české', () => {
    for (const language of LANGUAGES.filter((code) => code !== 'cs')) {
      for (const id of GUIDE_LINE_IDS) {
        const czech = RECORDINGS[`public/${guideVoiceUrl(id, 'cs')}`];
        const other = RECORDINGS[`public/${guideVoiceUrl(id, language)}`];
        expect(other, `${language} ${id}`).toBeDefined();
        expect(other?.join(','), `${language} ${id}`).not.toBe(czech?.join(','));
      }
    }
  });
});

describe('#207 AC3: otisky nahrávek jsou v oddílu guide:bus', () => {
  it('každý jazyk ze seznamu má v oddílu guide:bus právě věty průvodce', () => {
    expect(BUS_SECTION).toBeDefined();
    for (const language of LANGUAGES) {
      expect(Object.keys(BUS_SECTION?.[language] ?? {}).sort(), language).toEqual(
        [...GUIDE_LINE_IDS].sort(),
      );
    }
  });

  it('otisk každé věty sedí na mluvený text v textech hry a na hlas jazyka z konfigurace', async () => {
    for (const language of LANGUAGES) {
      const config = VOICES[language];
      expect(config, language).toBeDefined();
      for (const sentence of voiceSentences(busTexts(language))) {
        expect(BUS_SECTION?.[language]?.[sentence.id], `${language} ${sentence.id}`).toBe(
          await voiceFingerprint(sentence.text, config as VoiceConfig),
        );
      }
    }
  });

  it('otisky Počítání v oddílech jazyků zůstaly jen s větami Počítání', () => {
    for (const language of LANGUAGES) {
      const section = FINGERPRINTS[language] as Record<string, string> | undefined;
      expect(Object.keys(section ?? {}).sort(), language).toEqual(
        ['answerInput', 'maxNumber', 'operations', 'summary'].sort(),
      );
    }
  });
});

describe('#207 AC3: seznam zdrojů uvádí hlas nahrávek Autobusu', () => {
  const paragraphs = licenceText.split(/\n\s*\n/).map((part) => part.replace(/\s+/g, ' '));

  it('každá složka nahrávek má v licence.txt odstavec se službou, ID hlasu a modelem', () => {
    for (const language of LANGUAGES) {
      const path = `public/voice/${language}/bus/guide/`;
      const found = paragraphs.filter((paragraph) => paragraph.includes(path));
      expect(found, path).toHaveLength(1);
      expect(found[0], path).toContain('ElevenLabs');
      expect(found[0], path).toContain(VOICES[language]?.voiceId ?? '?');
      expect(found[0], path).toContain(VOICES[language]?.modelId ?? '?');
    }
  });
});

/** Soubory v paměti pro nástroj nahrávek. */
function memoryFiles(initial: Record<string, Uint8Array> = {}): VoiceFiles & {
  readonly data: Map<string, Uint8Array>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    readFile: (path) => Promise.resolve(data.get(path) ?? null),
    writeFile: (path, bytes) => {
      data.set(path, bytes);
      return Promise.resolve();
    },
    deleteFile: (path) => {
      data.delete(path);
      return Promise.resolve();
    },
    listFiles: (dir) =>
      Promise.resolve(
        [...data.keys()]
          .filter((path) => path.startsWith(`${dir}/`))
          .map((path) => path.slice(dir.length + 1))
          .filter((name) => !name.includes('/')),
      ),
  };
}

describe('#207 AC3: nástroj npm run voice:bus-guide', () => {
  const czech = 'cs' as Language;
  const sentences = voiceSentences(busTexts(czech));
  const recording = (id: string): Uint8Array => {
    const bytes = RECORDINGS[`public/${guideVoiceUrl(id as never, czech)}`];
    expect(bytes, id).toBeDefined();
    return bytes ?? new Uint8Array();
  };
  const otherSections = { cs: { summary: 'otisk-pocitani' }, 'character:rudy': { cs: {} } };

  it('uloží nahrávky do public/voice/<jazyk>/bus/guide/ a otisky jen do oddílu guide:bus', async () => {
    const files = memoryFiles({
      [MANIFEST_PATH]: new TextEncoder().encode(JSON.stringify(otherSections)),
    });
    const result = await importGameGuideVoice({
      game: 'bus',
      language: czech,
      sentences,
      voices: VOICES,
      source: (sentence) => Promise.resolve(recording(sentence.id)),
      files,
      log: () => {},
    });
    expect(result.ok).toBe(true);
    for (const id of GUIDE_LINE_IDS) {
      expect(files.data.get(`public/voice/cs/bus/guide/${id}.mp3`), id).toEqual(recording(id));
    }
    const manifest = JSON.parse(new TextDecoder().decode(files.data.get(MANIFEST_PATH))) as Record<
      string,
      unknown
    >;
    expect(manifest['cs']).toEqual(otherSections.cs);
    expect(manifest['character:rudy']).toEqual(otherSections['character:rudy']);
    expect(manifest['guide:bus']).toEqual({ cs: BUS_SECTION?.['cs'] });
  });

  it('smaže nahrávky vět, které už v průvodci nejsou, jen v zadaném jazyce', async () => {
    const files = memoryFiles({
      'public/voice/cs/bus/guide/operations.mp3': recording('summary'),
      'public/voice/en/bus/guide/operations.mp3': recording('summary'),
      'public/voice/cs/counting/guide/operations.mp3': recording('summary'),
    });
    const result = await importGameGuideVoice({
      game: 'bus',
      language: czech,
      sentences,
      voices: VOICES,
      source: (sentence) => Promise.resolve(recording(sentence.id)),
      files,
      log: () => {},
    });
    expect(result.ok).toBe(true);
    expect(result.deleted).toEqual(['operations']);
    expect(files.data.has('public/voice/cs/bus/guide/operations.mp3')).toBe(false);
    expect(files.data.has('public/voice/en/bus/guide/operations.mp3')).toBe(true);
    expect(files.data.has('public/voice/cs/counting/guide/operations.mp3')).toBe(true);
    for (const id of GUIDE_LINE_IDS) {
      expect(files.data.has(`public/voice/cs/bus/guide/${id}.mp3`), id).toBe(true);
    }
  });

  it('s chybějící nebo nepovolenou nahrávkou nic nezmění', async () => {
    for (const broken of [null, new TextEncoder().encode('{"error":"nope"}')]) {
      const files = memoryFiles();
      const result = await importGameGuideVoice({
        game: 'bus',
        language: czech,
        sentences,
        voices: VOICES,
        source: (sentence) =>
          Promise.resolve(sentence.id === 'summary' ? broken : recording(sentence.id)),
        files,
        log: () => {},
      });
      expect(result.ok).toBe(false);
      expect(files.data.size).toBe(0);
    }
  });

  it('jazyk bez hlasu v konfiguraci nic neuloží', async () => {
    const files = memoryFiles();
    const result = await importGameGuideVoice({
      game: 'bus',
      language: 'xx',
      sentences,
      voices: VOICES,
      source: (sentence) => Promise.resolve(recording(sentence.id)),
      files,
      log: () => {},
    });
    expect(result.ok).toBe(false);
    expect(files.data.size).toBe(0);
  });
});
