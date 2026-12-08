import { describe, expect, it } from 'vitest';

import { basketSize, nextWish } from '../../../src/games/hedgehog/logic/hedgehogWishes';
import {
  applesInBasket,
  feedOne,
  finishRound,
  openHedgehog,
  roundsStarted,
  seededRandom,
  waitUntil,
} from './hedgehogFakes';
import type { TestHedgehog } from './hedgehogFakes';

/**
 * Testy k #213 AC1 až AC4: kolo Ježka. Ježek chce 1 až 5 jablek a řekne
 * to nahlas, košík má vždy o 2 jablka víc. Jablko puštěné v cílové ploše
 * se přijme a hlas řekne další číslo; jablko mimo, přerušené tažení nebo
 * jablko navíc se vrátí do košíku bez chybového tónu. Po posledním jablku
 * zazní poslední číslo, ježek papá, přibude hvězdička a za 1 až 2 s začne
 * nové kolo s jiným přáním.
 *
 * Kde dítě jablko pustí, rozhoduje scéna podle cílové plochy z rozložení
 * (`hedgehogLayout.test.ts`); sezení dostane jen „pustil u ježka / jinde“.
 */

function lastRoundStart(test: TestHedgehog) {
  return test.changes.filter((change) => change.kind === 'roundStarted').at(-1);
}

describe('#213 AC1: ježek řekne přání a košík je plný', () => {
  it('po otevření hry ježek chce 1 až 5 jablek a hlas řekne právě toto přání', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const test = openHedgehog({ seed });
      const wish = test.session.wish();
      expect(wish, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      expect(wish, `seed ${seed}`).toBeLessThanOrEqual(5);
      expect(test.session.fed(), `seed ${seed}`).toBe(0);
      expect(test.voice.lines(), `seed ${seed}`).toEqual([`wish-${wish}`]);
    }
  });

  it('na začátku kola je v košíku přesně o 2 jablka víc, než ježek chce (3 až 7)', () => {
    const test = openHedgehog();
    for (let round = 0; round < 8; round += 1) {
      const wish = test.session.wish();
      expect(test.session.apples(), `kolo ${round + 1}`).toHaveLength(wish + 2);
      expect(applesInBasket(test), `kolo ${round + 1}`).toHaveLength(wish + 2);
      expect(lastRoundStart(test)).toMatchObject({ wish });
      finishRound(test);
    }
  });

  it('velikost košíku odpovídá každému přání 1 až 5', () => {
    expect([1, 2, 3, 4, 5].map(basketSize)).toEqual([3, 4, 5, 6, 7]);
  });

  it('košík je na začátku dalšího kola znovu plný, i když z něj jablka ubyla', () => {
    const test = openHedgehog();
    finishRound(test);
    expect(applesInBasket(test)).toHaveLength(test.session.wish() + 2);
    expect(test.session.fed()).toBe(0);
  });
});

describe('#213 AC2: přijaté jablko zmizí v misce a hlas řekne další číslo', () => {
  it('jablko puštěné u ježka je v misce, počet se zvýší o 1 a hlas řekne „jedna“', () => {
    const test = openHedgehog();
    const apple = applesInBasket(test)[0] ?? 0;
    expect(test.session.grab(apple)).toBe(true);
    expect(test.session.release(apple, true)).toBe('accepted');
    expect(test.session.fed()).toBe(1);
    expect(test.session.apples()[apple]).toBe('bowl');
    expect(test.voice.lines().at(-1)).toBe('number-1');
  });

  it('každé další jablko zvýší počet přesně o 1 a hlas počítá jedna, dvě, … až do přání', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const test = openHedgehog({ seed });
      const wish = test.session.wish();
      const spoken: string[] = [];
      for (let count = 1; count <= wish; count += 1) {
        feedOne(test);
        expect(test.session.fed(), `seed ${seed}`).toBe(count);
        spoken.push(test.voice.lines().at(-1) ?? '');
      }
      expect(spoken, `seed ${seed}`).toEqual(
        Array.from({ length: wish }, (_, index) => `number-${index + 1}`),
      );
    }
  });

  it('jablko v misce už nejde vzít zpátky (odebrání je mimo rozsah)', () => {
    const test = openHedgehog();
    const apple = applesInBasket(test)[0] ?? 0;
    test.session.grab(apple);
    test.session.release(apple, true);
    expect(test.session.grab(apple)).toBe(false);
    expect(test.session.fed()).toBe(1);
  });
});

