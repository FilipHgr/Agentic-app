import { describe, expect, it } from 'vitest';

import { HEDGEHOG_META } from '../../../src/games/hedgehog/meta';
import { CELEBRATION_TO_MAP_MS } from '../../../src/shared/logic/mapCardFlow';
import { STARS_LANDED_MS } from '../../../src/shared/logic/mapAnimation';
import { MAP_SHOW_MS, MAP_STEPS } from '../../../src/shared/logic/progressMap';
import type { MapProgress } from '../../../src/shared/logic/progressMap';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import {
  LEGACY_MAP_GAME_ID,
  MAP_PROGRESS_AREA,
  openMapProgress,
} from '../../../src/shared/storage/mapProgressStorage';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import type { ProfileStore } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  FakeRudy,
  applesInBasket,
  feedOne,
  finishRound,
  openHedgehog,
  roundsStarted,
  waitUntil,
} from './hedgehogFakes';
import type { TestHedgehog } from './hedgehogFakes';

/**
 * Testy k #217 AC1, AC3 a AC4 (Ježek): po 10. hvězdičce Rudy, melodie
 * s konfetami a pak karta společné mapy postupu (`mapCardFlow`) jako
 * v Autobusu a Znaménkách. Mapu dá hře stránka z úložiště aktivního
 * profilu, jako při spuštění z menu; krok z Ježka se počítá do stejné
 * mapy jako z ostatních her (#193). Další kolo začne až po zavření karty.
 */

interface MapHedgehog extends TestHedgehog {
  readonly rudy: FakeRudy;
  readonly page: ProfileStore;
}

function freshPage(): ProfileStore {
  return openProfiles(new DeviceStorage());
}

function mapOf(page: ProfileStore) {
  return openMapProgress(page.gameStorage(MAP_PROGRESS_AREA), page.gameStorage(LEGACY_MAP_GAME_ID));
}

function openOn(page: ProfileStore, map?: MapProgress): MapHedgehog {
  if (map !== undefined) {
    openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save(map);
  }
  const rudy = new FakeRudy();
  const test = openHedgehog({
    storage: page.gameStorage(HEDGEHOG_META.id),
    rudy,
    mapProgress: mapOf(page),
  });
  return { ...test, rudy, page };
}

/** Dítě nakrmí ježka desetkrát: řada je plná a Rudy je na cestě. */
function fillRow(game: MapHedgehog): void {
  for (let round = 0; round < STARS_PER_SET; round += 1) {
    finishRound(game);
  }
  waitUntil(game, () => game.rudy.requested > 0);
}

/** Rudy přiskočí a odejde; začne melodie s konfetami. */
function rudyLeaves(game: MapHedgehog): void {
  game.rudy.openPending();
  game.rudy.close();
}

function shownMap(game: TestHedgehog) {
  return game.session.shownMap();
}

describe('#217 AC1: Ježek po 10 hvězdičkách ukáže kartu společné mapy', () => {
  it('po 10. hvězdičce přijde Rudy, po něm melodie s konfetami a pak karta s mapou', () => {
    const game = openOn(freshPage());
    fillRow(game);
    expect(shownMap(game), 'během Rudyho mapa není').toBeNull();
    rudyLeaves(game);
    expect(game.sounds.played.at(-1)).toBe('celebration');
    expect(shownMap(game), 'hned po melodii ještě ne').toBeNull();
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(shownMap(game)).toMatchObject({ from: 0, to: 1, reachedGoal: false });
  });

  it('krok z Ježka se započte do společné mapy profilu hned po 10. hvězdičce', () => {
    const page = freshPage();
    const game = openOn(page, { step: 1, completedMaps: 0 });
    fillRow(game);
    expect(mapOf(page).load()).toMatchObject({ step: 2, completedMaps: 0 });
  });

  it('krok, který mezitím přidala jiná hra, platí: Ježek pokračuje od něj', () => {
    const page = freshPage();
    const game = openOn(page, { step: 0, completedMaps: 0 });
    openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save({ step: 1, completedMaps: 0 });
    fillRow(game);
    expect(mapOf(page).load()).toMatchObject({ step: 2, completedMaps: 0 });
  });

  it('hvězdičky doletí do karty a řada je pak prázdná', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.starCount()).toBe(STARS_PER_SET);
    game.timers.advance(STARS_LANDED_MS);
    expect(game.session.starCount()).toBe(0);
  });

  it('v cíli mapy ukáže cíl a dokončí mapu, bez klíče (#212)', () => {
    const page = freshPage();
    const game = openOn(page, { step: MAP_STEPS - 1, completedMaps: 0 });
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(shownMap(game)).toMatchObject({ reachedGoal: true });
    expect(mapOf(page).load()).toEqual({ step: MAP_STEPS, completedMaps: 1 });
    waitUntil(game, () => game.sounds.played.includes('mapGoal'));
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
  });

  it('bez Rudyho (nestáhl se) přijde melodie a karta s mapou hned', () => {
    const game = openHedgehog();
    for (let round = 0; round < STARS_PER_SET; round += 1) {
      finishRound(game);
    }
    waitUntil(game, () => shownMap(game) !== null);
    expect(game.sounds.played).toContain('celebration');
  });

  it('před 10. hvězdičkou se mapa neukáže ani nepohne', () => {
    const page = freshPage();
    const game = openOn(page);
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      finishRound(game);
    }
    game.timers.advance(20_000);
    expect(shownMap(game)).toBeNull();
    expect(mapOf(page).load()).toMatchObject({ step: 0, completedMaps: 0 });
  });
});

