import { describe, expect, it } from 'vitest';

import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import {
  FakeRudy,
  feedOne,
  finishRound,
  openHedgehog,
  roundsStarted,
  waitUntil,
} from './hedgehogFakes';

/**
 * Testy k #213 AC5: hra nemá časový limit a nečinnost nic nebere.
 * Ťuknutí na ježka kdykoli zopakuje přání. Po 10 s bez dotyku (od konce
 * přehraného přání nebo od posledního dotyku, co bylo později) ježek
 * přání jednou zopakuje, v tomtéž kole už sám ne. Během pauzy před dalším
 * kolem a během oslavy se přání samo neopakuje. Když Safari ještě
 * nepovolil zvuk, první přání zazní po prvním dotyku a odpočet začne až
 * po jeho skutečném přehrání.
 *
 * Každý dotyk obrazovky scéna ohlásí `touch()`; ve hře ho dělá i tažení
 * jablka a ťuknutí na ježka.
 */

/** Délka jedné věty ve falešném hlasu. */
const LINE_MS = 1000;

describe('#213 AC5: žádný časový limit', () => {
  it('ani po 10 minutách bez dotyku se nic nevezme a kolo čeká dál', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    finishRound(test);
    feedOne(test);
    const wish = test.session.wish();
    const apples = [...test.session.apples()];
    test.timers.advance(10 * 60 * 1000);
    expect(test.session.phase()).toBe('waiting');
    expect(test.session.wish()).toBe(wish);
    expect(test.session.fed()).toBe(1);
    expect(test.session.apples()).toEqual(apples);
    expect(test.session.starCount()).toBe(1);
    expect(roundsStarted(test)).toBe(2);
  });
});

describe('#213 AC5: ťuknutí na ježka zopakuje přání', () => {
  it('ťuknutí na ježka hned zopakuje přání, i opakovaně a i po několika jablkách', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    const wish = test.session.wish();
    test.timers.advance(LINE_MS);
    test.session.touch();
    test.session.tapHedgehog();
    expect(test.voice.lines().at(-1)).toBe(`wish-${wish}`);
    feedOne(test);
    test.timers.advance(LINE_MS);
    test.session.touch();
    test.session.tapHedgehog();
    expect(test.voice.lines().at(-1)).toBe(`wish-${wish}`);
    expect(test.voice.wishCount()).toBe(3);
    expect(test.session.fed()).toBe(1);
  });
});

describe('#213 AC5: po 10 s bez dotyku ježek přání jednou zopakuje', () => {
  it('10 s po dohrání přání bez dotyku zazní přání znovu, o chvilku dřív ne', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    const wish = test.session.wish();
    test.timers.advance(LINE_MS + 9_999);
    expect(test.voice.wishCount()).toBe(1);
    test.timers.advance(1);
    expect(test.voice.wishCount()).toBe(2);
    expect(test.voice.lines().at(-1)).toBe(`wish-${wish}`);
  });

  it('odpočet běží od posledního dotyku, když byl později než konec přání', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    test.timers.advance(6_000);
    test.session.touch();
    test.timers.advance(9_999);
    expect(test.voice.wishCount()).toBe(1);
    test.timers.advance(1);
    expect(test.voice.wishCount()).toBe(2);
  });

  it('dokud dítě drží jablko, odpočet neběží; po puštění začne znovu', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS + 2_000);
    const apple = test.session.apples().indexOf('basket');
    test.session.touch();
    test.session.grab(apple);
    test.timers.advance(60_000);
    expect(test.voice.wishCount(), 'během držení').toBe(1);
    test.session.release(apple, false);
    test.timers.advance(9_999);
    expect(test.voice.wishCount()).toBe(1);
    test.timers.advance(1);
    expect(test.voice.wishCount()).toBe(2);
  });

  it('v tomtéž kole už ježek sám přání nezopakuje, jen po ťuknutí', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS + 10_000);
    expect(test.voice.wishCount()).toBe(2);
    test.timers.advance(120_000);
    expect(test.voice.wishCount()).toBe(2);
    test.session.touch();
    test.session.tapHedgehog();
    test.timers.advance(120_000);
    expect(test.voice.wishCount()).toBe(3);
  });

  it('v novém kole ježek po 10 s bez dotyku přání zase jednou zopakuje', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS + 10_000);
    finishRound(test);
    const before = test.voice.wishCount();
    test.timers.advance(LINE_MS + 10_000);
    expect(test.voice.wishCount()).toBe(before + 1);
    test.timers.advance(60_000);
    expect(test.voice.wishCount()).toBe(before + 1);
  });

  it('během pauzy před dalším kolem se staré přání samo neopakuje', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    const wish = test.session.wish();
    while (test.session.fed() < wish - 1) {
      feedOne(test);
    }
    // Dítě dlouho nic nedělá, pak dá poslední jablko těsně před koncem odpočtu.
    // Bez `touch()`, aby odpočet z doby před pauzou doběhl až během pauzy.
    test.timers.advance(9_500);
    const last = test.session.apples().indexOf('basket');
    test.session.grab(last);
    test.session.release(last, true);
    expect(test.session.fed()).toBe(wish);
    const spokenBefore = test.voice.played.length;
    waitUntil(test, () => roundsStarted(test) > 1);
    const duringPause = test.voice.lines().slice(spokenBefore, -1);
    expect(duringPause.filter((line) => line.startsWith('wish-'))).toEqual([]);
    expect(test.voice.lines().at(-1)).toBe(`wish-${test.session.wish()}`);
  });

  it('během oslavy se přání samo neopakuje a ťuknutí na ježka ho nespustí', () => {
    const rudy = new FakeRudy();
    const test = openHedgehog({ lineMs: LINE_MS, rudy });
    for (let round = 0; round < STARS_PER_SET; round += 1) {
      finishRound(test);
    }
    waitUntil(test, () => rudy.requested > 0);
    rudy.openPending();
    const before = test.voice.wishCount();
    test.timers.advance(60_000);
    test.session.tapHedgehog();
    expect(test.session.phase()).toBe('celebrating');
    expect(test.voice.wishCount()).toBe(before);
  });
});

