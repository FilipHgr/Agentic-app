import { describe, expect, it } from 'vitest';

import { GOAL_MELODY_END_MS, MARKER_ARRIVAL_MS } from '../../src/shared/logic/mapAnimation';
import { createMapCardFlow } from '../../src/shared/logic/mapCardFlow';
import type { MapCardFlow } from '../../src/shared/logic/mapCardFlow';
import type { MapSoundName } from '../../src/shared/logic/mapSounds';
import { MAP_SHOW_MS, MAP_STEPS } from '../../src/shared/logic/progressMap';
import type { KeyValueStorage } from '../../src/shared/storage/keyValueStorage';
import {
  LEGACY_MAP_GAME_ID,
  MAP_PROGRESS_AREA,
  openMapProgress,
} from '../../src/shared/storage/mapProgressStorage';
import { openProfiles } from '../../src/shared/storage/profileStorage';
import type { ProfileStore } from '../../src/shared/storage/profileStorage';
import { DeviceStorage } from './profileFixtures';

/**
 * Testy k #212 AC3–AC5 pro mapu postupu společnou Počítání, Porovnávání
 * a Autobusu (`mapCardFlow.ts`): mapa dál chodí po krocích, v cíli slaví,
 * ale neukáže ani nedá klíč ani půlku klíče. Staré záznamy klíčů
 * v úložišti profilu (oblast `shared-keys`, záznamy `earned` a `spent`,
 * schválně opsané, kód, který je zapisoval, ve hře už není) mapě nevadí
 * a nemažou se. Ani rozbité úložiště hráči chybu neukáže.
 */

const OLD_KEYS_AREA = 'shared-keys';

class Clock {
  private nowMs = 0;
  private nextId = 0;
  private readonly pending = new Map<number, { dueMs: number; callback: () => void }>();

  readonly after = (ms: number, callback: () => void): (() => void) => {
    const id = this.nextId;
    this.nextId += 1;
    this.pending.set(id, { dueMs: this.nowMs + ms, callback });
    return () => {
      this.pending.delete(id);
    };
  };

  advance(ms: number): void {
    const endMs = this.nowMs + ms;
    for (;;) {
      const next = [...this.pending.entries()]
        .map(([id, entry]) => ({ id, ...entry }))
        .sort((a, b) => a.dueMs - b.dueMs || a.id - b.id)[0];
      if (next === undefined || next.dueMs > endMs) {
        break;
      }
      this.pending.delete(next.id);
      this.nowMs = next.dueMs;
      next.callback();
    }
    this.nowMs = endMs;
  }
}

interface GameCard {
  readonly flow: MapCardFlow;
  readonly clock: Clock;
  readonly sounds: MapSoundName[];
}

/** Hra s kartou mapy nad úložištěm `shared` (mapa profilu) a `legacy` (stará mapa Počítání). */
function launchOn(shared: KeyValueStorage, legacy?: KeyValueStorage): GameCard {
  const clock = new Clock();
  const sounds: MapSoundName[] = [];
  const flow = createMapCardFlow({
    mapProgress: openMapProgress(shared, legacy),
    timers: clock,
    playSound: (name) => sounds.push(name),
    events: { onShown: () => undefined, onStarsLanded: () => undefined, onHidden: () => undefined },
  });
  return { flow, clock, sounds };
}

function launchGame(page: ProfileStore): GameCard {
  return launchOn(page.gameStorage(MAP_PROGRESS_AREA), page.gameStorage(LEGACY_MAP_GAME_ID));
}

/** Profil s mapou těsně před cílem. */
function pageBeforeGoal(): ProfileStore {
  const page = openProfiles(new DeviceStorage());
  openMapProgress(page.gameStorage(MAP_PROGRESS_AREA)).save({
    step: MAP_STEPS - 1,
    completedMaps: 0,
  });
  return page;
}

