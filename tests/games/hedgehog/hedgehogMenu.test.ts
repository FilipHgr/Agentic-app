/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest';

import { GAMES, GAME_METAS } from '../../../src/gameList';
import { HEDGEHOG_LINE_IDS, spokenLine } from '../../../src/games/hedgehog/logic/hedgehogLines';
import { HEDGEHOG_META } from '../../../src/games/hedgehog/meta';
import { hedgehogTexts } from '../../../src/games/hedgehog/texts/hedgehogTexts';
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
 * Testy k #213 AC1 a AC7 (zámky): hra „Ježek“ (cs) / „Hedgehog“ (en)
 * v kategorii Matematika s vlastním obrázkem dlaždice, zdarma a bez
 * zámku; ťuknutí na dlaždici hru stáhne a spustí. Hlas ježka má věty pro
 * přání 1 až 5 („Dám si tři jablíčka“ / „I'd like three apples“) a čísla
 * 1 až 5 („jedna“, „dvě“ / „one“, „two“). Scéna potřebuje Phaser
 * a prohlížeč, v testu ji nahradí prázdná třída.
 */

vi.mock('../../../src/games/hedgehog/scenes/HedgehogScene', () => ({
  HedgehogScene: class {},
}));

const HEDGEHOG_ID = 'hedgehog';

const HEDGEHOG_FILES = dictionariesByLanguage(
  import.meta.glob('../../../src/games/hedgehog/texts/*.ts', { eager: true }),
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
    .replace(/[.!?,]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('#213 AC1: v menu je dlaždice Ježka v kategorii Matematika', () => {
  it('seznam her obsahuje Ježka a ostatní hry zůstávají', () => {
    const ids = GAMES.map((game) => game.id);
    expect(ids).toEqual(expect.arrayContaining(['counting', 'coloring', 'compare', 'bus']));
    expect(ids).toContain(HEDGEHOG_ID);
    expect(GAME_METAS).toContain(HEDGEHOG_META);
  });

  it('dlaždice se jmenuje česky „Ježek“ a anglicky „Hedgehog“', () => {
    expect(hedgehogTexts('cs').title).toBe('Ježek');
    expect(hedgehogTexts('en').title).toBe('Hedgehog');
    expect(menuText('games.hedgehog.title', 'cs')).toBe('Ježek');
    expect(menuText('games.hedgehog.title', 'en')).toBe('Hedgehog');
  });

  it('po ťuknutí na Matematiku je Ježek v mřížce', () => {
    expect(findGame(GAMES, HEDGEHOG_ID)?.categoryId).toBe('math');
    const menu = menuIn('cs');
    menu.tapCategory('math');
    // Nová hra se přidává na konec, za Autobus.
    expect(menu.tiles().map((tile) => tile.gameId)).toEqual([
      'counting',
      'compare',
      'bus',
      HEDGEHOG_ID,
    ]);
  });

  it('dlaždice má vlastní obrázek, jiný než ostatní hry, a symbol bez emoji varianty', () => {
    const game = findGame(GAMES, HEDGEHOG_ID);
    expect(typeof game?.tile).toBe('string');
    expect(game?.tile).not.toBe('');
    const otherTiles = GAMES.filter((other) => other.id !== HEDGEHOG_ID).map((other) => other.tile);
    expect(otherTiles).not.toContain(game?.tile);
    expect(HEDGEHOG_META.symbol).not.toContain('️');
  });

  it('ťuknutí na dlaždici stáhne hru a spustí ji se scénami', async () => {
    const start = vi.fn();
    const menu = menuIn('cs', start);
    menu.tapTile(HEDGEHOG_ID);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    const [game, loaded] = start.mock.calls[0] as [GameEntry, unknown];
    expect(game.id).toBe(HEDGEHOG_ID);
    const scenes = (loaded as { scenes?: unknown }).scenes;
    expect(Array.isArray(scenes) && scenes.length > 0).toBe(true);
  });

  it('vstup hry chce plochu přes celé okno, i na iPadu', async () => {
    const hedgehog = await import('../../../src/games/hedgehog');
    expect(hedgehog.gameAreaFit).toBe('fullWindow');
    for (const window of IPAD_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), hedgehog.gameAreaFit);
      const free = freeAreaOf(window);
      expect(area.width * area.scale, window.name).toBeCloseTo(free.right - free.left, 0);
    }
  });
});

describe('#213 AC7: Ježek nemá zámky (#212)', () => {
  it('Ježek je zdarma a odemčený', () => {
    const game = findGame(GAMES, HEDGEHOG_ID);
    expect(game?.access).toBe('free');
    if (game !== undefined) {
      expect(isGameUnlocked(game, chooseSubscriptionSource())).toBe(true);
    }
  });
});

describe('#213 AC1, AC2: co ježek říká', () => {
  it('přání „Dám si tři jablíčka“ česky a „I’d like three apples“ anglicky', () => {
    expect(plain(spokenLine('wish-3', 'cs'))).toBe('dám si tři jablíčka');
    expect(plain(spokenLine('wish-3', 'en')).replace('’', "'")).toBe("i'd like three apples");
  });

  it('každé přání 1 až 5 říká své číslo slovy', () => {
    const czech = ['jedno', 'dvě', 'tři', 'čtyři', 'pět'];
    const english = ['one', 'two', 'three', 'four', 'five'];
    for (let count = 1; count <= 5; count += 1) {
      const id = `wish-${count}` as const;
      expect(plain(spokenLine(id, 'cs')), id).toContain(czech[count - 1]);
      expect(plain(spokenLine(id, 'en')), id).toContain(english[count - 1]);
    }
  });

  it('ježek počítá „jedna, dvě, tři, čtyři, pět“ a „one, two, three, four, five“', () => {
    const czech = ['jedna', 'dvě', 'tři', 'čtyři', 'pět'];
    const english = ['one', 'two', 'three', 'four', 'five'];
    for (let count = 1; count <= 5; count += 1) {
      const id = `number-${count}` as const;
      expect(plain(spokenLine(id, 'cs')), id).toBe(czech[count - 1]);
      expect(plain(spokenLine(id, 'en')), id).toBe(english[count - 1]);
    }
  });

  it('hlas má přání 1–5, čísla 1–5, poděkování a „už mám dost“ a nic navíc', () => {
    expect([...HEDGEHOG_LINE_IDS].sort()).toEqual(
      [
        'wish-1',
        'wish-2',
        'wish-3',
        'wish-4',
        'wish-5',
        'number-1',
        'number-2',
        'number-3',
        'number-4',
        'number-5',
        'thanks',
      ].sort(),
    );
    expect(plain(spokenLine('thanks', 'cs'))).toBe('mňam děkuju');
    for (const language of LANGUAGES) {
      for (const id of HEDGEHOG_LINE_IDS) {
        expect(spokenLine(id, language).trim(), `${language} ${id}`).not.toBe('');
      }
    }
  });
});

describe('#213: texty hry jsou v češtině i angličtině', () => {
  it('Ježek má soubor textů pro češtinu i angličtinu se stejnými klíči a nic není prázdné', () => {
    expect(Object.keys(HEDGEHOG_FILES).sort()).toEqual(['cs', 'en']);
    const keys = Object.values(HEDGEHOG_FILES).map((texts) => [...leavesOf(texts).keys()].sort());
    expect(keys[0]).toEqual(keys[1]);
    for (const [language, texts] of Object.entries(HEDGEHOG_FILES)) {
      for (const [key, value] of leavesOf(texts)) {
        expect(String(value).trim(), `${language}: ${key}`).not.toBe('');
      }
    }
  });
});