describe('#213 AC5: zvuk, který Safari ještě nepovolil', () => {
  it('první přání zazní po prvním dotyku dítěte, ne dřív', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    const wish = test.session.wish();
    test.timers.advance(60_000);
    expect(test.voice.wishCount()).toBe(0);
    test.voice.unlocked = true;
    test.session.touch();
    expect(test.voice.lines()).toEqual([`wish-${wish}`]);
  });

  it('odpočet 10 s začne až po skutečném přehrání prvního přání', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    test.timers.advance(30_000);
    test.voice.unlocked = true;
    test.session.touch();
    test.timers.advance(LINE_MS + 9_999);
    expect(test.voice.wishCount()).toBe(1);
    test.timers.advance(1);
    expect(test.voice.wishCount()).toBe(2);
  });
});

/**
 * Testy k #216 AC1 a AC3: Safari odemkne zvuk až chvíli po ťuknutí v menu,
 * kdy už hra běží. Scéna pak v každém snímku volá `audioReady()`; přání
 * zazní samo, bez dotyku dítěte, a nic se neopakuje ani nehraje přes sebe.
 */
describe('#216 AC1: přání zazní samo, když se zvuk odemkne až po otevření', () => {
  it('když se zvuk odemkne až po otevření hry, přání kola zazní samo bez dotyku', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    const wish = test.session.wish();
    test.timers.advance(300);
    test.voice.unlocked = true;
    test.session.audioReady();
    expect(test.voice.lines()).toEqual([`wish-${wish}`]);
  });

  it('scéna volá odemčení v každém snímku, přání přesto zazní jen jednou', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    test.voice.unlocked = true;
    for (let frame = 0; frame < 3 * 60; frame += 1) {
      test.session.audioReady();
      test.timers.advance(16);
    }
    expect(test.voice.wishCount()).toBe(1);
  });

  it('po odemčení a pak dotyku dítěte přání nezazní znovu', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    test.voice.unlocked = true;
    test.session.audioReady();
    test.timers.advance(LINE_MS / 2);
    test.session.touch();
    test.session.audioReady();
    expect(test.voice.wishCount()).toBe(1);
  });

  it('odpočet 10 s po odemčení začne až po přehrání přání a zopakuje ho jednou', () => {
    const test = openHedgehog({ lineMs: LINE_MS, audioUnlocked: false });
    test.voice.unlocked = true;
    test.session.audioReady();
    test.timers.advance(LINE_MS + 9_999);
    test.session.audioReady();
    expect(test.voice.wishCount()).toBe(1);
    test.timers.advance(1);
    expect(test.voice.wishCount()).toBe(2);
    test.session.audioReady();
    test.timers.advance(60_000);
    expect(test.voice.wishCount()).toBe(2);
  });
});

describe('#216 AC3: zvuk běží už při otevření', () => {
  it('když přání už zaznělo, odemčení nic nezopakuje', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    const wish = test.session.wish();
    test.session.audioReady();
    test.timers.advance(LINE_MS / 2);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual([`wish-${wish}`]);
  });

  it('se zvukem odemčeným od začátku nic navíc nezazní ani v pauze po posledním jablku', () => {
    const test = openHedgehog({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS);
    while (test.session.fed() < test.session.wish()) {
      feedOne(test);
    }
    const heard = test.voice.lines().length;
    test.session.audioReady();
    expect(test.voice.lines()).toHaveLength(heard);
  });
});
