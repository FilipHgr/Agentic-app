import { describe, expect, it } from 'vitest';

import { CROSSWORD_META } from '../../../src/games/crossword/meta';
import { CROSSWORD_PROGRESS_KEY } from '../../../src/games/crossword/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  MemoryStorage,
  allEmpty,
  fillWord,
  openCrossword,
  solvePuzzle,
  solveWord,
  writeNeeded,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC5: hvězdičky se pamatují podle profilu jako v Písmenkách
 * (#214). Po zavření hry uprostřed křížovky pokračuje příště stejná
 * křížovka na stejném místě (#227), hvězdičky zůstanou. Klíče hra
 * nemá (#212, mimo rozsah).
 */

function playWords(test: TestCrossword, words: number): void {
  for (let word = 0; word < words; word += 1) {
    solveWord(test);
  }
}

describe('#220 AC5: za každé slovo jedna hvězdička', () => {
  it('za každé doplněné slovo přibude právě jedna hvězdička', () => {
    const test = openCrossword();
    for (let word = 1; word <= 4; word += 1) {
      solveWord(test);
      expect(test.session.starCount(), `po ${word}. slově`).toBe(word);
    }
  });

  it('hvězdičky se sbírají dál i v další křížovce', () => {
    const test = openCrossword();
    solvePuzzle(test);
    playWords(test, 2);
    expect(test.session.starCount()).toBe(6);
  });
});

describe('#220 AC5: hvězdičky se pamatují podle profilu', () => {
  it('po zavření a novém otevření hry svítí stejně hvězdiček', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    playWords(first, 3);
    first.session.leave();
    expect(openCrossword({ storage }).session.starCount()).toBe(3);
  });

  it('zavření uprostřed křížovky: příště stejná křížovka na stejném místě (#227) a hvězdičky zůstanou', () => {
    for (const language of ['cs', 'en'] as const) {
      const storage = new MemoryStorage();
      const first = openCrossword({ language, storage });
      const puzzle = first.session.puzzle();
      playWords(first, 2);
      first.session.leave();

      const again = openCrossword({ language, storage });
      expect(again.session.puzzle(), language).toEqual(puzzle);
      expect(allEmpty(again), language).toBe(false);
      expect(again.session.row(), language).toBe(2);
      expect(again.session.cell(), language).toBe(0);
      expect(again.session.starCount(), language).toBe(2);
    }
  });

  it('zavření uprostřed slova: napsaná písmena zůstanou (#227), hvězdička za nedokončené slovo není', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    solveWord(first);
    const length = first.session.puzzle().rows[1]?.letters.length ?? 0;
    for (let cell = 0; cell < length - 1; cell += 1) {
      writeNeeded(first);
    }
    first.session.leave();

    const again = openCrossword({ storage });
    expect(again.session.row()).toBe(1);
    expect(again.session.cell()).toBe(length - 1);
    expect(again.session.starCount()).toBe(1);
  });

  it('zavření hned po posledním písmenu slova: hvězdička za slovo zůstane', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    fillWord(first);
    first.session.leave();
    expect(openCrossword({ storage }).session.starCount()).toBe(1);
  });

  it('zavření během tajenky: hvězdička za 4. slovo zůstane a příště prázdná křížovka', () => {
    const storage = new MemoryStorage();
    const first = openCrossword({ storage });
    playWords(first, 3);
    fillWord(first);
    first.session.leave();
    const again = openCrossword({ storage });
    expect(again.session.starCount()).toBe(4);
    expect(allEmpty(again)).toBe(true);
  });

  it('po zavření hry už nic nezazní ani nezačne další řádek', () => {
    const test = openCrossword();
    fillWord(test);
    test.session.leave();
    const spoken = test.voice.attempts();
    const row = test.session.row();
    test.timers.advance(60_000);
    expect(test.voice.attempts()).toBe(spoken);
    expect(test.session.row()).toBe(row);
    expect(test.session.phase()).toBe('left');
  });

  it('chybějící záznam dá prázdnou řadu', () => {
    expect(openCrossword({ storage: new MemoryStorage() }).session.starCount()).toBe(0);
    expect(openCrossword().session.starCount()).toBe(0);
  });

  it('poškozený nebo nesmyslný záznam dá prázdnou řadu a hra jde dál', () => {
    for (const saved of ['', '{', 'null', '[]', '"5"', '{"earned":-1}', '{"earned":11}']) {
      const storage = new MemoryStorage();
      storage.data.set(CROSSWORD_PROGRESS_KEY, saved);
      const test = openCrossword({ storage });
      expect(test.session.starCount(), saved).toBe(0);
      solveWord(test);
      expect(test.session.starCount(), saved).toBe(1);
    }
  });

  it('když úložiště nejde číst ani zapsat, hra jede dál s hvězdičkami v paměti', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const test = openCrossword({ storage });
    playWords(test, 3);
    expect(test.session.starCount()).toBe(3);
  });

  it('hvězdičky jednoho profilu nejsou vidět v druhém a po návratu jsou zpátky', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    playWords(openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }), 3);

    store.selectProfile(second.id);
    const other = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    expect(other.session.starCount()).toBe(0);
    playWords(other, 1);

    store.selectProfile(first.id);
    expect(
      openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.starCount(),
    ).toBe(3);
    store.selectProfile(second.id);
    expect(
      openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.starCount(),
    ).toBe(1);
  });
});

describe('#220 mimo rozsah: žádné klíče (#212)', () => {
  it('ani po plné řadě hvězdiček se nepřičte žádný klíč', () => {
    const page = openProfiles(new DeviceStorage());
    const test = openCrossword({ storage: page.gameStorage(CROSSWORD_META.id) });
    solvePuzzle(test);
    solvePuzzle(test);
    playWords(test, 2);
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
    expect(test.changes.filter((change) => /key/i.test(change.kind))).toEqual([]);
  });
});
