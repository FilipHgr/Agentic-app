/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest';

import { GAMES, GAME_METAS } from '../../../src/gameList';
import { LETTERS } from '../../../src/games/letters/logic/letterSet';
import type { Letter } from '../../../src/games/letters/logic/letterSet';
import {
  LETTERS_LINE_IDS,
  letterLine,
  spokenLine,
} from '../../../src/games/letters/logic/lettersLines';
import { LETTERS_META } from '../../../src/games/letters/meta';
import { lettersTexts } from '../../../src/games/letters/texts/lettersTexts';
import { createMenu } from '../../../src/menu/logic/menu';
import { menuText } from '../../../src/menu/logic/menuTexts';
import { isGameUnlocked } from '../../../src/shared/logic/gameAccess';
import { GAME_CATEGORIES, findGame } from '../../../src/shared/logic/gameRegistry';
import type { GameEntry } from '../../../src/shared/logic/gameRegistry';
import { chooseSubscriptionSource } from '../../../src/shared/logic/subscriptionSource';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { IPAD_WINDOWS, freeAreaOf, viewportOf } from '../../shared/viewportFixtures';
import { dictionariesByLanguage, leavesOf } from '../../shared/textChecks';

/**
 * Testy k #214 AC6 (a AC1 pro texty hlasu): hra „Písmenka“ (cs) / „Letter
 * Hunt“ (en; místo „Find the Letter“ ze zadání, které se nevejde na
 * dlaždici v úzkých oknech, rozhodnutí Claude) v nové třetí kategorii „Písmena“ / „Letters“ se
 * symbolem „A B“ bez emoji podoby. Je to jediná hra kategorie, v „Vše“
 * je poslední (za Ježkem). Ťuknutí na dlaždici hru stáhne a spustí.
 * Hlas říká název písmene a klíčové slovo („M jako myš“, „em as in
 * moon“), anglicky název písmene („bee“, Z je „zed“).
 *
 * Obrázek dlaždice (512 px, nejvýš 8 192 B, původ v `public/licence.txt`)
 * hlídají pro každou hru společné testy menu (`tileImageFiles.test.ts`)
 * a `lettersAssets.test.ts`. Scéna potřebuje Phaser a prohlížeč, v testu
 * ji nahradí prázdná třída.
 */

vi.mock('../../../src/games/letters/scenes/LettersScene', () => ({
  LettersScene: class {},
}));

const LETTERS_ID = 'letters';
const LETTERS_CATEGORY = 'letters';

const LETTERS_FILES = dictionariesByLanguage(
  import.meta.glob('../../../src/games/letters/texts/*.ts', { eager: true }),
);

function menuIn(
  language: 'cs' | 'en',
  start: (game: GameEntry, loaded: unknown) => void = () => undefined,
) {
  return createMenu({
    games: GAMES,
    categories: GAME_CATEGORIES,
    translate: (key) => menuText(key, language) ?? key,
    start,
    feedback: () => undefined,
  });
}

