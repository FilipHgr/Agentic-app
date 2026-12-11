/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest';

import { GAMES, GAME_METAS } from '../../../src/gameList';
import { BUS_META } from '../../../src/games/bus/meta';
import { busTexts } from '../../../src/games/bus/texts/busTexts';
import { createMenu } from '../../../src/menu/logic/menu';
import { menuText } from '../../../src/menu/logic/menuTexts';
import { isGameUnlocked } from '../../../src/shared/logic/gameAccess';
import { GAME_CATEGORIES, findGame } from '../../../src/shared/logic/gameRegistry';
import type { GameEntry } from '../../../src/shared/logic/gameRegistry';
import { chooseSubscriptionSource } from '../../../src/shared/logic/subscriptionSource';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import { IPAD_WINDOWS, freeAreaOf, viewportOf } from '../../shared/viewportFixtures';
import { dictionariesByLanguage, leavesOf } from '../../shared/textChecks';

/**
 * Testy k #202 AC1: hra „Autobus“ (cs) / „Bus“ (en) v kategorii
 * Matematika s dlaždicí; ťuknutí na dlaždici hru stáhne a spustí. Scéna
 * potřebuje Phaser a prohlížeč, v testu ji nahradí prázdná třída.
 */

vi.mock('../../../src/games/bus/scenes/BusScene', () => ({
  BusScene: class {},
}));

const BUS_ID = 'bus';

const BUS_FILES = dictionariesByLanguage(
  import.meta.glob('../../../src/games/bus/texts/*.ts', { eager: true }),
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

describe('#202 AC1: v menu je dlaždice Autobusu v kategorii Matematika', () => {
  it('seznam her obsahuje Autobus a ostatní hry zůstávají', () => {
    const ids = GAMES.map((game) => game.id);
    // Od #213 je za Autobusem Ježek, od #214 Písmenka, od #220 na konci Křížovka.
    expect(ids).toEqual([
      'counting',
      'coloring',
      'compare',
      BUS_ID,
      'hedgehog',
      'letters',
      'crossword',
    ]);
    expect(GAME_METAS).toContain(BUS_META);
  });

  it('dlaždice se jmenuje česky „Autobus“ a anglicky „Bus“', () => {
    expect(busTexts('cs').title).toBe('Autobus');
    expect(busTexts('en').title).toBe('Bus');
    expect(menuText('games.bus.title', 'cs')).toBe('Autobus');
    expect(menuText('games.bus.title', 'en')).toBe('Bus');
  });

  it('po ťuknutí na Matematiku je Autobus v mřížce za Počítáním a Znaménky', () => {
    expect(findGame(GAMES, BUS_ID)?.categoryId).toBe('math');
    const menu = menuIn('cs');
    menu.tapCategory('math');
    expect(menu.tiles().map((tile) => tile.gameId)).toEqual([
      'counting',
      'compare',
      BUS_ID,
      'hedgehog',
    ]);
  });

  it('dlaždice má obrázek ze stejné stránky a symbol bez emoji varianty', () => {
    const game = findGame(GAMES, BUS_ID);
    expect(typeof game?.tile).toBe('string');
    expect(game?.tile).not.toBe('');
    expect(BUS_META.symbol).not.toContain('️');
  });

  it('Autobus je zdarma a odemčený', () => {
    const game = findGame(GAMES, BUS_ID);
    expect(game?.access).toBe('free');
    if (game !== undefined) {
      expect(isGameUnlocked(game, chooseSubscriptionSource())).toBe(true);
    }
  });

  it('ťuknutí na dlaždici stáhne hru a spustí ji se scénami', async () => {
    const start = vi.fn();
    const menu = menuIn('cs', start);
    menu.tapTile(BUS_ID);
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    const [game, loaded] = start.mock.calls[0] as [GameEntry, unknown];
    expect(game.id).toBe(BUS_ID);
    const scenes = (loaded as { scenes?: unknown }).scenes;
    expect(Array.isArray(scenes) && scenes.length > 0).toBe(true);
  });

  it('vstup hry chce plochu přes celé okno, i na iPadu', async () => {
    const bus = await import('../../../src/games/bus');
    expect(bus.gameAreaFit).toBe('fullWindow');
    for (const window of IPAD_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), bus.gameAreaFit);
      const free = freeAreaOf(window);
      expect(area.width * area.scale, window.name).toBeCloseTo(free.right - free.left, 0);
    }
  });
});

describe('#202: texty hry jsou v češtině i angličtině', () => {
  it('Autobus má soubor textů pro češtinu i angličtinu se stejnými klíči a nic není prázdné', () => {
    expect(Object.keys(BUS_FILES).sort()).toEqual(['cs', 'en']);
    const keys = Object.values(BUS_FILES).map((texts) => [...leavesOf(texts).keys()].sort());
    expect(keys[0]).toEqual(keys[1]);
    for (const [language, texts] of Object.entries(BUS_FILES)) {
      for (const [key, value] of leavesOf(texts)) {
        expect(String(value).trim(), `${language}: ${key}`).not.toBe('');
      }
    }
  });
});
