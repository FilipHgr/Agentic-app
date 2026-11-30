import { describe, expect, it } from 'vitest';

import { createBusSession } from '../../../src/games/bus/logic/busSession';
import {
  ANSWER_INPUT_OPTIONS,
  BUS_SETTINGS_ROWS,
  DEFAULT_BUS_SETTINGS,
  MAX_NUMBER_OPTIONS,
} from '../../../src/games/bus/logic/busSettings';
import type { BusSettings } from '../../../src/games/bus/logic/busSettings';
import {
  MAX_CHANGE,
  afterGettingOff,
  allStops,
  isValidStop,
  passengersAfter,
} from '../../../src/games/bus/logic/busStops';
import { planStop, passengerCount } from '../../../src/games/bus/logic/busPassengers';
import type { Seats } from '../../../src/games/bus/logic/busPassengers';
import { BUS_META } from '../../../src/games/bus/meta';
import {
  BUS_SETTINGS_KEY,
  hasSavedBusSettings,
} from '../../../src/games/bus/storage/settingsStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { isHoldLongEnough } from '../../../src/shared/logic/settingsGear';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { startGameSession } from '../../../src/shared/ui/gameSession';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  FakeSounds,
  FakeTimers,
  MemoryStorage,
  labelOf,
  openBus,
  rightAnswer,
  seededRandom,
  solveStop,
  waitForKeypad,
  wrongAnswer,
} from './busFakes';
import type { TestBus } from './busFakes';

/**
 * Testy k #206 AC1, AC2, AC3 a AC5: nastavení Autobusu pro rodiče za
 * kolečkem (podržení 1 s) s řadami „Do kolika“ (10, 20) a „Odpověď“
 * (číselník, psaní), uložení jen v zařízení podle profilu, nová zastávka
 * po změně a autobus s 20 místy při rozsahu do 20. Rozložení panelu je
 * v `busSettingsLayout.test.ts`, psaní v `busWriting.test.ts`.
 */

/** Rodič podrží kolečko, zvolí `change` a ťukne na ✓. */
function confirmChoice(test: TestBus, change: Partial<BusSettings>): void {
  test.gear.hold();
  test.session.chooseSetting(change);
  test.session.confirmSettings();
}

/** Kolikrát už začala zastávka. */
function stopsStarted(test: TestBus): number {
  return test.changes.filter((change) => change.kind === 'stopStarted').length;
}

describe('#206 AC1: nastavení se otevře podržením kolečka 1 s', () => {
  it('krátké ťuknutí na kolečko nastavení neotevře, podržení 1 s ano', () => {
    expect(isHoldLongEnough(150)).toBe(false);
    expect(isHoldLongEnough(1000)).toBe(true);
  });

  it('ve hře je kolečko vidět a jeho podržení otevře nastavení Autobusu', () => {
    const settingsButton = { hidden: true };
    let bus: ReturnType<typeof createBusSession> | null = null;
    const page = startGameSession({
      homeButton: { hidden: true },
      settingsButton,
      startScenes: (running) => {
        bus = createBusSession({
          random: seededRandom(),
          sounds: new FakeSounds(),
          timers: new FakeTimers(),
          attachSettingsGear: (open) => running.host.attachSettingsGear(open),
        });
        return () => undefined;
      },
      onLeft: () => undefined,
    });
    expect(settingsButton.hidden, 'kolečko ve hře').toBe(false);
    expect(bus!.settingsOpen(), 'před podržením').toBe(false);
    page.openSettings();
    expect(bus!.settingsOpen(), 'po podržení').toBe(true);
  });

  it('při otevřeném nastavení se odpovědi nepočítají, domeček nejde použít a lidé nevystupují', () => {
    const test = openBus();
    waitForKeypad(test);
    test.gear.hold();
    expect(test.changes.at(-1)).toEqual({ kind: 'settingsOpened' });
    expect(test.session.answer(rightAnswer(test))).toBe('ignored');
    expect(test.session.starCount()).toBe(0);
    expect(test.session.homeAvailable()).toBe(false);
  });

  it('otevření nastavení uprostřed zastávky zastaví vystupování i nastupování', () => {
    const test = openBus();
    test.timers.advance(100);
    test.gear.hold();
    const before = test.changes.length;
    test.timers.advance(30_000);
    expect(test.changes.slice(before)).toEqual([]);
  });

  it('po odchodu z hry se hra od kolečka odpojí a volby bez ✓ se neuloží', () => {
    const storage = new MemoryStorage();
    const test = openBus({ storage });
    test.gear.hold();
    test.session.chooseSetting({ maxNumber: 20 });
    test.session.leave();
    expect(test.gear.detached).toBe(1);
    expect(storage.data.has(BUS_SETTINGS_KEY)).toBe(false);
    expect(openBus({ storage }).session.settings()).toEqual(DEFAULT_BUS_SETTINGS);
  });
});