describe('#213 AC3: nepřijaté jablko se vrátí do košíku a počet se nezmění', () => {
  it('jablko puštěné mimo cílovou plochu se vrátí do košíku bez chybového tónu', () => {
    const test = openHedgehog();
    const apple = applesInBasket(test)[0] ?? 0;
    const spokenBefore = test.voice.lines().length;
    test.session.grab(apple);
    expect(test.session.apples()[apple]).toBe('dragged');
    expect(test.session.release(apple, false)).toBe('returned');
    expect(test.session.apples()[apple]).toBe('basket');
    expect(test.session.fed()).toBe(0);
    expect(test.sounds.played).not.toContain('wrong');
    expect(test.voice.lines().slice(spokenBefore)).toEqual([]);
  });

  it('přerušené tažení (prst sjede z obrazovky, systém zruší dotyk) vrátí jablko do košíku', () => {
    const test = openHedgehog();
    feedOne(test);
    const apple = applesInBasket(test)[0] ?? 0;
    test.session.grab(apple);
    test.session.cancelDrag(apple);
    expect(test.session.apples()[apple]).toBe('basket');
    expect(test.session.fed()).toBe(1);
    expect(test.sounds.played).not.toContain('wrong');
  });

  it('dvě jablka naráz dvěma prsty, když chybí jen jedno: druhé se vrátí a poslední číslo dohraje celé', () => {
    const test = openHedgehog({ lineMs: 500 });
    const wish = test.session.wish();
    while (test.session.fed() < wish - 1) {
      feedOne(test);
    }
    const [first, second] = applesInBasket(test);
    if (first === undefined || second === undefined) {
      throw new Error('v košíku mají být aspoň 2 jablka navíc');
    }
    test.session.grab(first);
    test.session.grab(second);
    expect(test.session.release(first, true)).toBe('accepted');
    const acceptedAt = test.timers.now;
    const stopsBefore = test.voice.stopped;
    expect(test.session.release(second, true)).toBe('refused');
    expect(test.changes.at(-1)).toMatchObject({ kind: 'appleRefused', apple: second });
    expect(test.session.fed()).toBe(wish);
    expect(test.session.apples()[second]).toBe('basket');

    // Poslední číslo nic neutne: žádná věta navíc, hlas se nezastaví.
    expect(test.voice.lines().at(-1)).toBe(`number-${wish}`);
    expect(test.voice.stopped).toBe(stopsBefore);
    waitUntil(test, () => roundsStarted(test) > 1);
    const eatingAt = test.changes.find((change) => change.kind === 'eatingStarted')?.atMs ?? -1;
    expect(eatingAt, 'papá až po dohrání posledního čísla').toBeGreaterThanOrEqual(
      acceptedAt + 500,
    );
    expect(test.sounds.played).not.toContain('wrong');
  });

  it('jablko podané, když ježek papá, nepřijme, vrátí se do košíku a ježek nic neřekne', () => {
    const test = openHedgehog();
    const wish = test.session.wish();
    while (test.session.fed() < wish) {
      feedOne(test);
    }
    waitUntil(test, () => test.session.phase() === 'eating');
    const spokenBefore = test.voice.lines().length;
    const stopsBefore = test.voice.stopped;
    const apple = applesInBasket(test)[0] ?? 0;
    test.session.grab(apple);
    expect(test.session.release(apple, true)).toBe('refused');
    expect(test.session.fed()).toBe(wish);
    expect(test.session.apples()[apple]).toBe('basket');
    expect(test.voice.lines().slice(spokenBefore), 'ježek nic neřekne').toEqual([]);
    expect(test.voice.stopped).toBe(stopsBefore);
    expect(test.sounds.played).not.toContain('wrong');
  });

  it('počet nikdy nepřesáhne přání, ať dítě táhne a pouští jablka jakkoli', () => {
    const test = openHedgehog();
    const random = seededRandom(7);
    for (let step = 0; step < 600; step += 1) {
      const apples = test.session.apples();
      const apple = Math.floor(random() * apples.length);
      const action = random();
      if (action < 0.4) {
        test.session.grab(apple);
      } else if (action < 0.8) {
        test.session.release(apple, random() < 0.7);
      } else if (action < 0.9) {
        test.session.cancelDrag(apple);
      } else {
        test.timers.advance(Math.floor(random() * 800));
      }
      expect(test.session.fed(), `krok ${step}`).toBeLessThanOrEqual(test.session.wish());
      expect(test.session.apples().filter((state) => state === 'bowl').length, `krok ${step}`).toBe(
        test.session.fed(),
      );
    }
  });

  it('samotné ťuknutí na jablko v košíku bez tažení nic nezmění', () => {
    const test = openHedgehog();
    feedOne(test);
    const before = [...test.session.apples()];
    const apple = applesInBasket(test)[0] ?? 0;
    test.session.touch();
    test.session.grab(apple);
    test.session.release(apple, false);
    expect(test.session.apples()).toEqual(before);
    expect(test.session.fed()).toBe(1);
  });
});

