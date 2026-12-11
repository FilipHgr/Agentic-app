/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest';

import { GAMES, GAME_METAS } from '../../../src/gameList';
import {
  crosswordLineIds,
  letterLine,
  puzzleLineIds,
  spokenLine,
  wordLine,
} from '../../../src/games/crossword/logic/crosswordLines';
import {
  crosswordFor,
  crosswordsFor,
  languageLetters,
  puzzleLetters,
} from '../../../src/games/crossword/logic/crosswordPuzzle';
import type { CrosswordLetter } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { CROSSWORD_META } from '../../../src/games/crossword/meta';
import { crosswordTexts } from '../../../src/games/crossword/texts/crosswordTexts';
import { createMenu } from '../../../src/menu/logic/menu';
import { menuText } from '../../../src/menu/logic/menuTexts';
import { isGameUnlocked } from '../../../src/shared/logic/gameAccess';
import { findGame } from '../../../src/shared/logic/gameRegistry';
import type { GameEntry } from '../../../src/shared/logic/gameRegistry';
import { GAME_CATEGORIES } from '../../../src/shared/logic/gameRegistry';
import { chooseSubscriptionSource } from '../../../src/shared/logic/subscriptionSource';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { dictionariesByLanguage, leavesOf } from '../../shared/textChecks';

/**
 * Testy k #220 AC1 (dlaždice v menu) a AC3, AC6 (co hlas říká).
 *
 * Hra „Křížovka“ (cs) / „Crossword“ (en) je v kategorii „Písmena“ /
 * „Letters“ vedle Písmenek (za nimi). Ťuknutí na dlaždici hru stáhne
 * a spustí. Obrázek dlaždice (512 px, nejvýš 8 192 B) hlídá pro každou hru
 * `tests/menu/tileImageFiles.test.ts`, původ `crosswordAssets.test.ts`.
 * Scéna potřebuje Phaser a prohlížeč, v testu ji nahradí prázdná třída.
 *
 * Hlas (rozhodnutí v issue): diktát říká název písmene („ká“,
 * „ypsilon“; anglicky „kay“), ne hlásku, bez slova „písmeno“ (#226). Každé písmeno a slovo
 * křížovky jazyka, tajenka i úvodní věta má větu (cs 17, en 14).
 * Na ploše nejsou texty jazyka: hra má v textech jen název a věty hlasu.
 */

vi.mock('../../../src/games/crossword/scenes/CrosswordScene', () => ({
  CrosswordScene: class {},
}));

const CROSSWORD_ID = 'crossword';
const LETTERS_CATEGORY = 'letters';

