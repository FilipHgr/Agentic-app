import { describe, expect, it } from 'vitest';

import { HEDGEHOG_META } from '../../../src/games/hedgehog/meta';
import { HEDGEHOG_PROGRESS_KEY } from '../../../src/games/hedgehog/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  FakeRudy,
  MemoryStorage,
  applesInBasket,
  finishRound,
  openHedgehog,
  roundsStarted,
  waitUntil,
} from './hedgehogFakes';
import type { TestHedgehog } from './hedgehogFakes';

/**
 * Testy k #213 AC6 a AC7 (klíče): po 10 hvězdičkách oslava s konfetami
 * a Rudym jako v ostatních hrách. Během oslavy nejde táhnout jablka
 * a ťuknutí patří Rudymu. Po oslavě prázdná řada a hraje se dál.
 * Hvězdičky se pamatují podle profilu jako v Porovnávání (#178);
 * chybějící, poškozený záznam nebo zavření uprostřed oslavy dá prázdnou
 * řadu bez opakované oslavy. Hra neukazuje ani nepřičítá klíče (#212).
 */

function playRounds(test: TestHedgehog, rounds: number): void {
  for (let round = 0; round < rounds; round += 1) {
    finishRound(test);
  }
}

function celebrationStarted(test: TestHedgehog): boolean {
  return test.changes.some((change) => change.kind === 'celebrationStarted');
}

describe('#213 AC4: za každé nakrmení přibude hvězdička', () => {
  it('po každém kole svítí o hvězdičku víc', () => {
    const test = openHedgehog();
    for (let round = 1; round <= 4; round += 1) {
      finishRound(test);
      expect(test.session.starCount()).toBe(round);
    }
  });
});

describe('#213 AC6: po 10 hvězdičkách oslava s Rudym a konfetami', () => {
  it('před 10. hvězdičkou oslava nepřijde', () => {
    const rudy = new FakeRudy();
    const test = openHedgehog({ rudy });
    playRounds(test, STARS_PER_SET - 1);
    expect(rudy.requested).toBe(0);
    expect(celebrationStarted(test)).toBe(false);
    expect(test.sounds.played).not.toContain('celebration');
  });

  it('po 10. hvězdičce přijde Rudy a po něm slavnostní melodie s konfetami', () => {
    const rudy = new FakeRudy();
    const test = openHedgehog({ rudy });
    playRounds(test, STARS_PER_SET);
    waitUntil(test, () => rudy.requested > 0);
    expect(test.session.phase()).toBe('celebrating');
    rudy.openPending();
    rudy.close();
    waitUntil(test, () => celebrationStarted(test));
    expect(test.sounds.played).toContain('celebration');
  });

  it('během oslavy nejde vzít ani podat jablko a ťuknutí na ježka nic nespustí', () => {
    const rudy = new FakeRudy();
    const test = openHedgehog({ rudy });
    playRounds(test, STARS_PER_SET);
    waitUntil(test, () => rudy.requested > 0);
    rudy.openPending();
    const apple = test.session.apples().findIndex((state) => state === 'basket');
    const spokenBefore = test.voice.lines().length;
    expect(test.session.grab(apple < 0 ? 0 : apple)).toBe(false);
    expect(test.session.release(apple < 0 ? 0 : apple, true)).not.toBe('accepted');
    test.session.tapHedgehog();
    expect(test.voice.lines().slice(spokenBefore)).toEqual([]);
    expect(test.session.starCount()).toBe(STARS_PER_SET);
  });

  it('po oslavě je řada prázdná, začne nové kolo a sbírá se od první hvězdičky', () => {
    const rudy = new FakeRudy();
    const test = openHedgehog({ rudy });
    playRounds(test, STARS_PER_SET);
    waitUntil(test, () => rudy.requested > 0);
    const rounds = roundsStarted(test);
    rudy.openPending();
    rudy.close();
    waitUntil(test, () => test.session.phase() === 'waiting');
    expect(test.changes.some((change) => change.kind === 'celebrationEnded')).toBe(true);
    expect(test.session.starCount()).toBe(0);
    expect(roundsStarted(test)).toBe(rounds + 1);
    expect(applesInBasket(test)).toHaveLength(test.session.wish() + 2);
    playRounds(test, 2);
    expect(test.session.starCount()).toBe(2);
  });

  it('bez Rudyho (nestáhl se) oslava proběhne hned a hra jde dál', () => {
    const test = openHedgehog();
    playRounds(test, STARS_PER_SET);
    waitUntil(test, () => test.session.phase() === 'waiting' && test.session.starCount() === 0);
    expect(test.sounds.played).toContain('celebration');
  });
});