describe('#206 AC2: řady „Do kolika“ a „Odpověď“, uložení podle profilu', () => {
  it('rodič vybírá rozsah 10 nebo 20 a odpověď číselníkem nebo psaním, výchozí je do 10 s číselníkem', () => {
    expect([...MAX_NUMBER_OPTIONS]).toEqual([10, 20]);
    expect([...ANSWER_INPUT_OPTIONS]).toEqual(['keypad', 'writing']);
    expect(BUS_SETTINGS_ROWS.map((row) => row.kind)).toEqual(['maxNumber', 'answerInput']);
    expect(openBus().session.settings()).toEqual({ maxNumber: 10, answerInput: 'keypad' });
  });

  it('nastavení otevřené kolečkem ukazuje uložené volby', () => {
    const storage = new MemoryStorage();
    confirmChoice(openBus({ storage }), { maxNumber: 20, answerInput: 'writing' });
    const again = openBus({ storage });
    again.gear.hold();
    expect(again.session.settingsChoice()).toEqual({ maxNumber: 20, answerInput: 'writing' });
  });

  it('po zavření a novém otevření hry platí zvolené nastavení', () => {
    const storage = new MemoryStorage();
    confirmChoice(openBus({ storage }), { maxNumber: 20, answerInput: 'writing' });
    expect(openBus({ storage }).session.settings()).toEqual({
      maxNumber: 20,
      answerInput: 'writing',
    });
    expect(hasSavedBusSettings(storage)).toBe(true);
    expect(hasSavedBusSettings(new MemoryStorage())).toBe(false);
  });

  it('každý profil má vlastní nastavení', () => {
    const device = new DeviceStorage();
    const store = openProfiles(device);
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    confirmChoice(openBus({ storage: store.gameStorage(BUS_META.id) }), {
      maxNumber: 20,
      answerInput: 'writing',
    });
    store.selectProfile(second.id);
    expect(openBus({ storage: store.gameStorage(BUS_META.id) }).session.settings()).toEqual(
      DEFAULT_BUS_SETTINGS,
    );

    const reloaded = openProfiles(device);
    reloaded.selectProfile(first.id);
    expect(openBus({ storage: reloaded.gameStorage(BUS_META.id) }).session.settings()).toEqual({
      maxNumber: 20,
      answerInput: 'writing',
    });
  });

  it('poškozené, neznámé nebo nečitelné uložené nastavení dá výchozí a hra jde dál', () => {
    for (const saved of ['', '{', '[]', 'null', '{"maxNumber":15,"answerInput":"voice"}']) {
      const storage = new MemoryStorage();
      storage.data.set(BUS_SETTINGS_KEY, saved);
      const test = openBus({ storage });
      expect(test.session.settings(), saved).toEqual(DEFAULT_BUS_SETTINGS);
      solveStop(test);
      expect(test.session.starCount(), saved).toBe(1);
    }
    const unreadable = new MemoryStorage();
    unreadable.failReads = true;
    expect(openBus({ storage: unreadable }).session.settings()).toEqual(DEFAULT_BUS_SETTINGS);
  });

  it('když se nastavení nedá uložit, platí aspoň do zavření hry', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const test = openBus({ storage });
    confirmChoice(test, { maxNumber: 20 });
    expect(test.session.settings().maxNumber).toBe(20);
    expect(test.session.seatCount()).toBe(20);
  });

  it('po ✓ se změnou začne hned nová zastávka', () => {
    for (const change of [{ maxNumber: 20 as const }, { answerInput: 'writing' as const }]) {
      const test = openBus();
      waitForKeypad(test);
      const started = stopsStarted(test);
      confirmChoice(test, change);
      expect(test.session.settingsOpen()).toBe(false);
      expect(stopsStarted(test), JSON.stringify(change)).toBe(started + 1);
      expect(test.session.phase()).toBe('arriving');
    }
  });

  it('po ✓ beze změny při čekání na odpověď zůstane rozehraná zastávka a jde dořešit', () => {
    const test = openBus();
    waitForKeypad(test);
    const stop = test.session.stop();
    test.session.answer(wrongAnswer(test));
    confirmChoice(test, {});
    expect(test.session.stop()).toBe(stop);
    expect(test.changes.at(-1)).toEqual({ kind: 'settingsClosed' });
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
  });

  it('nastavení otevřené uprostřed vystupování začne po ✓ novou zastávku, aby nikdo nezůstal napůl', () => {
    const test = openBus();
    test.timers.advance(100);
    const started = stopsStarted(test);
    confirmChoice(test, {});
    expect(stopsStarted(test)).toBe(started + 1);
    waitForKeypad(test);
    expect(test.session.answer(rightAnswer(test))).toBe('correct');
  });

  it('nastavení během oslavy: po ✓ se oslava přehraje znovu a hvězdičky se nevezmou', () => {
    const test = openBus();
    for (let index = 0; index < 9; index += 1) {
      solveStop(test);
    }
    waitForKeypad(test);
    test.session.answer(rightAnswer(test));
    expect(test.session.starCount()).toBe(10);
    test.gear.hold();
    test.session.confirmSettings();
    test.timers.advance(2_000);
    expect(test.changes.filter((change) => change.kind === 'celebrationStarted')).toHaveLength(1);
  });
});

