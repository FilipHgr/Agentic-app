import { describe, expect, it } from 'vitest';

import { LETTERS_META } from '../../../src/games/letters/meta';
import { LETTERS_PROGRESS_KEY } from '../../../src/games/letters/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  MemoryStorage,
  openLetters,
  roundsStarted,
  solveRound,
  tapLetter,
  targetIndex,
  waitUntil,
} from './lettersFakes';
import type { TestLetters } from './lettersFakes';

/**
 * Testy k #214 AC3: hvězdičky a konfety. Po 10. hvězdičce přijdou
 * konfety (zvuk `celebration`, změny `confettiStarted` a `confettiEnded`)
 * a nová prázdná řada. Hvězdičky se pamatují podle profilu jako v Ježkovi
 * (#213); zavření během konfet dá příště prázdnou řadu, zavření během
 * oslavy po 1. až 9. hvězdičce hvězdičku za kolo nechá. Rudy a mapa
 * postupu jsou mimo rozsah, klíče hra nemá (#212).
 */

function playRounds(test: TestLetters, rounds: number): void {
  for (let round = 0; round < rounds; round += 1) {
    solveRound(test);
  }
}

function confettiStarted(test: TestLetters): boolean {
  return test.changes.some((change) => change.kind === 'confettiStarted');
}

describe('#214 AC3: po 10. hvězdičce konfety a nová prázdná řada', () => {
  it('před 10. hvězdičkou konfety nepřijdou', () => {
    const test = openLetters();
    playRounds(test, STARS_PER_SET - 1);
    expect(test.session.starCount()).toBe(STARS_PER_SET - 1);
    expect(confettiStarted(test)).toBe(false);
    expect(test.sounds.names()).not.toContain('celebration');
  });

  it('po 10. hvězdičce přijdou konfety se slavnostní melodií', () => {
    const test = openLetters();
    playRounds(test, STARS_PER_SET - 1);
    tapLetter(test, targetIndex(test));
    expect(test.session.starCount()).toBe(STARS_PER_SET);
    waitUntil(test, () => confettiStarted(test));
    expect(test.session.phase()).toBe('confetti');
    expect(test.sounds.names()).toContain('celebration');
  });

  it('po konfetách je řada prázdná, začne nové kolo a sbírá se od první hvězdičky', () => {
    const test = openLetters();
    playRounds(test, STARS_PER_SET - 1);
    tapLetter(test, targetIndex(test));
    const rounds = roundsStarted(test);
    waitUntil(test, () => roundsStarted(test) > rounds);
    expect(test.changes.some((change) => change.kind === 'confettiEnded')).toBe(true);
    expect(test.session.starCount()).toBe(0);
    expect(test.session.phase()).toBe('waiting');
    playRounds(test, 2);
    expect(test.session.starCount()).toBe(2);
  });

  it('konfety přijdou po každé plné řadě, ne jen po první', () => {
    const test = openLetters();
    playRounds(test, 2 * STARS_PER_SET);
    expect(test.changes.filter((change) => change.kind === 'confettiStarted')).toHaveLength(2);
    expect(test.session.starCount()).toBe(0);
  });
});