const CROSSWORD_FILES = dictionariesByLanguage(
  import.meta.glob('../../../src/games/crossword/texts/*.ts', { eager: true }),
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

describe('#220 AC1: v menu je dlaždice Křížovky v kategorii Písmena vedle Písmenek', () => {
  it('seznam her má Křížovku hned za Písmenky a ostatní hry zůstávají', () => {
    expect(GAMES.map((game) => game.id)).toEqual([
      'counting',
      'coloring',
      'compare',
      'bus',
      'hedgehog',
      'letters',
      CROSSWORD_ID,
    ]);
    expect(GAME_METAS).toContain(CROSSWORD_META);
  });

  it('dlaždice se jmenuje česky „Křížovka“ a anglicky „Crossword“', () => {
    expect(crosswordTexts('cs').title).toBe('Křížovka');
    expect(crosswordTexts('en').title).toBe('Crossword');
    expect(menuText('games.crossword.title', 'cs')).toBe('Křížovka');
    expect(menuText('games.crossword.title', 'en')).toBe('Crossword');
  });

  it('po ťuknutí na kategorii Písmena / Letters jsou v mřížce Písmenka a vedle nich Křížovka', () => {
    for (const [language, title] of [
      ['cs', 'Křížovka'],
      ['en', 'Crossword'],
    ] as const) {
      const menu = menuIn(language);
      menu.tapCategory(LETTERS_CATEGORY);
      expect(
        menu.tiles().map((tile) => tile.gameId),
        language,
      ).toEqual(['letters', CROSSWORD_ID]);
      expect(menu.tiles()[1]?.title, language).toBe(title);
    }
    expect(findGame(GAMES, CROSSWORD_ID)?.categoryId).toBe(LETTERS_CATEGORY);
  });

  it('dlaždice má vlastní obrázek, jiný než ostatní hry', () => {
    const game = findGame(GAMES, CROSSWORD_ID);
    expect(typeof game?.tile).toBe('string');
    expect(game?.tile).not.toBe('');
    const otherTiles = GAMES.filter((other) => other.id !== CROSSWORD_ID).map(
      (other) => other.tile,
    );
    expect(otherTiles).not.toContain(game?.tile);
  });

  it('symbol dlaždice nemá emoji podobu', () => {
    const symbol = CROSSWORD_META.symbol;
    expect(symbol.trim()).not.toBe('');
    expect(symbol).not.toContain('️');
    expect(/\p{Extended_Pictographic}/u.test(symbol)).toBe(false);
  });

  it('ťuknutí na dlaždici stáhne hru a spustí ji se scénami', async () => {
    const start = vi.fn();
    const menu = menuIn('cs', start);
    menu.tapTile(CROSSWORD_ID);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    const [game, loaded] = start.mock.calls[0] as [GameEntry, unknown];
    expect(game.id).toBe(CROSSWORD_ID);
    const scenes = (loaded as { scenes?: unknown }).scenes;
    expect(Array.isArray(scenes) && scenes.length > 0).toBe(true);
  });

  it('Křížovka je zdarma a odemčená, bez klíčů a zámků (#212)', () => {
    const game = findGame(GAMES, CROSSWORD_ID);
    expect(game?.access).toBe('free');
    if (game !== undefined) {
      expect(isGameUnlocked(game, chooseSubscriptionSource())).toBe(true);
    }
  });
});

describe('#220 AC1: texty hry', () => {
  it('Křížovka má texty v češtině i angličtině se stejnými klíči a nic není prázdné', () => {
    expect(Object.keys(CROSSWORD_FILES).sort()).toEqual(['cs', 'en']);
    for (const [language, texts] of Object.entries(CROSSWORD_FILES)) {
      for (const [key, value] of leavesOf(texts)) {
        expect(String(value).trim(), `${language}: ${key}`).not.toBe('');
      }
    }
  });

  it('na ploše nejsou texty jazyka: texty hry jsou jen název pro menu a věty hlasu', () => {
    for (const [language, texts] of Object.entries(CROSSWORD_FILES)) {
      for (const key of leavesOf(texts).keys()) {
        expect(key === 'title' || key.startsWith('lines.'), `${language}: ${key}`).toBe(true);
      }
    }
  });
});

describe('#220 AC3, AC6: co hlas říká', () => {
  it('česky má hlas v křížovce DORT úvodní větu, 4 slova, tajenku a 11 písmen (17 vět)', () => {
    expect([...puzzleLineIds(crosswordFor('cs'))].sort()).toEqual(
      [
        'intro',
        ...['duha', 'kolo', 'ryba', 'auto', 'dort'].map((word) => `word-${word}`),
        ...'duhakolrybt'.split('').map((letter) => `letter-${letter}`),
      ].sort(),
    );
  });

  it('anglicky má hlas v křížovce CAKE úvodní větu, 4 slova, tajenku a 8 písmen (14 vět)', () => {
    expect([...puzzleLineIds(crosswordFor('en'))].sort()).toEqual(
      [
        'intro',
        ...['cat', 'hat', 'kite', 'egg', 'cake'].map((word) => `word-${word}`),
        ...'cathkieg'.split('').map((letter) => `letter-${letter}`),
      ].sort(),
    );
  });

  it('každé písmeno, slovo i tajenka všech křížovek jazyka má svou větu (#225 AC6)', () => {
    for (const language of LANGUAGES) {
      const ids = crosswordLineIds(language);
      for (const puzzle of crosswordsFor(language)) {
        const label = `${language} ${puzzle.secretWord}`;
        for (const letter of puzzleLetters(puzzle)) {
          expect(ids, `${label}: ${letter}`).toContain(letterLine(letter));
        }
        for (const row of puzzle.rows) {
          expect(ids, `${label}: ${row.word}`).toContain(wordLine(row.word));
        }
        expect(ids, `${label}: tajenka`).toContain(wordLine(puzzle.secretWord));
        expect(puzzleLineIds(puzzle), label).toContain('intro');
      }
    }
  });

  it('se 4 křížovkami má hlas česky i anglicky 41 vět: úvod, 20 slov a 20 písmen (#225 AC6)', () => {
    for (const language of LANGUAGES) {
      const ids = crosswordLineIds(language);
      expect(new Set(ids).size, language).toBe(ids.length);
      expect(
        ids.filter((id) => id.startsWith('word-')),
        language,
      ).toHaveLength(20);
      expect(
        ids.filter((id) => id.startsWith('letter-')),
        language,
      ).toHaveLength(20);
      expect(ids, language).toHaveLength(41);
    }
  });

  it('věta slova je to slovo: „duha“, „ryba“, „dort“, „slon“, anglicky „cat“, „cake“, „fish“', () => {
    for (const language of LANGUAGES) {
      for (const puzzle of crosswordsFor(language)) {
        for (const word of [...puzzle.rows.map((row) => row.word), puzzle.secretWord]) {
          expect(plain(spokenLine(wordLine(word), language)), `${language} ${word}`).toBe(word);
        }
      }
    }
  });

  it('diktát říká jen název písmene bez slova „písmeno“ (#226): česky „ká“, „er“, „ypsilon“, „es“, „zet“, anglicky „kay“, „gee“, „eff“, „ex“', () => {
    const expected: [CrosswordLetter, Language, string][] = [
      ['K', 'cs', 'ká'],
      ['R', 'cs', 'er'],
      ['Y', 'cs', 'ypsilon'],
      ['S', 'cs', 'es'],
      ['Z', 'cs', 'zet'],
      ['K', 'en', 'kay'],
      ['G', 'en', 'gee'],
      ['F', 'en', 'eff'],
      ['X', 'en', 'ex'],
    ];
    for (const [letter, language, name] of expected) {
      expect(plain(spokenLine(letterLine(letter), language)), `${language} ${letter}`).toBe(name);
    }
  });

  it('žádná věta písmene neříká „písmeno“ ani „the letter“ (#226)', () => {
    for (const language of LANGUAGES) {
      for (const letter of languageLetters(language)) {
        const line = plain(spokenLine(letterLine(letter), language));
        expect(line, `${language} ${letter}`).not.toMatch(/písmeno|letter/);
      }
    }
  });

  it('názvy písmen jazyka se navzájem liší a žádná věta není prázdná', () => {
    for (const language of LANGUAGES) {
      const ids = crosswordLineIds(language);
      for (const id of ids) {
        expect(spokenLine(id, language).trim(), `${language} ${id}`).not.toBe('');
      }
      const letters = ids.filter((id) => id.startsWith('letter-'));
      const names = letters.map((id) => plain(spokenLine(id, language)));
      expect(new Set(names).size, language).toBe(letters.length);
    }
  });

  it('úvodní věta je v obou jazycích a anglická není česká', () => {
    expect(spokenLine('intro', 'cs').trim()).not.toBe('');
    expect(spokenLine('intro', 'en').trim()).not.toBe('');
    expect(spokenLine('intro', 'en')).not.toBe(spokenLine('intro', 'cs'));
  });
});