describe('#213 AC6: hvězdičky se pamatují podle profilu', () => {
  it('po zavření a novém otevření hry svítí stejně hvězdiček', () => {
    const storage = new MemoryStorage();
    const first = openHedgehog({ storage });
    playRounds(first, 4);
    first.session.leave();
    expect(openHedgehog({ storage }).session.starCount()).toBe(4);
  });

  it('chybějící záznam dá prázdnou řadu', () => {
    expect(openHedgehog({ storage: new MemoryStorage() }).session.starCount()).toBe(0);
    expect(openHedgehog().session.starCount()).toBe(0);
  });

  it('poškozený nebo nesmyslný záznam dá prázdnou řadu a hra jde dál', () => {
    for (const saved of [
      '',
      '{',
      'null',
      '[]',
      '"5"',
      '{"earned":-1}',
      '{"earned":11}',
      '{"earned":2.5}',
      '{"earned":"3"}',
    ]) {
      const storage = new MemoryStorage();
      storage.data.set(HEDGEHOG_PROGRESS_KEY, saved);
      const test = openHedgehog({ storage });
      expect(test.session.starCount(), saved).toBe(0);
      finishRound(test);
      expect(test.session.starCount(), saved).toBe(1);
    }
  });

  it('po zavření uprostřed oslavy začne prázdná řada a oslava se neopakuje', () => {
    const storage = new MemoryStorage();
    const rudy = new FakeRudy();
    const first = openHedgehog({ storage, rudy });
    playRounds(first, STARS_PER_SET);
    waitUntil(first, () => rudy.requested > 0);
    rudy.openPending();
    first.session.leave();

    const againRudy = new FakeRudy();
    const again = openHedgehog({ storage, rudy: againRudy });
    again.timers.advance(5_000);
    expect(again.session.starCount()).toBe(0);
    expect(again.session.phase()).toBe('waiting');
    expect(againRudy.requested).toBe(0);
    expect(celebrationStarted(again)).toBe(false);
    expect(again.sounds.played).not.toContain('celebration');
  });

  it('když úložiště nejde číst ani zapsat, hra jede dál s hvězdičkami v paměti', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const test = openHedgehog({ storage });
    playRounds(test, 3);
    expect(test.session.starCount()).toBe(3);
  });

  it('hvězdičky jednoho profilu nejsou vidět v druhém a po návratu jsou zpátky', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    playRounds(openHedgehog({ storage: store.gameStorage(HEDGEHOG_META.id) }), 3);

    store.selectProfile(second.id);
    const other = openHedgehog({ storage: store.gameStorage(HEDGEHOG_META.id) });
    expect(other.session.starCount()).toBe(0);
    playRounds(other, 1);

    store.selectProfile(first.id);
    expect(openHedgehog({ storage: store.gameStorage(HEDGEHOG_META.id) }).session.starCount()).toBe(
      3,
    );
    store.selectProfile(second.id);
    expect(openHedgehog({ storage: store.gameStorage(HEDGEHOG_META.id) }).session.starCount()).toBe(
      1,
    );
  });
});

describe('#213 AC7: hra nemá klíče (#212)', () => {
  it('ani po celé oslavě se nepřičte žádný klíč a nic o klíčích se neukáže', () => {
    const page = openProfiles(new DeviceStorage());
    const rudy = new FakeRudy();
    const test = openHedgehog({ storage: page.gameStorage(HEDGEHOG_META.id), rudy });
    playRounds(test, STARS_PER_SET);
    waitUntil(test, () => rudy.requested > 0);
    rudy.openPending();
    rudy.close();
    waitUntil(test, () => test.session.phase() === 'waiting');
    expect(page.gameStorage('shared-keys').getItem('earned'), 'žádný záznam klíčů').toBeNull();
    expect(test.changes.filter((change) => /key/i.test(change.kind))).toEqual([]);
    expect(test.sounds.played.filter((name) => /key/i.test(name))).toEqual([]);
  });
});