describe('#214 AC3: hvězdičky se pamatují podle profilu', () => {
  it('po zavření a novém otevření hry svítí stejně hvězdiček', () => {
    const storage = new MemoryStorage();
    const first = openLetters({ storage });
    playRounds(first, 4);
    first.session.leave();
    expect(openLetters({ storage }).session.starCount()).toBe(4);
  });

  it('zavření během oslavy po 1. až 9. hvězdičce: hvězdička za toto kolo zůstane', () => {
    for (let stars = 1; stars < STARS_PER_SET; stars += 1) {
      const storage = new MemoryStorage();
      const first = openLetters({ storage });
      playRounds(first, stars - 1);
      tapLetter(first, targetIndex(first));
      expect(first.session.phase(), `${stars}. hvězdička`).toBe('celebrating');
      first.session.leave();
      expect(openLetters({ storage }).session.starCount(), `${stars}. hvězdička`).toBe(stars);
    }
  });

  it('zavření během konfet po 10. hvězdičce: příště prázdná řada a konfety se neopakují', () => {
    const storage = new MemoryStorage();
    const first = openLetters({ storage });
    playRounds(first, STARS_PER_SET - 1);
    tapLetter(first, targetIndex(first));
    waitUntil(first, () => confettiStarted(first));
    first.session.leave();

    const again = openLetters({ storage });
    again.timers.advance(5_000);
    expect(again.session.starCount()).toBe(0);
    expect(again.session.phase()).toBe('waiting');
    expect(confettiStarted(again)).toBe(false);
    expect(again.sounds.names()).not.toContain('celebration');
  });

  it('zavření hned po ťuknutí na 10. správné písmeno (před konfetami) dá příště prázdnou řadu', () => {
    const storage = new MemoryStorage();
    const first = openLetters({ storage });
    playRounds(first, STARS_PER_SET - 1);
    tapLetter(first, targetIndex(first));
    first.session.leave();
    expect(openLetters({ storage }).session.starCount()).toBe(0);
  });

  it('po zavření hry už nic nezazní ani nezačne další kolo', () => {
    const test = openLetters();
    tapLetter(test, targetIndex(test));
    test.session.leave();
    const spoken = test.voice.lines().length;
    const rounds = roundsStarted(test);
    test.timers.advance(10_000);
    expect(test.voice.lines()).toHaveLength(spoken);
    expect(roundsStarted(test)).toBe(rounds);
    expect(test.session.phase()).toBe('left');
  });

  it('chybějící záznam dá prázdnou řadu', () => {
    expect(openLetters({ storage: new MemoryStorage() }).session.starCount()).toBe(0);
    expect(openLetters().session.starCount()).toBe(0);
  });

  it('poškozený nebo nesmyslný záznam dá prázdnou řadu a hra jde dál', () => {
    for (const saved of [
      '',
      '{',
      'null',
      '[]',
      '"5"',
      '{"earned":-1}',
      '{"earned":10}',
      '{"earned":11}',
      '{"earned":2.5}',
      '{"earned":"3"}',
    ]) {
      const storage = new MemoryStorage();
      storage.data.set(LETTERS_PROGRESS_KEY, saved);
      const test = openLetters({ storage });
      expect(test.session.starCount(), saved).toBe(0);
      solveRound(test);
      expect(test.session.starCount(), saved).toBe(1);
    }
  });

  it('když úložiště nejde číst ani zapsat, hra jede dál s hvězdičkami v paměti', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const test = openLetters({ storage });
    playRounds(test, 3);
    expect(test.session.starCount()).toBe(3);
  });

  it('hvězdičky jednoho profilu nejsou vidět v druhém a po návratu jsou zpátky', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    playRounds(openLetters({ storage: store.gameStorage(LETTERS_META.id) }), 3);

    store.selectProfile(second.id);
    const other = openLetters({ storage: store.gameStorage(LETTERS_META.id) });
    expect(other.session.starCount()).toBe(0);
    playRounds(other, 1);

    store.selectProfile(first.id);
    expect(openLetters({ storage: store.gameStorage(LETTERS_META.id) }).session.starCount()).toBe(
      3,
    );
    store.selectProfile(second.id);
    expect(openLetters({ storage: store.gameStorage(LETTERS_META.id) }).session.starCount()).toBe(
      1,
    );
  });
});

describe('#214 mimo rozsah: žádné klíče (#212)', () => {
  it('ani po konfetách se nepřičte žádný klíč a nic o klíčích se neukáže', () => {
    const page = openProfiles(new DeviceStorage());
    const test = openLetters({ storage: page.gameStorage(LETTERS_META.id) });
    playRounds(test, STARS_PER_SET);
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
    expect(test.changes.filter((change) => /key/i.test(change.kind))).toEqual([]);
    expect(test.sounds.names().filter((name) => /key/i.test(name))).toEqual([]);
  });
});