describe('#217 AC3: další kolo začne až po zavření karty, během karty se nic nedá dělat', () => {
  it('jablko, které dítě drží při začátku oslavy, se vrátí do košíku a nezmizí pod kartou', () => {
    const rudy = new FakeRudy();
    const game: MapHedgehog = { ...openHedgehog({ rudy }), rudy, page: freshPage() };
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      finishRound(game);
    }
    while (game.session.fed() < game.session.wish()) {
      feedOne(game);
    }
    const held = applesInBasket(game)[0] ?? 0;
    expect(game.session.grab(held)).toBe(true);
    waitUntil(game, () => game.rudy.requested > 0);
    expect(game.session.apples()[held]).toBe('basket');
    expect(game.changes).toContainEqual(
      expect.objectContaining({ kind: 'appleReturned', apple: held }),
    );
    expect(game.sounds.played.at(-1)).toBe('roll');
    expect(game.session.release(held, true), 'puštění prstu už nic neudělá').toBe('ignored');
    expect(game.session.apples().filter((state) => state === 'dragged')).toEqual([]);
  });

  it('během karty nezačne nové kolo, nejde vzít jablko a ťuknutí na ježka nic neřekne', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    const rounds = roundsStarted(game);
    const spoken = game.voice.lines().length;
    for (const apple of game.session.apples().keys()) {
      expect(game.session.grab(apple), `jablko ${apple + 1}`).toBe(false);
    }
    game.session.tapHedgehog();
    game.session.touch();
    game.timers.advance(MAP_SHOW_MS - 1);
    expect(shownMap(game)).not.toBeNull();
    expect(roundsStarted(game)).toBe(rounds);
    expect(game.voice.lines().slice(spoken)).toEqual([]);
  });

  it('karta se sama zavře po 7 s a hned začne nové kolo s přáním ježka', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    const rounds = roundsStarted(game);
    game.timers.advance(MAP_SHOW_MS);
    expect(shownMap(game)).toBeNull();
    expect(roundsStarted(game)).toBe(rounds + 1);
    expect(game.session.phase()).toBe('waiting');
    expect(game.voice.lines().at(-1)).toBe(`wish-${game.session.wish()}`);
    expect(applesInBasket(game)).toHaveLength(game.session.wish() + 2);
  });

  it('ťuknutí na kartu ji po doběhnutí animace zavře a začne nové kolo; dřív ji nezavře', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.tapMap()).toBe('tooEarly');
    expect(shownMap(game)).not.toBeNull();
    waitUntil(game, () => game.session.tapMap() === 'closed');
    expect(shownMap(game)).toBeNull();
    expect(game.session.phase()).toBe('waiting');
  });

  it('rychlé druhé ťuknutí po zavření karty nevezme jablko v novém kole', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    waitUntil(game, () => game.session.tapMap() === 'closed');
    const apple = applesInBasket(game)[0] ?? 0;
    expect(game.session.grab(apple)).toBe(false);
    game.timers.advance(500);
    expect(game.session.grab(apple)).toBe(true);
  });

  it('po kartě se sbírá od první hvězdičky a další plná řada posune mapu znovu', () => {
    const page = freshPage();
    const game = openOn(page);
    fillRow(game);
    rudyLeaves(game);
    waitUntil(game, () => game.session.phase() === 'waiting' && shownMap(game) === null);
    finishRound(game);
    expect(game.session.starCount()).toBe(1);
    for (let round = 1; round < STARS_PER_SET; round += 1) {
      finishRound(game);
    }
    expect(mapOf(page).load()).toMatchObject({ step: 2 });
  });
});

describe('#217 AC4: zavření hry během oslavy nebo karty', () => {
  it('zavření během Rudyho: krok zůstane, příště prázdná řada a krok se nepřičte znovu', () => {
    const page = freshPage();
    const first = openOn(page);
    fillRow(first);
    first.rudy.openPending();
    first.session.leave();
    expect(first.rudy.stopped).toBe(1);

    const again = openOn(page);
    again.timers.advance(20_000);
    expect(again.session.starCount()).toBe(0);
    expect(again.rudy.requested).toBe(0);
    expect(again.session.shownMap()).toBeNull();
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });

  it('zavření během karty: krok zůstane, nic dalšího se nestane a příště prázdná řada', () => {
    const page = freshPage();
    const first = openOn(page);
    fillRow(first);
    rudyLeaves(first);
    first.timers.advance(CELEBRATION_TO_MAP_MS);
    const rounds = roundsStarted(first);
    const sounds = first.sounds.played.length;
    first.session.leave();
    first.timers.advance(20_000);
    expect(roundsStarted(first)).toBe(rounds);
    expect(first.sounds.played).toHaveLength(sounds);

    const again = openOn(page);
    again.timers.advance(20_000);
    expect(again.session.starCount()).toBe(0);
    expect(again.session.shownMap()).toBeNull();
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });

  it('zavření během melodie před kartou: krok zůstane jeden, příště prázdná řada', () => {
    const page = freshPage();
    const first = openOn(page);
    fillRow(first);
    rudyLeaves(first);
    first.session.leave();
    first.timers.advance(20_000);
    expect(first.session.shownMap()).toBeNull();

    const again = openOn(page);
    expect(again.session.starCount()).toBe(0);
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });
});