/** Text bez interpunkce a velkých písmen, aby test nehlídal tečku na konci. */
function plain(text: string): string {
  return text
    .toLocaleLowerCase()
    .replace(/[.!?,„“"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('#214 AC6: v menu je dlaždice Písmenek v nové kategorii Písmena', () => {
  it('seznam her obsahuje Písmenka za Ježkem (za nimi Křížovka, #220) a ostatní hry zůstávají', () => {
    expect(GAMES.map((game) => game.id)).toEqual([
      'counting',
      'coloring',
      'compare',
      'bus',
      'hedgehog',
      LETTERS_ID,
      'crossword',
    ]);
    expect(GAME_METAS).toContain(LETTERS_META);
  });

  it('dlaždice se jmenuje česky „Písmenka“ a anglicky „Letter Hunt“', () => {
    expect(lettersTexts('cs').title).toBe('Písmenka');
    expect(lettersTexts('en').title).toBe('Letter Hunt');
    expect(menuText('games.letters.title', 'cs')).toBe('Písmenka');
    expect(menuText('games.letters.title', 'en')).toBe('Letter Hunt');
  });

  it('kategorie Písmena / Letters je třetí, za Matematikou a Tvořením, se symbolem „A B“', () => {
    expect(GAME_CATEGORIES.map((category) => category.id)).toEqual([
      'math',
      'create',
      LETTERS_CATEGORY,
    ]);
    const letters = GAME_CATEGORIES.find((category) => category.id === LETTERS_CATEGORY);
    expect(letters?.symbol).toBe('A B');
    expect(menuText(letters?.titleKey ?? '', 'cs')).toBe('Písmena');
    expect(menuText(letters?.titleKey ?? '', 'en')).toBe('Letters');
  });

  it('symbol kategorie ani dlaždice nemá emoji podobu', () => {
    const letters = GAME_CATEGORIES.find((category) => category.id === LETTERS_CATEGORY);
    for (const symbol of [letters?.symbol ?? '', LETTERS_META.symbol]) {
      expect(symbol.trim(), 'symbol není prázdný').not.toBe('');
      expect(symbol, symbol).not.toContain('️');
      expect(/\p{Extended_Pictographic}/u.test(symbol), symbol).toBe(false);
    }
  });

  it('dítě v menu vidí kategorii Písmena a po ťuknutí na ni Písmenka jako první dlaždici (vedle Křížovka, #220)', () => {
    const menu = menuIn('cs');
    expect(menu.categories().map((category) => category.title)).toContain('Písmena');
    menu.tapCategory(LETTERS_CATEGORY);
    expect(menu.tiles().map((tile) => tile.gameId)).toEqual([LETTERS_ID, 'crossword']);
    expect(menu.tiles()[0]?.title).toBe('Písmenka');
  });

  it('v kategorii „Vše“ je dlaždice Písmenek za Ježkem a před Křížovkou (#220)', () => {
    const tiles = menuIn('cs')
      .tiles()
      .map((tile) => tile.gameId);
    expect(tiles.at(-1)).toBe('crossword');
    expect(tiles.at(-2)).toBe(LETTERS_ID);
    expect(tiles.at(-3)).toBe('hedgehog');
  });

  it('dlaždice má vlastní obrázek, jiný než ostatní hry', () => {
    const game = findGame(GAMES, LETTERS_ID);
    expect(game?.categoryId).toBe(LETTERS_CATEGORY);
    expect(typeof game?.tile).toBe('string');
    expect(game?.tile).not.toBe('');
    const otherTiles = GAMES.filter((other) => other.id !== LETTERS_ID).map((other) => other.tile);
    expect(otherTiles).not.toContain(game?.tile);
  });

  it('ťuknutí na dlaždici stáhne hru a spustí ji se scénami', async () => {
    const start = vi.fn();
    const menu = menuIn('cs', start);
    menu.tapTile(LETTERS_ID);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    const [game, loaded] = start.mock.calls[0] as [GameEntry, unknown];
    expect(game.id).toBe(LETTERS_ID);
    const scenes = (loaded as { scenes?: unknown }).scenes;
    expect(Array.isArray(scenes) && scenes.length > 0).toBe(true);
  });

  it('vstup hry chce plochu přes celé okno, i na iPadu', async () => {
    const letters = await import('../../../src/games/letters');
    expect(letters.gameAreaFit).toBe('fullWindow');
    for (const window of IPAD_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), letters.gameAreaFit);
      const free = freeAreaOf(window);
      expect(area.width * area.scale, window.name).toBeCloseTo(free.right - free.left, 0);
    }
  });

  it('Písmenka jsou zdarma a odemčená (#212)', () => {
    const game = findGame(GAMES, LETTERS_ID);
    expect(game?.access).toBe('free');
    if (game !== undefined) {
      expect(isGameUnlocked(game, chooseSubscriptionSource())).toBe(true);
    }
  });
});

/** Klíčová slova z issue #214 (otevřená otázka 4). */
const CZECH_WORDS: Readonly<Record<Letter, string>> = {
  A: 'ananas',
  B: 'balón',
  C: 'citron',
  D: 'dům',
  E: 'ementál',
  F: 'fazole',
  G: 'gorila',
  H: 'hrad',
  I: 'iglú',
  J: 'jablko',
  K: 'kočka',
  L: 'lev',
  M: 'myš',
  N: 'nos',
  O: 'okno',
  P: 'pes',
  R: 'ryba',
  S: 'slunce',
  T: 'traktor',
  U: 'ucho',
  V: 'vlak',
  Z: 'zebra',
};

