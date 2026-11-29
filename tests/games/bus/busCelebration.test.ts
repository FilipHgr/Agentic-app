import { describe, expect, it } from 'vitest';

import { PREPARE_CELEBRATION_FROM_STARS } from '../../../src/games/bus/logic/busSession';
import { CELEBRATION_TO_MAP_MS } from '../../../src/shared/logic/mapCardFlow';
import { STARS_LANDED_MS } from '../../../src/shared/logic/mapAnimation';
import { MAP_SHOW_MS, MAP_STEPS } from '../../../src/shared/logic/progressMap';
import type { MapProgress } from '../../../src/shared/logic/progressMap';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import { KEY_REWARDS_AREA, openKeyRewards } from '../../../src/shared/storage/keyRewardsStorage';
import {
  LEGACY_MAP_GAME_ID,
  MAP_PROGRESS_AREA,
  openMapProgress,
} from '../../../src/shared/storage/mapProgressStorage';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import type { ProfileStore } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import { FakeRudy, openBus, rightAnswer, solveStop, waitForProblem } from './busFakes';
import type { TestBus } from './busFakes';

/**
 * Testy k #202 AC5: hvězdičky, oslava po 10 (Rudy, konfety, karta
 * společné mapy a klíč #193) jako u ostatních her matematiky. Mapu
 * a klíče dá hře stránka z úložiště aktivního profilu, jako při spuštění
 * z menu; krok z Autobusu se počítá do stejné mapy jako z Počítání
 * a Znamének.
 */

interface MapBus extends TestBus {
  readonly rudy: FakeRudy;
  readonly page: ProfileStore;
}

function mapOf(page: ProfileStore) {
  return openMapProgress(page.gameStorage(MAP_PROGRESS_AREA), page.gameStorage(LEGACY_MAP_GAME_ID));
}

function keysOf(page: ProfileStore) {
  return openKeyRewards(page.gameStorage(KEY_REWARDS_AREA));
}

function openOn(page: ProfileStore, map?: MapProgress): MapBus {
  if (map !== undefined) {
    openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save(map);
  }
  const rudy = new FakeRudy();
  const test = openBus({
    storage: page.gameStorage('bus'),
    rudy,
    keyRewards: keysOf(page),
    mapProgress: mapOf(page),
  });
  return { ...test, rudy, page };
}

function freshPage(): ProfileStore {
  return openProfiles(new DeviceStorage());
}

/** Dítě vyřeší 9 zastávek a správně odpoví na 10.: řada je plná. */
function fillRow(game: MapBus): void {
  for (let solved = 0; solved < STARS_PER_SET - 1; solved += 1) {
    solveStop(game);
  }
  waitForProblem(game);
  game.session.answer(rightAnswer(game));
}

/** Posouvá čas po 10 ms, dokud nenastane `done`. */
function waitUntil(game: TestBus, done: () => boolean, limitMs = 30_000): void {
  for (let elapsed = 0; elapsed <= limitMs; elapsed += 10) {
    if (done()) {
      return;
    }
    game.timers.advance(10);
  }
  throw new Error('nenastalo včas');
}

describe('#202 AC5: po 10 hvězdičkách oslava s Rudym a kartou společné mapy', () => {
  it('po 10. správné odpovědi přiskočí Rudy a karta s mapou přijde až po jeho odchodu', () => {
    const game = openOn(freshPage());
    fillRow(game);
    waitUntil(game, () => game.rudy.requested > 0);
    expect(game.session.shownMap()).toBeNull();
    game.rudy.openPending();
    expect(game.session.answer(0)).toBe('ignored');
    game.rudy.close();
    expect(game.sounds.played.at(-1)).toBe('celebration');
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.shownMap()).toMatchObject({ from: 0, to: 1, reachedGoal: false });
    expect(game.session.problemHidden()).toBe(true);
  });

  it('oslava Rudyho se stáhne dopředu od 8. hvězdičky', () => {
    const game = openOn(freshPage());
    for (let solved = 0; solved < PREPARE_CELEBRATION_FROM_STARS - 1; solved += 1) {
      solveStop(game);
    }
    expect(game.rudy.prepared).toBe(0);
    solveStop(game);
    expect(game.rudy.prepared).toBeGreaterThan(0);
  });

  it('hvězdičky doletí do karty, řada je pak prázdná a po zavření karty autobus odjede na další zastávku', () => {
    const game = openOn(freshPage());
    fillRow(game);
    waitUntil(game, () => game.rudy.requested > 0);
    game.rudy.openPending();
    game.rudy.close();
    game.timers.advance(CELEBRATION_TO_MAP_MS + STARS_LANDED_MS);
    expect(game.session.starCount()).toBe(0);
    game.timers.advance(MAP_SHOW_MS);
    expect(game.session.shownMap()).toBeNull();
    expect(game.session.phase()).toBe('departing');
    waitUntil(game, () => game.session.phase() === 'arriving');
  });

  it('krok z Autobusu se započte do společné mapy profilu, stejné jako v ostatních hrách', () => {
    const page = freshPage();
    const game = openOn(page, { step: 1, completedMaps: 0 });
    fillRow(game);
    expect(mapOf(page).load()).toMatchObject({ step: 2, completedMaps: 0 });
  });

  it('v cíli mapy dá Autobus půlku klíče jako ostatní hry (#193)', () => {
    const page = freshPage();
    const game = openOn(page, { step: MAP_STEPS - 1, completedMaps: 0 });
    fillRow(game);
    waitUntil(game, () => game.rudy.requested > 0);
    game.rudy.openPending();
    game.rudy.close();
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.goalKeyReward()).toBe('half');
    expect(keysOf(page).balance()).toMatchObject({ halves: 1, hasHalf: true });
  });

  it('bez Rudyho (nestáhl se) jde oslava dál hned', () => {
    const game = openBus();
    for (let solved = 0; solved < STARS_PER_SET - 1; solved += 1) {
      solveStop(game);
    }
    waitForProblem(game);
    game.session.answer(rightAnswer(game));
    waitUntil(game, () => game.session.shownMap() !== null);
    expect(game.sounds.played).toContain('celebration');
  });

  it('odchod během Rudyho ho pošle pryč a nic dalšího se nestane', () => {
    const game = openOn(freshPage());
    fillRow(game);
    waitUntil(game, () => game.rudy.requested > 0);
    game.rudy.openPending();
    game.session.leave();
    expect(game.rudy.stopped).toBe(1);
    expect(game.rudy.isShown()).toBe(false);
  });
});
