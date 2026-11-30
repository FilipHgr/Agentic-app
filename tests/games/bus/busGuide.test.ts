import { describe, expect, it } from 'vitest';

import {
  LAST_GUIDE_STEP,
  START_PLAYING_GUARD_MS,
  canStartPlaying,
  chooseGuideOption,
  finishBusGuide,
  guideRowStyle,
  hasBackButton,
  lineOfStep,
  nextStep,
  previousStep,
  rightButton,
  rowOfStep,
  startBusGuide,
  stepIndicatorText,
  stepSentences,
} from '../../../src/games/bus/logic/busGuide';
import type { BusGuideState } from '../../../src/games/bus/logic/busGuide';
import { createBusSession } from '../../../src/games/bus/logic/busSession';
import type { BusChange } from '../../../src/games/bus/logic/busSession';
import { BUS_SETTINGS_ROWS, DEFAULT_BUS_SETTINGS } from '../../../src/games/bus/logic/busSettings';
import type { BusSettings } from '../../../src/games/bus/logic/busSettings';
import { passengersAfter } from '../../../src/games/bus/logic/busStops';
import { busTexts } from '../../../src/games/bus/texts/busTexts';
import {
  BUS_SETTINGS_KEY,
  hasSavedBusSettings,
  loadBusSettings,
  saveBusSettings,
} from '../../../src/games/bus/storage/settingsStorage';
import { FakeGear, FakeSounds, FakeTimers, MemoryStorage, seededRandom } from './busFakes';

/**
 * Testy k #207: průvodce nastavením Autobusu při prvním spuštění jako
 * v Počítání. Průvodce se otevře jen bez uloženého nastavení v profilu,
 * má krok na každou řadu nastavení (Do kolika, Odpověď) s jednou radou
 * a shrnutí, předvyplněné výchozí nastavení a bez Přeskočit. Po „Začít
 * hrát“ se nastavení uloží a autobus přijede na první zastávku.
 */

function openBusWithGuide(storage: MemoryStorage = new MemoryStorage()) {
  const timers = new FakeTimers();
  const gear = new FakeGear();
  const changes: BusChange[] = [];
  const session = createBusSession({
    storage,
    random: seededRandom(),
    sounds: new FakeSounds(),
    timers,
    attachSettingsGear: gear.attach,
    onChange: (change) => changes.push(change),
    showGuideOnFirstLaunch: true,
  });
  session.start();
  return { session, timers, gear, changes, storage };
}

function kindsOf(changes: readonly BusChange[]): string[] {
  return changes.map((change) => change.kind);
}

/** Rodič projde průvodce „Další“ až na shrnutí. */
function toSummary(state: BusGuideState, nowMs = 0): BusGuideState {
  let current = state;
  while (current.step < LAST_GUIDE_STEP) {
    current = nextStep(current, nowMs);
  }
  return current;
}

describe('#207 AC1: průvodce se otevře jen při prvním spuštění v profilu', () => {
  it('při prvním otevření Autobusu se místo první zastávky otevře průvodce', () => {
    const bus = openBusWithGuide();
    expect(bus.session.guideOpen()).toBe(true);
    expect(kindsOf(bus.changes)).toEqual(['guideOpened']);
    bus.timers.advance(30_000);
    expect(kindsOf(bus.changes)).toEqual(['guideOpened']);
  });

  it('s uloženým nastavením se průvodce neotevře a autobus hned přijíždí', () => {
    const storage = new MemoryStorage();
    saveBusSettings(storage, DEFAULT_BUS_SETTINGS);
    const bus = openBusWithGuide(storage);
    expect(bus.session.guideOpen()).toBe(false);
    expect(kindsOf(bus.changes)).toEqual(['stopStarted']);
  });

  it('po dokončení průvodce se při dalším otevření hry už neotevře', () => {
    const first = openBusWithGuide();
    first.session.finishGuide(DEFAULT_BUS_SETTINGS);
    first.session.leave();
    const second = openBusWithGuide(first.storage);
    expect(second.session.guideOpen()).toBe(false);
    expect(kindsOf(second.changes)).toEqual(['stopStarted']);
  });

  it('když dítě hru opustí uprostřed průvodce, nic se neuloží a příště se průvodce otevře znovu', () => {
    const first = openBusWithGuide();
    first.session.leave();
    expect(hasSavedBusSettings(first.storage)).toBe(false);
    expect(openBusWithGuide(first.storage).session.guideOpen()).toBe(true);
  });

  it('jiný profil bez nastavení dostane průvodce, i když ho jiný profil už prošel', () => {
    const done = openBusWithGuide();
    done.session.finishGuide(DEFAULT_BUS_SETTINGS);
    expect(openBusWithGuide(new MemoryStorage()).session.guideOpen()).toBe(true);
  });

  it('s poškozeným uloženým nastavením se otevře průvodce', () => {
    const broken = [
      '{nejde přečíst',
      '[]',
      '"10"',
      JSON.stringify({ maxNumber: 15, answerInput: 'keypad' }),
      JSON.stringify({ maxNumber: 10, answerInput: 'voice' }),
      JSON.stringify({ maxNumber: 20 }),
    ];
    for (const saved of broken) {
      const storage = new MemoryStorage();
      storage.data.set(BUS_SETTINGS_KEY, saved);
      const bus = openBusWithGuide(storage);
      expect(bus.session.guideOpen(), saved).toBe(true);
      expect(kindsOf(bus.changes), saved).toEqual(['guideOpened']);
    }
  });

  it('po dokončení průvodce se poškozené nastavení přepíše platným a příště se průvodce neotevře', () => {
    const storage = new MemoryStorage();
    storage.data.set(BUS_SETTINGS_KEY, '{nejde přečíst');
    openBusWithGuide(storage).session.finishGuide({ maxNumber: 20, answerInput: 'keypad' });
    expect(openBusWithGuide(storage).session.guideOpen()).toBe(false);
  });

  it('nečitelné úložiště se bere jako první spuštění a hra nespadne', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    expect(() => openBusWithGuide(storage)).not.toThrow();
    expect(openBusWithGuide(storage).session.guideOpen()).toBe(true);
  });

  it('během průvodce podržení kolečka nic neotevře, domeček nejde použít a odpovědi se nepočítají', () => {
    const bus = openBusWithGuide();
    bus.gear.hold();
    expect(bus.session.settingsOpen()).toBe(false);
    expect(bus.session.homeAvailable()).toBe(false);
    expect(bus.session.answer(0)).toBe('ignored');
    expect(kindsOf(bus.changes)).toEqual(['guideOpened']);
  });

  it('po dokončení průvodce jde kolečko zase podržet a domeček použít', () => {
    const bus = openBusWithGuide();
    bus.session.finishGuide(DEFAULT_BUS_SETTINGS);
    expect(bus.session.homeAvailable()).toBe(true);
    bus.gear.hold();
    expect(bus.session.settingsOpen()).toBe(true);
  });
});