describe('#213 AC4: po posledním jablku číslo, papání, hvězdička a nové kolo', () => {
  it('nejdřív hlas řekne poslední číslo, pak ježek papá a pak přibude hvězdička', () => {
    const test = openHedgehog({ lineMs: 500 });
    const wish = test.session.wish();
    while (test.session.fed() < wish) {
      feedOne(test);
    }
    const acceptedAt = test.timers.now;
    expect(test.voice.lines().at(-1)).toBe(`number-${wish}`);
    expect(test.session.starCount()).toBe(0);
    waitUntil(test, () => roundsStarted(test) > 1);

    const after = test.changes.filter((change) => change.atMs >= acceptedAt);
    const eating = after.findIndex((change) => change.kind === 'eatingStarted');
    const star = after.findIndex((change) => change.kind === 'starAdded');
    // První kolo začalo ve stejném okamžiku (čas 0), proto se nové kolo hledá až za papáním.
    const round = after.findIndex(
      (change, index) => index > eating && change.kind === 'roundStarted',
    );
    expect(eating, 'ježek papá').toBeGreaterThanOrEqual(0);
    expect(star, 'hvězdička až po papání').toBeGreaterThan(eating);
    expect(round, 'nové kolo až po hvězdičce').toBeGreaterThan(star);
    const eatingAt = after[eating]?.atMs ?? 0;
    expect(eatingAt, 'papá až po dohrání posledního čísla').toBeGreaterThanOrEqual(
      acceptedAt + 500,
    );
    expect(test.session.starCount()).toBe(1);
  });

  it('při papání ježek řekne „Mňam, děkuju!“ po posledním čísle a před hvězdičkou, ještě před novým kolem', () => {
    const test = openHedgehog({ lineMs: 300 });
    const wish = test.session.wish();
    while (test.session.fed() < wish) {
      feedOne(test);
    }
    const spokenBefore = test.voice.played.length;
    waitUntil(test, () => roundsStarted(test) > 1);
    const lines = test.voice.played.slice(spokenBefore - 1);
    expect(lines.map((entry) => entry.line).slice(0, 2)).toEqual([`number-${wish}`, 'thanks']);
    const thanksAt = lines[1]?.atMs ?? Infinity;
    const starAt = test.changes.find((change) => change.kind === 'starAdded')?.atMs ?? -1;
    const roundAt = lastRoundStart(test)?.atMs ?? -1;
    expect(thanksAt, 'poděkování nejpozději s hvězdičkou').toBeLessThanOrEqual(starAt);
    expect(thanksAt, 'poděkování před novým kolem').toBeLessThan(roundAt);
  });

  it('ťuknutí na ježka po posledním jablku (číslo, papání, pauza) přání nepřehraje', () => {
    const test = openHedgehog({ lineMs: 300 });
    const wish = test.session.wish();
    while (test.session.fed() < wish) {
      feedOne(test);
    }
    const wishesBefore = test.voice.wishCount();
    const stopsBefore = test.voice.stopped;
    for (let step = 0; step < 400 && roundsStarted(test) === 1; step += 1) {
      test.session.touch();
      test.session.tapHedgehog();
      expect(test.voice.wishCount(), `po ${step * 10} ms`).toBe(wishesBefore);
      test.timers.advance(10);
    }
    expect(roundsStarted(test)).toBe(2);
    expect(test.voice.stopped, 'poslední číslo ani poděkování se neutne').toBe(stopsBefore);
    expect(test.voice.wishCount(), 'jen přání nového kola').toBe(wishesBefore + 1);
  });

  it('nové kolo začne 1 až 2 s po přijetí posledního jablka', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const test = openHedgehog({ seed });
      while (test.session.fed() < test.session.wish()) {
        feedOne(test);
      }
      test.timers.advance(999);
      expect(roundsStarted(test), `seed ${seed}: před 1 s`).toBe(1);
      test.timers.advance(1001);
      expect(roundsStarted(test), `seed ${seed}: do 2 s`).toBe(2);
      expect(test.session.phase()).toBe('waiting');
    }
  });

  it('nové přání není nikdy stejné jako minulé a je vždy 1 až 5', () => {
    const test = openHedgehog();
    let previous = test.session.wish();
    const seen = new Set<number>([previous]);
    for (let round = 0; round < 9; round += 1) {
      finishRound(test);
      const wish = test.session.wish();
      expect(wish, `kolo ${round + 2}`).not.toBe(previous);
      expect(wish).toBeGreaterThanOrEqual(1);
      expect(wish).toBeLessThanOrEqual(5);
      expect(
        test.voice
          .lines()
          .filter((line) => line.startsWith('wish-'))
          .at(-1),
      ).toBe(`wish-${wish}`);
      seen.add(wish);
      previous = wish;
    }
    expect(seen.size, 'přání se střídají').toBeGreaterThan(1);
  });

  it('výběr přání: nikdy dvakrát po sobě stejné, vždy 1 až 5 a časem padne každé', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const random = seededRandom(seed);
      let previous: number | null = null;
      const seen = new Set<number>();
      for (let round = 0; round < 200; round += 1) {
        const wish = nextWish(previous, random);
        expect(Number.isInteger(wish)).toBe(true);
        expect(wish).toBeGreaterThanOrEqual(1);
        expect(wish).toBeLessThanOrEqual(5);
        expect(wish).not.toBe(previous);
        seen.add(wish);
        previous = wish;
      }
      expect([...seen].sort()).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it('výběr přání zůstane v rozsahu i na krajích náhody (0 a těsně pod 1)', () => {
    for (const value of [0, 0.999_999_9]) {
      for (const previous of [null, 1, 2, 3, 4, 5]) {
        const wish = nextWish(previous, () => value);
        expect(wish, `${value}, minule ${previous}`).toBeGreaterThanOrEqual(1);
        expect(wish, `${value}, minule ${previous}`).toBeLessThanOrEqual(5);
        expect(wish, `${value}, minule ${previous}`).not.toBe(previous);
      }
    }
  });
});
