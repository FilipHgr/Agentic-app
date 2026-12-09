import { describe, expect, it } from 'vitest';

import { RUDY_AFTER_MS } from '../../../src/games/letters/logic/lettersSession';
import { LETTERS_META } from '../../../src/games/letters/meta';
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
  openLetters,
  roundsStarted,
  solveRound,
  tapLetter,
  tapSpeaker,
  targetIndex,
  waitUntil,
} from './lettersFakes';
import type { TestLetters } from './lettersFakes';

/**
 * Testy k #217 AC2, AC3 a AC4 (Písmenka): po 10. hvězdičce Rudy (jako
 * v Autobusu, bez hlasu), melodie s konfetami a pak karta společné mapy
 * postupu (`mapCardFlow`). Krok se počítá do společné mapy profilu
 * (#193). Další kolo začne až po zavření karty.
 */

interface MapLetters extends TestLetters {
  readonly rudy: FakeRudy;
  readonly page: ProfileStore;
}

function freshPage(): ProfileStore {
  return openProfiles(new DeviceStorage());
}

function mapOf(page: ProfileStore) {
  return openMapProgress(page.gameStorage(MAP_PROGRESS_AREA), page.gameStorage(LEGACY_MAP_GAME_ID));
}

function openOn(page: ProfileStore, map?: MapProgress): MapLetters {
  if (map !== undefined) {
    openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save(map);
  }
  const rudy = new FakeRudy();
  const test = openLetters({
    storage: page.gameStorage(LETTERS_META.id),
    rudy,
    mapProgress: mapOf(page),
  });
  return { ...test, rudy, page };
}

/** Dítě najde 10 písmen: řada je plná a Rudy je na cestě. */
function fillRow(game: MapLetters): void {
  for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
    solveRound(game);
  }
  expect(tapLetter(game, targetIndex(game))).toBe('correct');
  waitUntil(game, () => game.rudy.requested > 0);
}

function rudyLeaves(game: MapLetters): void {
  game.rudy.openPending();
  game.rudy.close();
}

function confettiStarted(game: TestLetters): boolean {
  return game.changes.some((change) => change.kind === 'confettiStarted');
}

describe('#217 AC2: Písmenka po 10 hvězdičkách ukážou Rudyho a kartu společné mapy', () => {
  it('po 10. písmenu přijde Rudy, po něm melodie s konfetami a pak karta s mapou', () => {
    const game = openOn(freshPage());
    fillRow(game);
    expect(confettiStarted(game), 'během Rudyho ještě konfety nejsou').toBe(false);
    expect(game.session.shownMap()).toBeNull();
    rudyLeaves(game);
    expect(confettiStarted(game)).toBe(true);
    expect(game.sounds.names().at(-1)).toBe('celebration');
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.shownMap()).toMatchObject({ from: 0, to: 1, reachedGoal: false });
  });

  it('Rudy přijde krátce po 10. správném písmenu, ne hned (písmeno se stihne rozsvítit)', () => {
    const game = openOn(freshPage());
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      solveRound(game);
    }
    tapLetter(game, targetIndex(game));
    game.timers.advance(RUDY_AFTER_MS - 1);
    expect(game.rudy.requested).toBe(0);
    game.timers.advance(1);
    expect(game.rudy.requested).toBe(1);
  });

  it('oslava Rudyho se stáhne dopředu, ještě před 10. hvězdičkou', () => {
    const game = openOn(freshPage());
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      solveRound(game);
    }
    expect(game.rudy.prepared).toBeGreaterThan(0);
  });

  it('krok z Písmenek se započte do společné mapy profilu hned po 10. písmenu', () => {
    const page = freshPage();
    const game = openOn(page, { step: 1, completedMaps: 0 });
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
    expect(game.changes.some((change) => change.kind === 'confettiEnded')).toBe(true);
  });

  it('v cíli mapy ukáže cíl a dokončí mapu, bez klíče (#212)', () => {
    const page = freshPage();
    const game = openOn(page, { step: MAP_STEPS - 1, completedMaps: 0 });
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.shownMap()).toMatchObject({ reachedGoal: true });
    expect(mapOf(page).load()).toEqual({ step: MAP_STEPS, completedMaps: 1 });
    waitUntil(game, () => game.sounds.names().includes('mapGoal'));
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
  });

  it('bez Rudyho (nestáhl se) přijde melodie a karta s mapou hned', () => {
    const game = openLetters();
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      solveRound(game);
    }
    tapLetter(game, targetIndex(game));
    waitUntil(game, () => game.session.shownMap() !== null);
    expect(game.sounds.names()).toContain('celebration');
  });
});

describe('#217 AC3: další kolo začne až po zavření karty, během karty se nic nedá dělat', () => {
  it('během karty nezačne nové kolo a ťuknutí na písmena ani reproduktor nic neudělá', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    const rounds = roundsStarted(game);
    const spoken = game.voice.attempts();
    for (const index of [0, 1, 2]) {
      expect(tapLetter(game, index), `písmeno ${index + 1}`).toBe('ignored');
    }
    expect(tapSpeaker(game)).toBe('ignored');
    game.session.audioReady();
    game.timers.advance(MAP_SHOW_MS - 1);
    expect(game.session.shownMap()).not.toBeNull();
    expect(roundsStarted(game)).toBe(rounds);
    expect(game.voice.attempts()).toBe(spoken);
  });

  it('ťukání během Rudyho nic neudělá', () => {
    const game = openOn(freshPage());
    fillRow(game);
    game.rudy.openPending();
    for (const index of [0, 1, 2]) {
      expect(tapLetter(game, index), `písmeno ${index + 1}`).toBe('ignored');
    }
    expect(game.session.starCount()).toBe(STARS_PER_SET);
  });

  it('karta se sama zavře po 7 s a hned začne nové kolo s hledaným písmenem', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    const rounds = roundsStarted(game);
    game.timers.advance(MAP_SHOW_MS);
    expect(game.session.shownMap()).toBeNull();
    expect(roundsStarted(game)).toBe(rounds + 1);
    expect(game.session.phase()).toBe('waiting');
  });

  it('ťuknutí na kartu ji po doběhnutí animace zavře; dřív ne', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.tapMap()).toBe('tooEarly');
    waitUntil(game, () => game.session.tapMap() === 'closed');
    expect(game.session.shownMap()).toBeNull();
    expect(game.session.phase()).toBe('waiting');
  });

  it('rychlé druhé ťuknutí po zavření karty nevybere písmeno v novém kole', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    waitUntil(game, () => game.session.tapMap() === 'closed');
    expect(tapLetter(game, targetIndex(game))).toBe('ignored');
    game.timers.advance(500);
    expect(tapLetter(game, targetIndex(game))).toBe('correct');
    expect(game.session.starCount()).toBe(1);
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
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });

  it('zavření hned po 10. písmenu, před Rudym: krok zůstane jeden, příště prázdná řada', () => {
    const page = freshPage();
    const first = openOn(page);
    for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
      solveRound(first);
    }
    tapLetter(first, targetIndex(first));
    first.session.leave();
    first.timers.advance(20_000);
    expect(first.rudy.requested).toBe(0);

    const again = openOn(page);
    expect(again.session.starCount()).toBe(0);
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });
});
