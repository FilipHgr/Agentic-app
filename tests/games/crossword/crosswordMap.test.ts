import { describe, expect, it } from 'vitest';

import { SECRET_HOLD_MS } from '../../../src/games/crossword/logic/crosswordSession';
import { CROSSWORD_META } from '../../../src/games/crossword/meta';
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
  allEmpty,
  fillWord,
  openCrossword,
  puzzlesStarted,
  rowsStarted,
  secretPictureShown,
  solveWord,
  tapElsewhere,
  tapPicture,
  tapTile,
  waitUntil,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC5 a AC6 (oslava): po 10. hvězdičce přijde oslava
 * s Rudym, melodie s konfetami a karta společné mapy postupu jako v #217.
 * Krok se započte do společné mapy profilu (#193) jednou, ani po zavření
 * hry během oslavy se nezapočítá dvakrát.
 *
 * Hvězdička přibývá za slovo (4 slova na křížovku), takže 10. hvězdička
 * padne obvykle uprostřed křížovky (2. slovo 3. křížovky): Rudy, mapa
 * a po zavření karty další řádek. Když padne na poslední slovo, je
 * pořadí: tajenka, pak Rudy a mapa, pak nová křížovka.
 */

interface MapCrossword extends TestCrossword {
  readonly rudy: FakeRudy;
  readonly page: ProfileStore;
}

function freshPage(): ProfileStore {
  return openProfiles(new DeviceStorage());
}

function mapOf(page: ProfileStore) {
  return openMapProgress(page.gameStorage(MAP_PROGRESS_AREA), page.gameStorage(LEGACY_MAP_GAME_ID));
}

function openOn(page: ProfileStore, map?: MapProgress): MapCrossword {
  if (map !== undefined) {
    openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save(map);
  }
  const rudy = new FakeRudy();
  const test = openCrossword({
    storage: page.gameStorage(CROSSWORD_META.id),
    rudy,
    mapProgress: mapOf(page),
  });
  return { ...test, rudy, page };
}

/** Doplní `words` slov a po každém počká, až hra zase čeká na písmeno. */
function playWords(game: TestCrossword, words: number): void {
  for (let word = 0; word < words; word += 1) {
    solveWord(game);
    waitUntil(game, () => game.session.phase() === 'waiting');
  }
}

/** Dítě doplní 10 slov (2. slovo 3. křížovky): řada je plná a Rudy je na cestě. */
function fillRow(game: MapCrossword): void {
  playWords(game, STARS_PER_SET - 1);
  fillWord(game);
  expect(game.session.starCount()).toBe(STARS_PER_SET);
  waitUntil(game, () => game.rudy.requested > 0);
}

function rudyLeaves(game: MapCrossword): void {
  game.rudy.openPending();
  game.rudy.close();
}

function confettiStarted(game: TestCrossword): boolean {
  return game.changes.some((change) => change.kind === 'confettiStarted');
}

/** Otevře hru se 6 hvězdičkami (zavřená uprostřed 2. křížovky), takže 10. padne na 4. slovo. */
function openWithSixStars(page: ProfileStore): MapCrossword {
  const first = openOn(page);
  playWords(first, 6);
  first.session.leave();
  const game = openOn(page);
  expect(game.session.starCount()).toBe(6);
  expect(allEmpty(game)).toBe(true);
  return game;
}

/** Ťukne na dlaždice, obrázek i jinam; každé ťuknutí musí být bez účinku. */
function tapEverything(game: TestCrossword, label: string): void {
  for (let index = 0; index < game.session.offer().length; index += 1) {
    expect(tapTile(game, index), `${label}, dlaždice ${index + 1}`).toBe('ignored');
  }
  expect(tapPicture(game), `${label}, obrázek`).toBe('ignored');
  expect(tapElsewhere(game), `${label}, jinam`).toBe('ignored');
}

describe('#220 AC5: po 10. hvězdičce Rudy a karta společné mapy', () => {
  it('po 10. slově přijde Rudy, po něm melodie s konfetami a pak karta s mapou', () => {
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

  it('oslava Rudyho se stáhne dopředu, ještě před 10. hvězdičkou', () => {
    const game = openOn(freshPage());
    playWords(game, STARS_PER_SET - 1);
    expect(game.rudy.prepared).toBeGreaterThan(0);
  });

  it('krok z Křížovky se započte do společné mapy profilu hned po 10. slově', () => {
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
  });

  it('v cíli mapy ukáže cíl a dokončí mapu, bez klíče (#212)', () => {
    const page = freshPage();
    const game = openOn(page, { step: MAP_STEPS - 1, completedMaps: 0 });
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.shownMap()).toMatchObject({ reachedGoal: true });
    expect(mapOf(page).load()).toEqual({ step: MAP_STEPS, completedMaps: 1 });
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
  });

  it('bez Rudyho (nestáhl se) přijde melodie a karta s mapou hned', () => {
    const game = openCrossword();
    playWords(game, STARS_PER_SET - 1);
    fillWord(game);
    waitUntil(game, () => game.session.shownMap() !== null);
    expect(game.sounds.names()).toContain('celebration');
  });

  it('po zavření karty pokračuje další řádek téže křížovky, vyplněné řádky zůstanou', () => {
    const game = openOn(freshPage());
    fillRow(game);
    const rows = rowsStarted(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(rowsStarted(game), 'během karty nezačne další řádek').toBe(rows);
    game.timers.advance(MAP_SHOW_MS);
    expect(game.session.shownMap()).toBeNull();
    expect(rowsStarted(game)).toBe(rows + 1);
    expect(game.session.row()).toBe(2);
    expect(game.session.filled()[0]).toEqual(game.session.puzzle().rows[0]?.letters);
    expect(game.session.filled()[1]).toEqual(game.session.puzzle().rows[1]?.letters);
    expect(game.session.phase()).toBe('waiting');
  });
});

describe('#220 AC5: 10. hvězdička na posledním slově: tajenka, Rudy a mapa, nová křížovka', () => {
  it('nejdřív celá tajenka s dortem, Rudy až po ní', () => {
    const game = openWithSixStars(freshPage());
    playWords(game, 3);
    fillWord(game);
    expect(game.session.starCount()).toBe(STARS_PER_SET);
    waitUntil(game, () => secretPictureShown(game));
    expect(game.rudy.requested, 'během tajenky Rudy nepřijde').toBe(0);
    expect(confettiStarted(game)).toBe(false);
  });

  it('3 s po dortu přijde Rudy, po něm konfety a mapa, a nová křížovka až po zavření karty', () => {
    const game = openWithSixStars(freshPage());
    playWords(game, 3);
    fillWord(game);
    waitUntil(game, () => secretPictureShown(game));
    const puzzles = puzzlesStarted(game);
    game.timers.advance(SECRET_HOLD_MS);
    waitUntil(game, () => game.rudy.requested > 0);
    expect(puzzlesStarted(game), 'během Rudyho nová křížovka nezačne').toBe(puzzles);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    expect(game.session.shownMap()).not.toBeNull();
    expect(puzzlesStarted(game), 'během karty nová křížovka nezačne').toBe(puzzles);
    game.timers.advance(MAP_SHOW_MS);
    expect(game.session.shownMap()).toBeNull();
    expect(puzzlesStarted(game)).toBe(puzzles + 1);
    expect(allEmpty(game)).toBe(true);
    expect(game.session.starCount()).toBe(0);
  });

  it('ťuknutí po dortu přivolá Rudyho hned, nová křížovka až po mapě', () => {
    const game = openWithSixStars(freshPage());
    playWords(game, 3);
    fillWord(game);
    waitUntil(game, () => secretPictureShown(game));
    const puzzles = puzzlesStarted(game);
    tapElsewhere(game);
    waitUntil(game, () => game.rudy.requested > 0, SECRET_HOLD_MS - 10);
    expect(puzzlesStarted(game)).toBe(puzzles);
  });

  it('krok na mapě se započte jen jednou', () => {
    const page = freshPage();
    const game = openWithSixStars(page);
    playWords(game, 3);
    fillWord(game);
    waitUntil(game, () => secretPictureShown(game));
    game.timers.advance(SECRET_HOLD_MS);
    waitUntil(game, () => game.rudy.requested > 0);
    rudyLeaves(game);
    waitUntil(game, () => game.session.shownMap() !== null);
    game.timers.advance(MAP_SHOW_MS);
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });
});

describe('#220 AC6: během oslavy a karty s mapou se nic nedá dělat', () => {
  it('ťukání během Rudyho nic neudělá a nepočítá se jako chyba', () => {
    const game = openOn(freshPage());
    fillRow(game);
    game.rudy.openPending();
    tapEverything(game, 'Rudy');
    expect(game.session.starCount()).toBe(STARS_PER_SET);
    expect(game.changes.filter((change) => change.kind === 'tileWrong')).toEqual([]);
  });

  it('ťukání během konfet a karty nic neudělá, nezazní hlas a nezačne řádek', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    tapEverything(game, 'konfety');
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    const rows = rowsStarted(game);
    const spoken = game.voice.attempts();
    tapEverything(game, 'karta');
    game.session.audioReady();
    game.timers.advance(MAP_SHOW_MS - 1);
    expect(game.session.shownMap()).not.toBeNull();
    expect(rowsStarted(game)).toBe(rows);
    expect(game.voice.attempts()).toBe(spoken);
    expect(game.changes.filter((change) => change.kind === 'tileWrong')).toEqual([]);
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

  it('rychlé druhé ťuknutí po zavření karty nevybere písmeno v novém řádku', () => {
    const game = openOn(freshPage());
    fillRow(game);
    rudyLeaves(game);
    game.timers.advance(CELEBRATION_TO_MAP_MS);
    waitUntil(game, () => game.session.tapMap() === 'closed');
    const needed = game.session.offer().findIndex((tile) => tile === game.session.needed());
    expect(tapTile(game, needed)).toBe('ignored');
    game.timers.advance(500);
    expect(tapTile(game, needed)).toBe('correct');
  });
});

describe('#220 AC5: zavření hry během oslavy nebo karty', () => {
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
    const rows = rowsStarted(first);
    first.session.leave();
    first.timers.advance(20_000);
    expect(rowsStarted(first)).toBe(rows);

    const again = openOn(page);
    expect(again.session.starCount()).toBe(0);
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });

  it('zavření během tajenky s 10. hvězdičkou: krok zůstane jeden, příště prázdná řada bez Rudyho', () => {
    const page = freshPage();
    const first = openWithSixStars(page);
    playWords(first, 3);
    fillWord(first);
    waitUntil(first, () => secretPictureShown(first));
    first.session.leave();
    first.timers.advance(20_000);
    expect(first.rudy.requested).toBe(0);

    const again = openOn(page);
    again.timers.advance(20_000);
    expect(again.session.starCount()).toBe(0);
    expect(again.rudy.requested).toBe(0);
    expect(mapOf(page).load()).toMatchObject({ step: 1, completedMaps: 0 });
  });
});
