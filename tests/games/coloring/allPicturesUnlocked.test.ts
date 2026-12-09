import { describe, expect, it } from 'vitest';

import { readAlbum } from '../../../src/games/coloring/logic/album';
import { COLORING_GAME_AREA_FIT } from '../../../src/games/coloring/logic/coloringLayout';
import { startPictureChoice } from '../../../src/games/coloring/logic/pictureChoice';
import { layoutPicker } from '../../../src/games/coloring/logic/pickerLayout';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import { openColoring } from '../../../src/games/coloring/logic/savedPicture';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';
import { viewportOf } from '../../shared/viewportFixtures';
import { COLORING_WINDOWS } from './coloringLayoutScenes';
import {
  choiceClock,
  choiceWithAlbum,
  coloringDevice,
  loadPage,
  paintPage,
  photograph,
  pictureChoice,
  pictureOf,
  setPictures,
  tapPicture,
} from './coloringPageHelpers';
import type { ColoringPage } from './coloringPageHelpers';
import { CHRISTMAS_SET_IDS } from './realPicturesHelpers';
import { paintedPixels, twoHalves } from './savedPictureHelpers';

/**
 * Testy k #212: zámky omalovánek a klíče jsou pryč.
 * - AC1: všechny omalovánky jsou odemčené od začátku, ťuknutí na
 *   kteroukoli otevře malování.
 * - AC2: výběr nemá ukazatel klíčů ani nic jiného s klíčem.
 * - AC4: staré záznamy odemčení a klíčů v úložišti profilu hře nevadí
 *   (nic nespadne, nic se neukáže), rozmalované stránky a album zůstanou.
 * - AC5: ani rozbité nebo plné úložiště hráči nevyhodí chybu.
 *
 * Staré záznamy jsou schválně opsané, jak je hra do #212 ukládala
 * (`pictureUnlocks` v úložišti Omalovánek, `earned` a `spent` v oblasti
 * `shared-keys`), protože kód, který je zapisoval, už ve hře není.
 */

/** Oblast a záznamy klíčů, jak je hra ukládala do #212. */
const OLD_KEYS_AREA = 'shared-keys';
const OLD_EARNED_KEY = 'earned';
const OLD_SPENT_KEY = 'spent';
const OLD_UNLOCKS_KEY = 'pictureUnlocks';

/** Profil, kterému do #212 hra uložila klíče a odemčení (platné i poškozené záznamy). */
function seedOldKeyRecords(page: ColoringPage, records: 'valid' | 'garbage'): void {
  const keys = page.store.gameStorage(OLD_KEYS_AREA);
  if (records === 'valid') {
    keys.setItem(OLD_EARNED_KEY, JSON.stringify({ completedMaps: 5 }));
    keys.setItem(OLD_SPENT_KEY, JSON.stringify({ items: ['coloring:car'] }));
    page.storage.setItem(OLD_UNLOCKS_KEY, JSON.stringify({ free: ['car'], checked: ['fish'] }));
  } else {
    keys.setItem(OLD_EARNED_KEY, '{nesmysl');
    keys.setItem(OLD_SPENT_KEY, '[[[');
    page.storage.setItem(OLD_UNLOCKS_KEY, 'null');
  }
}

/** Dítě na novém výběru ťukne na omalovánku `id`; vrátí, co se stalo. */
function tapOnFreshChoice(id: string): string {
  const choice = pictureChoice();
  const tap = tapPicture(choice, id);
  return tap.kind === 'open' ? `${tap.picture.id} otevřena` : tap.kind;
}

/** Úložiště, které při každém čtení i zápisu vyhodí výjimku (zakázané úložiště v Safari). */
const BROKEN_STORAGE: KeyValueStorage = {
  getItem: () => {
    throw new Error('úložiště je zakázané');
  },
  setItem: () => {
    throw new Error('úložiště je zakázané');
  },
};

/** Plné úložiště: čte normálně, žádný zápis se nevejde. */
function fullStorage(): KeyValueStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: () => {
      throw new DOMException('plné úložiště', 'QuotaExceededError');
    },
    trySetItem: () => false,
  };
}

describe('#212 AC1: všechny omalovánky jsou odemčené od začátku', () => {
  it('všechny omalovánky jsou odemčené od začátku: ťuknutí na kteroukoli otevře malování', () => {
    for (const picture of COLORING_PICTURES) {
      expect(tapOnFreshChoice(picture.id), picture.id).toBe(`${picture.id} otevřena`);
    }
  });

  it('po otevření se ukáže malování právě té omalovánky, na kterou dítě ťuklo', () => {
    const choice = pictureChoice();
    tapPicture(choice, 'owl');
    expect(choice.screen()).toEqual({ kind: 'opening', picture: pictureOf('owl') });
  });

  it('nový profil nemusí nic odemykat: první ťuknutí na poslední omalovánku sady ji otevře', () => {
    const last = COLORING_PICTURES[COLORING_PICTURES.length - 1];
    if (last === undefined) {
      throw new Error('sada je prázdná');
    }
    const choice = choiceWithAlbum(loadPage(coloringDevice()));
    expect(tapPicture(choice, last.id).kind).toBe('open');
  });
});