describe('#207 AC2: kroky průvodce jako v Počítání', () => {
  it('průvodce má krok na každou řadu nastavení shora dolů a nakonec shrnutí', () => {
    const steps = Array.from({ length: LAST_GUIDE_STEP }, (_, index) => index + 1);
    expect(steps.map(lineOfStep)).toEqual([...BUS_SETTINGS_ROWS.map((row) => row.kind), 'summary']);
    expect(steps.map(lineOfStep)).toEqual(['maxNumber', 'answerInput', 'summary']);
    expect(rowOfStep(LAST_GUIDE_STEP)).toBeNull();
  });

  it('začíná na 1. kroku „Do kolika“ s předvyplněným výchozím nastavením', () => {
    const state = startBusGuide();
    expect(state.step).toBe(1);
    expect(state.choice).toEqual(DEFAULT_BUS_SETTINGS);
    expect(stepIndicatorText(state)).toBe(`1 / ${LAST_GUIDE_STEP}`);
  });

  it('„Další“ jde o krok dál až na shrnutí, „Zpět“ o krok zpět, na 1. kroku Zpět není', () => {
    const first = startBusGuide();
    expect(hasBackButton(first)).toBe(false);
    expect(previousStep(first)).toEqual(first);
    const second = nextStep(first, 0);
    expect(second.step).toBe(2);
    expect(hasBackButton(second)).toBe(true);
    expect(previousStep(second).step).toBe(1);
    const summary = toSummary(first);
    expect(summary.step).toBe(LAST_GUIDE_STEP);
    expect(nextStep(summary, 10).step).toBe(LAST_GUIDE_STEP);
  });

  it('na krocích řad je vpravo „Další“, na shrnutí „Začít hrát“; Přeskočit není nikde', () => {
    let state = startBusGuide();
    for (let step = 1; step < LAST_GUIDE_STEP; step += 1) {
      expect(rightButton(state), `krok ${step}`).toBe('next');
      state = nextStep(state, 0);
    }
    expect(rightButton(state)).toBe('startPlaying');
    for (const language of ['cs', 'en'] as const) {
      expect(Object.keys(busTexts(language).guideButtons).sort()).toEqual(
        ['back', 'next', 'startPlaying'].sort(),
      );
    }
  });

  it('na kroku řady je ta řada v rámečku a jde měnit, ostatní jsou ztlumené a nereagují', () => {
    const first = startBusGuide();
    expect(guideRowStyle(first, 'maxNumber')).toEqual({ opacity: 1, framed: true, tappable: true });
    expect(guideRowStyle(first, 'answerInput').tappable).toBe(false);
    expect(guideRowStyle(first, 'answerInput').opacity).toBeLessThan(1);
    expect(chooseGuideOption(first, { answerInput: 'writing' })).toEqual(first);
    expect(chooseGuideOption(first, { maxNumber: 20 }).choice.maxNumber).toBe(20);
    const second = nextStep(first, 0);
    expect(guideRowStyle(second, 'answerInput').framed).toBe(true);
    expect(chooseGuideOption(second, { answerInput: 'writing' }).choice.answerInput).toBe(
      'writing',
    );
  });

  it('na shrnutí jsou všechny řady vidět naplno bez rámečku a jdou měnit', () => {
    const summary = toSummary(startBusGuide());
    for (const row of BUS_SETTINGS_ROWS) {
      expect(guideRowStyle(summary, row.kind)).toEqual({
        opacity: 1,
        framed: false,
        tappable: true,
      });
    }
    expect(chooseGuideOption(summary, { maxNumber: 20 }).choice.maxNumber).toBe(20);
  });

  it('každý krok má v každém jazyce dvě věty: vysvětlení a jednu radu', () => {
    for (const language of ['cs', 'en'] as const) {
      for (let step = 1; step <= LAST_GUIDE_STEP; step += 1) {
        const sentences = stepSentences(step, busTexts(language));
        expect(sentences, `${language} krok ${step}`).toHaveLength(2);
        for (const sentence of sentences) {
          expect(sentence.trim(), `${language} krok ${step}`).not.toBe('');
        }
      }
    }
  });

  it('„Začít hrát“ hned po příchodu na shrnutí nereaguje (dvojí ťuknutí na „Další“)', () => {
    const summary = toSummary(startBusGuide(), 1000);
    expect(canStartPlaying(summary, 1000 + START_PLAYING_GUARD_MS - 1)).toBe(false);
    expect(finishBusGuide(summary, 1000 + START_PLAYING_GUARD_MS - 1)).toBeNull();
    expect(finishBusGuide(summary, 1000 + START_PLAYING_GUARD_MS)).toEqual(DEFAULT_BUS_SETTINGS);
  });

  it('„Začít hrát“ nejde na kroku řady', () => {
    expect(finishBusGuide(startBusGuide(), 10_000)).toBeNull();
  });
});