describe('#206 AC3: rozsah do 20, autobus s 20 místy', () => {
  it('do 20 má autobus 20 míst a přijede s novými cestujícími', () => {
    const test = openBus();
    confirmChoice(test, { maxNumber: 20 });
    expect(test.session.seatCount()).toBe(20);
    expect(test.session.stop().before).toBeLessThanOrEqual(20);
  });

  it('každá zastávka do 20 je platná: počet ani mezistav nikdy pod 0 ani nad 20, nejvýš 5 vystoupí a 5 nastoupí', () => {
    for (let before = 0; before <= 20; before += 1) {
      const stops = allStops(before, 20);
      expect(stops.length, `přijede ${before}`).toBeGreaterThan(0);
      for (const stop of stops) {
        const label = labelOf(stop);
        expect(isValidStop(stop, 20), label).toBe(true);
        expect(stop.off, label).toBeLessThanOrEqual(MAX_CHANGE);
        expect(stop.on, label).toBeLessThanOrEqual(MAX_CHANGE);
        expect(afterGettingOff(stop), label).toBeGreaterThanOrEqual(0);
        expect(passengersAfter(stop), label).toBeLessThanOrEqual(20);
      }
    }
    expect(isValidStop({ before: 18, off: 0, on: 3 }, 20)).toBe(false);
    expect(isValidStop({ before: 18, off: 0, on: 3 }, 10)).toBe(false);
    expect(isValidStop({ before: 16, off: 1, on: 5 }, 20)).toBe(true);
  });

  it('při hře do 20 jsou zastávky pořád platné, přes 10 se chodí často a do 10 se vrátí', () => {
    const test = openBus({ seed: 7 });
    confirmChoice(test, { maxNumber: 20 });
    let overTen = 0;
    for (let index = 0; index < 120; index += 1) {
      const stop = test.session.stop();
      expect(isValidStop(stop, 20), labelOf(stop)).toBe(true);
      if (Math.max(stop.before, passengersAfter(stop)) > 10) {
        overTen += 1;
      }
      solveStop(test);
    }
    expect(overTen).toBeGreaterThan(30);
    confirmChoice(test, { maxNumber: 10 });
    for (let index = 0; index < 60; index += 1) {
      const stop = test.session.stop();
      expect(isValidStop(stop, 10), labelOf(stop)).toBe(true);
      solveStop(test);
    }
  });

  it('v oknech je při 20 místech vidět přesně tolik lidí, kolik jich jede, a nikdo nesedí dvakrát', () => {
    const random = seededRandom(5);
    let seats: Seats = [];
    for (let before = 0; before <= 20; before += 1) {
      for (const stop of allStops(before, 20)) {
        const plan = planStop(seats, stop, random, 20);
        const label = labelOf(stop);
        expect(plan.arriving, label).toHaveLength(20);
        expect(passengerCount(plan.arriving), label).toBe(stop.before);
        expect(passengerCount(plan.leaving), label).toBe(passengersAfter(stop));
        const people = [...plan.arriving, ...plan.gettingOn.map((boarder) => boarder.passenger)]
          .filter((passenger) => passenger !== null)
          .map((passenger) => `${passenger.kind}-${passenger.variant}`);
        expect(new Set(people).size, `${label}: různí lidé`).toBe(people.length);
        seats = plan.leaving;
      }
    }
  });

  it('po změně z 20 na 10 přijede autobus s 10 místy a nikdo nepřebývá', () => {
    const random = seededRandom(9);
    const full: Seats = planStop([], { before: 20, off: 0, on: 0 }, random, 20).arriving;
    const plan = planStop(full, { before: 4, off: 1, on: 2 }, random, 10);
    expect(plan.arriving).toHaveLength(10);
    expect(passengerCount(plan.arriving)).toBe(4);
  });
});