describe('#218 AC1: vánoční omalovánky jsou otevřené od začátku, bez zámku (#212)', () => {
  it('ťuknutí na stromeček, skřítka nebo dáreček na novém profilu omalovánku hned otevře', () => {
    for (const id of CHRISTMAS_SET_IDS) {
      expect(tapOnFreshChoice(id), id).toBe(`${id} otevřena`);
    }
  });

  it('stromeček, skřítek a dáreček se otevřou i se starými záznamy klíčů v úložišti', () => {
    for (const records of ['valid', 'garbage'] as const) {
      const device = coloringDevice();
      seedOldKeyRecords(loadPage(device), records);
      for (const id of CHRISTMAS_SET_IDS) {
        const choice = choiceWithAlbum(loadPage(device));
        expect(tapPicture(choice, id).kind, `${id}, staré záznamy ${records}`).toBe('open');
      }
    }
  });
});

describe('#212 AC2: výběr neukazuje klíč', () => {
  it('rozložení výběru nemá v žádném okně ukazatel klíčů ani místo pro klíč v zámku', () => {
    for (const window of COLORING_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), COLORING_GAME_AREA_FIT);
      for (const pictureCount of [COLORING_PICTURES.length, 12]) {
        const layout = layoutPicker(area, { pictureCount });
        // Ukazatel klíčů kreslila jen scéna (Phaser), bez prohlížeče jde
        // ověřit jen to, že pro něj rozložení výběru nemá žádné místo.
        const parts = Object.keys(layout).filter((name) => /key|lock/i.test(name));
        expect(parts, `${window.name}, ${pictureCount} omalovánek`).toEqual([]);
      }
    }
  });
});

describe('#212 AC4: staré záznamy klíčů v úložišti hře nevadí', () => {
  it('staré záznamy klíčů v úložišti hře nevadí: všechny omalovánky se otevřou', () => {
    for (const records of ['valid', 'garbage'] as const) {
      const device = coloringDevice();
      seedOldKeyRecords(loadPage(device), records);
      for (const picture of COLORING_PICTURES) {
        const choice = choiceWithAlbum(loadPage(device));
        expect(tapPicture(choice, picture.id).kind, `${records}: ${picture.id}`).toBe('open');
      }
    }
  });

  it('rozmalovaná stránka zůstane rozmalovaná a staré záznamy se nemažou ani nepřepisují', () => {
    const device = coloringDevice();
    const page = loadPage(device);
    seedOldKeyRecords(page, 'garbage');
    paintPage(page, 'car');
    const before = device.storage.snapshot();

    const choice = choiceWithAlbum(loadPage(device));
    tapPicture(choice, 'fish');

    const car = openColoring({
      regions: twoHalves(),
      picture: pictureOf('car'),
      storage: loadPage(device).storage,
    });
    expect(paintedPixels(car, twoHalves()), 'stránka auta je rozmalovaná').toBeGreaterThan(0);
    expect(device.storage.snapshot(), 'nic se nesmazalo ani nepřepsalo').toEqual(before);
  });

  it('obrázky v albu zůstanou i se starými záznamy klíčů', async () => {
    const device = coloringDevice();
    const page = loadPage(device);
    seedOldKeyRecords(page, 'valid');
    await photograph(page, 'dog');

    const album = await readAlbum(loadPage(device).records, setPictures());

    expect(album.status).toBe('read');
    expect(album.status === 'read' ? album.entries.map((entry) => entry.picture.id) : []).toEqual([
      'dog',
    ]);
  });
});

describe('#212 AC5: hráč nikdy nevidí chybu, ani s rozbitým nebo plným úložištěm', () => {
  it('s úložištěm, které při čtení i zápisu selže, se omalovánky otevřou bez chyby', () => {
    for (const picture of COLORING_PICTURES) {
      const choice = startPictureChoice(COLORING_PICTURES, {
        now: choiceClock,
        storage: BROKEN_STORAGE,
        albumPictures: setPictures(),
      });
      expect(() => tapPicture(choice, picture.id), picture.id).not.toThrow();
      expect(choice.screen(), picture.id).toEqual({ kind: 'opening', picture });
    }
  });

  it('s plným úložištěm se omalovánky otevřou bez chyby', () => {
    const storage = fullStorage();
    for (const picture of COLORING_PICTURES) {
      const choice = startPictureChoice(COLORING_PICTURES, {
        now: choiceClock,
        storage,
        albumPictures: setPictures(),
      });
      expect(tapPicture(choice, picture.id).kind, picture.id).toBe('open');
    }
  });
});
