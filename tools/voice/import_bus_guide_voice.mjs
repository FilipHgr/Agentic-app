/* global console, process */
/**
 * Uloží nahrávky vět průvodce nastavením Autobusu v jednom jazyce (#207)
 * a zapíše jejich otisky do oddílu `guide:bus` v tools/voice/fingerprints.json.
 * Nahrávky vytvoří Claude přes napojení ElevenLabs hlasem průvodce jazyka
 * (oddíl jazyka ve voice.config.json, stejný jako u Počítání), stáhne je
 * nástrojem fetch-voice.mjs a převede na mono 44,1 kHz 64 kb/s. Server
 * ElevenLabs skript nevolá. Počítání dál vytváří `npm run voice -- <jazyk>`.
 *
 * Spuštění (např. pro češtinu):
 *   npm run voice:bus-guide -- cs <složka s nahrávkami>
 * Ve složce je pro každou větu soubor `<id>.mp3` (maxNumber.mp3,
 * answerInput.mp3, summary.mp3). Věty jsou v textech Autobusu pod klíčem
 * `guideLines` (src/games/bus/texts/<jazyk>.ts), mluvený text sestaví
 * `voiceSentences` z src/games/bus/logic/busGuide.ts. Nahrávky vět, které
 * už v průvodci nejsou, skript ze složky public/voice/<jazyk>/bus/guide/ smaže.
 *
 * Jádro je ve voiceCore.ts (TypeScript), proto ho načte Vite jako make_voice.mjs.
 */
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createServer } from 'vite';

const CONFIG_PATH = 'tools/voice/voice.config.json';
const GAME = 'bus';

const diskFiles = {
  async readFile(path) {
    try {
      return new Uint8Array(await readFile(path));
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  },
  async writeFile(path, data) {
    await mkdir(dirname(path), { recursive: true });
    const temporary = `${path}.tmp`;
    await writeFile(temporary, data);
    await rename(temporary, path);
  },
  async deleteFile(path) {
    await rm(path, { force: true });
  },
  async listFiles(dir) {
    try {
      return await readdir(dir);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  },
};

async function main() {
  const [language, sourceDir, ...rest] = process.argv.slice(2);
  if (language === undefined || sourceDir === undefined || rest.length > 0) {
    console.error('Použití: npm run voice:bus-guide -- <jazyk> <složka s nahrávkami>');
    process.exitCode = 1;
    return;
  }
  const voices = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });
  try {
    const core = await vite.ssrLoadModule('/tools/voice/voiceCore.ts');
    const dir = core.GAME_GUIDE_TEXTS_DIRS[GAME];
    const textFiles = await diskFiles.listFiles(dir);
    let sentences = [];
    if (/^[a-z]+$/.test(language) && textFiles.includes(`${language}.ts`)) {
      const texts = await vite.ssrLoadModule(`/${dir}/${language}.ts`);
      const guide = await vite.ssrLoadModule('/src/games/bus/logic/busGuide.ts');
      sentences = guide.voiceSentences(texts.default);
    }
    // Nejdřív se načtou všechny nahrávky, aby zápis do stejné složky nic nepřepsal napůl.
    const sources = new Map();
    for (const sentence of sentences) {
      sources.set(sentence.id, await diskFiles.readFile(join(sourceDir, `${sentence.id}.mp3`)));
    }
    const result = await core.importGameGuideVoice({
      game: GAME,
      language,
      sentences,
      voices,
      source: async (sentence) => sources.get(sentence.id) ?? null,
      files: diskFiles,
      log: (line) => console.log(line),
    });
    process.exitCode = result.ok ? 0 : 1;
  } finally {
    await vite.close();
  }
}

main().catch((error) => {
  console.error(`Skript na nahrávky průvodce Autobusu skončil chybou: ${String(error)}`);
  process.exitCode = 1;
});