const ENGLISH_WORDS: Readonly<Record<Letter, string>> = {
  A: 'apple',
  B: 'ball',
  C: 'cat',
  D: 'dog',
  E: 'egg',
  F: 'fish',
  G: 'goat',
  H: 'hat',
  I: 'igloo',
  J: 'jam',
  K: 'kite',
  L: 'lion',
  M: 'moon',
  N: 'nest',
  O: 'octopus',
  P: 'pig',
  R: 'rabbit',
  S: 'sun',
  T: 'tree',
  U: 'umbrella',
  V: 'van',
  Z: 'zebra',
};

describe('#214 AC1, AC4, AC6: co hlas říká', () => {
  it('hlas má úvodní větu a jednu větu pro každé písmeno sady, nic navíc', () => {
    expect([...LETTERS_LINE_IDS].sort()).toEqual(
      ['intro', ...LETTERS.map((letter) => `letter-${letter.toLowerCase()}`)].sort(),
    );
    for (const letter of LETTERS) {
      expect(LETTERS_LINE_IDS).toContain(letterLine(letter));
    }
  });

  it('česky „M jako myš“ a „B jako balón“, anglicky „em as in moon“', () => {
    expect(plain(spokenLine(letterLine('M'), 'cs'))).toBe('m jako myš');
    expect(plain(spokenLine(letterLine('B'), 'cs'))).toBe('b jako balón');
    expect(plain(spokenLine(letterLine('M'), 'en'))).toBe('em as in moon');
  });

  it('česky každé písmeno „<písmeno> jako <slovo>“ s klíčovým slovem ze zadání', () => {
    for (const letter of LETTERS) {
      expect(plain(spokenLine(letterLine(letter), 'cs')), letter).toBe(
        `${letter.toLowerCase()} jako ${CZECH_WORDS[letter]}`,
      );
    }
  });

  it('anglicky každé písmeno „<název> as in <slovo>“ s anglickým klíčovým slovem ze zadání', () => {
    for (const letter of LETTERS) {
      const line = plain(spokenLine(letterLine(letter), 'en'));
      expect(line, letter).toMatch(new RegExp(`^[a-z]+ as in ${ENGLISH_WORDS[letter]}$`));
    }
  });

  it('anglicky říká název písmene: B je „bee“, Z je „zed“', () => {
    expect(plain(spokenLine(letterLine('B'), 'en'))).toBe('bee as in ball');
    expect(plain(spokenLine(letterLine('Z'), 'en'))).toBe('zed as in zebra');
  });

  it('klíčové slovo každého písmene začíná tímto písmenem, česky i anglicky', () => {
    for (const letter of LETTERS) {
      expect(CZECH_WORDS[letter].startsWith(letter.toLowerCase()), letter).toBe(true);
      expect(ENGLISH_WORDS[letter].startsWith(letter.toLowerCase()), letter).toBe(true);
    }
  });

  it('úvodní věta česky vyzve k poslechu a ťuknutí na písmeno, anglicky není prázdná ani česká', () => {
    expect(plain(spokenLine('intro', 'cs'))).toBe('poslouchej a ťukni na písmeno které slyšíš');
    expect(spokenLine('intro', 'en').trim()).not.toBe('');
    expect(spokenLine('intro', 'en')).not.toBe(spokenLine('intro', 'cs'));
  });

  it('žádná věta není v žádném jazyce prázdná', () => {
    for (const language of LANGUAGES) {
      for (const id of LETTERS_LINE_IDS) {
        expect(spokenLine(id, language).trim(), `${language} ${id}`).not.toBe('');
      }
    }
  });
});

describe('#214 AC6: texty hry jsou v češtině i angličtině', () => {
  it('Písmenka mají soubor textů pro češtinu i angličtinu se stejnými klíči a nic není prázdné', () => {
    expect(Object.keys(LETTERS_FILES).sort()).toEqual(['cs', 'en']);
    const keys = Object.values(LETTERS_FILES).map((texts) => [...leavesOf(texts).keys()].sort());
    expect(keys[0]).toEqual(keys[1]);
    for (const [language, texts] of Object.entries(LETTERS_FILES)) {
      for (const [key, value] of leavesOf(texts)) {
        expect(String(value).trim(), `${language}: ${key}`).not.toBe('');
      }
    }
  });
});