describe('#212 AC3: mapa postupu chodí dál, ale klíč neukáže ani nedá', () => {
  it('mapa po dosažení cíle neukazuje klíč: zazní jen melodie cíle a karta nic navíc nenese', () => {
    const game = launchGame(pageBeforeGoal());
    game.flow.step();
    game.flow.show();

    expect(game.flow.shownMove(), 'karta ukáže jen krok do cíle').toEqual({
      from: MAP_STEPS - 1,
      to: MAP_STEPS,
      reachedGoal: true,
      theme: 'island',
    });
    game.clock.advance(MAP_SHOW_MS);
    expect(game.sounds).toEqual(['mapGoal']);
  });

  it('krok mimo cíl posune značku se zvukem kroku', () => {
    const game = launchGame(openProfiles(new DeviceStorage()));
    game.flow.step();
    game.flow.show();
    expect(game.flow.shownMove()).toMatchObject({ from: 0, to: 1, reachedGoal: false });
    game.clock.advance(MAP_SHOW_MS);
    expect(game.sounds).toEqual(['mapStep']);
  });

  it('cíl se oslaví a kartu jde zavřít ťuknutím hned, jak melodie cíle dozní', () => {
    const game = launchGame(pageBeforeGoal());
    game.flow.step();
    game.flow.show();
    expect(GOAL_MELODY_END_MS, 'melodie začne, až značka dojde').toBeGreaterThan(MARKER_ARRIVAL_MS);
    game.clock.advance(GOAL_MELODY_END_MS - 1);
    expect(game.flow.tap()).toBe('tooEarly');
    game.clock.advance(1);
    expect(game.flow.tap()).toBe('closed');
  });

  it('dokončená mapa se započte a další řada začne novou mapu od startu', () => {
    const page = pageBeforeGoal();
    const game = launchGame(page);
    game.flow.step();
    game.flow.show();
    game.clock.advance(MAP_SHOW_MS);
    expect(game.flow.mapProgress()).toEqual({ step: MAP_STEPS, completedMaps: 1 });
    game.flow.step();
    game.flow.show();
    expect(game.flow.shownMove()).toMatchObject({ from: 0, to: 1, reachedGoal: false });
  });

  it('za celou mapu zazní jen kroky a melodie cíle, žádný zvuk klíče', () => {
    // Kartu mapy (`mapCardFlow`) mají Počítání, Porovnávání i Autobus.
    const game = launchGame(openProfiles(new DeviceStorage()));
    for (let row = 0; row < MAP_STEPS; row += 1) {
      game.flow.step();
      game.flow.show();
      game.clock.advance(MAP_SHOW_MS);
    }
    expect(game.sounds).toEqual([...Array<string>(MAP_STEPS - 1).fill('mapStep'), 'mapGoal']);
  });
});

describe('#212 AC4: staré záznamy klíčů v úložišti mapě nevadí a nemažou se', () => {
  it('se starými i poškozenými záznamy klíčů mapa dojde do cíle bez klíče a záznamy zůstanou', () => {
    for (const earned of [JSON.stringify({ completedMaps: 3 }), '{nesmysl', 'null']) {
      const page = pageBeforeGoal();
      const keys = page.gameStorage(OLD_KEYS_AREA);
      keys.setItem('earned', earned);
      keys.setItem('spent', '[[[');

      const game = launchGame(page);
      game.flow.step();
      game.flow.show();
      game.clock.advance(MAP_SHOW_MS);

      expect(game.sounds, earned).toEqual(['mapGoal']);
      expect(game.flow.mapProgress(), earned).toEqual({ step: MAP_STEPS, completedMaps: 1 });
      expect(keys.getItem('earned'), `${earned}: záznam se nesmazal`).toBe(earned);
      expect(keys.getItem('spent'), `${earned}: záznam se nesmazal`).toBe('[[[');
    }
  });
});

describe('#212 AC5: ani rozbité nebo plné úložiště hráči chybu neukáže', () => {
  const broken: KeyValueStorage = {
    getItem: () => {
      throw new Error('úložiště je zakázané');
    },
    setItem: () => {
      throw new Error('úložiště je zakázané');
    },
  };
  const full: KeyValueStorage = {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('plné úložiště', 'QuotaExceededError');
    },
    trySetItem: () => false,
  };

  it('s rozbitým i plným úložištěm mapa dojde do cíle a oslaví ho bez chyby', () => {
    for (const [name, storage] of [
      ['rozbité', broken],
      ['plné', full],
    ] as const) {
      const game = launchOn(storage, storage);
      expect(() => {
        for (let row = 0; row < MAP_STEPS; row += 1) {
          game.flow.step();
          game.flow.show();
          game.clock.advance(MAP_SHOW_MS);
        }
      }, name).not.toThrow();
      expect(game.sounds.at(-1), name).toBe('mapGoal');
      expect(game.sounds, name).not.toContain('keyReward');
    }
  });
});