describe('#207 AC4: po dokončení se nastavení uloží a hra začne první zastávkou', () => {
  it('výchozí nastavení bez změny se po „Začít hrát“ uloží do profilu', () => {
    const bus = openBusWithGuide();
    const settings = finishBusGuide(toSummary(startBusGuide()), START_PLAYING_GUARD_MS);
    expect(settings).not.toBeNull();
    bus.session.finishGuide(settings ?? DEFAULT_BUS_SETTINGS);
    expect(bus.storage.data.has(BUS_SETTINGS_KEY)).toBe(true);
    expect(loadBusSettings(bus.storage)).toEqual(DEFAULT_BUS_SETTINGS);
  });

  it('zvolené nastavení se uloží a platí: do 20 má autobus 20 míst a odpovídá se psaním', () => {
    const bus = openBusWithGuide();
    let state = chooseGuideOption(startBusGuide(), { maxNumber: 20 });
    state = chooseGuideOption(nextStep(state, 0), { answerInput: 'writing' });
    const chosen = finishBusGuide(nextStep(state, 0), START_PLAYING_GUARD_MS) as BusSettings;
    bus.session.finishGuide(chosen);
    expect(loadBusSettings(bus.storage)).toEqual({ maxNumber: 20, answerInput: 'writing' });
    expect(bus.session.settings()).toEqual({ maxNumber: 20, answerInput: 'writing' });
    expect(bus.session.seatCount()).toBe(20);
  });

  it('po „Začít hrát“ se průvodce zavře a autobus přijede na první zastávku, kterou jde vyřešit', () => {
    const bus = openBusWithGuide();
    bus.session.finishGuide(DEFAULT_BUS_SETTINGS);
    expect(bus.session.guideOpen()).toBe(false);
    expect(kindsOf(bus.changes)).toEqual(['guideOpened', 'guideClosed', 'stopStarted']);
    for (let step = 0; step < 200 && !bus.session.countingDone(); step += 1) {
      bus.timers.advance(100);
    }
    expect(bus.session.answer(passengersAfter(bus.session.stop()))).toBe('correct');
  });

  it('druhé „Začít hrát“ ani dokončení bez otevřeného průvodce nic nezmění', () => {
    const bus = openBusWithGuide();
    bus.session.finishGuide(DEFAULT_BUS_SETTINGS);
    bus.session.finishGuide({ maxNumber: 20, answerInput: 'writing' });
    expect(bus.session.settings()).toEqual(DEFAULT_BUS_SETTINGS);
    expect(kindsOf(bus.changes).filter((kind) => kind === 'stopStarted')).toHaveLength(1);
  });

  it('když se nastavení nedá uložit, hra jede se zvoleným nastavením a hráč nevidí chybu', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const bus = openBusWithGuide(storage);
    expect(() => bus.session.finishGuide({ maxNumber: 20, answerInput: 'keypad' })).not.toThrow();
    expect(bus.session.seatCount()).toBe(20);
    expect(kindsOf(bus.changes)).toContain('stopStarted');
  });
});
