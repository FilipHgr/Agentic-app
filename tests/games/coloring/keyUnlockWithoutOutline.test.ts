import { afterEach, describe, expect, it, vi } from 'vitest';

import { readAlbum } from '../../../src/games/coloring/logic/album';
import {
  openPictureLocks,
  unlockPaintedPictures,
} from '../../../src/games/coloring/logic/pictureLocks';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import {
  choiceWith,
  completeMaps,
  enterColoring,
  loadPage,
  lockDevice,
  paintPage,
  photograph,
  pictureOf,
  previewIndexOf,
  setPictures,
  tapTwice,
  unlockByTap,
} from './pictureLocksHelpers';

/**
 * Testy k #211: „Pořád nefunguje to odemykání omalovánek.“ Ve WebKitu
 * (Safari na iPadu) Omalovánky po několika otevřeních narazily na limit
 * paměti pláten, obrys se nepřipravil a klíč omalovánku neodemkl, protože
 * její stránka nebyla zkontrolovaná pro odemčení zdarma (#140 AC2). Při
 * plném úložišti se utracení klíče drželo jen v paměti a po načtení
 * stránky znovu (Safari zahazuje karty) byla omalovánka zase zamčená.
 *
 * - AC1: omalovánka bez připraveného obrysu a bez uložené stránky je
 *   zkontrolovaná hned, album se kontroluje podle označení omalovánky;
 *   rozmalovaná bez obrysu dál čeká na obrys,
 * - AC4: utracení klíče, které se nepodaří uložit, klíč neutratí, zámek se
 *   jen zhoupne a zapíše se varování; totéž varování u odemčení zdarma.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

/** Varování hry tiše zachycená, aby šla zkontrolovat. */
function watchWarnings() {
  return vi.spyOn(console, 'warn').mockImplementation(() => undefined);
}

describe('#211 AC1: klíč odemkne omalovánku i bez připraveného obrysu', () => {
  it('nerozmalovanou omalovánku, jejíž obrys se nepřipravil, klíč odemkne', async () => {
    const device = lockDevice();
    const page = loadPage(device);
    completeMaps(page.keys, 2);
    const locks = await enterColoring(page, { missingOutlines: ['car'] });

    unlockByTap(choiceWith(locks), 'car');

    expect(locks.isLocked(pictureOf('car')), 'auto je odemčené').toBe(false);
    expect(page.keys.balance().wholeKeys, 'klíč se utratil').toBe(0);
  });

  it('když se nepřipraví obrys žádné omalovánky, klíč odemkne kteroukoli nerozmalovanou', async () => {
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    const allIds = COLORING_PICTURES.map((picture) => picture.id);
    const locks = await enterColoring(page, { missingOutlines: allIds });

    unlockByTap(choiceWith(locks), 'owl');

    expect(locks.isLocked(pictureOf('owl'))).toBe(false);
  });

  it('rozmalovaná omalovánka bez obrysu klíč nevezme a odemkne se zdarma, až se obrys připraví', async () => {
    const device = lockDevice();
    const page = loadPage(device);
    paintPage(page, 'fish');
    completeMaps(page.keys, 2);
    const locks = await enterColoring(page, { missingOutlines: ['fish'] });

    const tap = tapTwice(choiceWith(locks), 'fish');

    expect(tap, 'zámek se jen zhoupne').toMatchObject({
      kind: 'locked',
      index: previewIndexOf('fish'),
    });
    expect(page.keys.balance().wholeKeys, 'za rozmalovanou rybku se neplatí').toBe(1);
    const reopened = await enterColoring(loadPage(device));
    expect(reopened.isLocked(pictureOf('fish')), 's obrysem odemčená zdarma').toBe(false);
    expect(loadPage(device).keys.balance().wholeKeys, 'klíč zůstal').toBe(1);
  });

  it('obrázek v albu odemkne omalovánku zdarma, i když se její obrys nepřipravil', async () => {
    const device = lockDevice();
    const page = loadPage(device);
    await photograph(page, 'butterfly');
    completeMaps(page.keys, 2);

    const locks = await enterColoring(page, { missingOutlines: ['butterfly'] });

    expect(locks.isLocked(pictureOf('butterfly')), 'motýl je odemčený bez klíče').toBe(false);
    expect(page.keys.balance().wholeKeys, 'klíč zůstal').toBe(1);
  });

  it('nerozmalovaná omalovánka bez obrysu se zkontroluje, i když album nejde přečíst', () => {
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    unlockPaintedPictures({
      storage: page.storage,
      pictures: [],
      withoutOutline: [pictureOf('rocket')],
      album: null,
    });
    const locks = openPictureLocks({
      pictures: COLORING_PICTURES,
      storage: page.storage,
      keyRewards: page.keys,
    });

    unlockByTap(choiceWith(locks), 'rocket');

    expect(locks.isLocked(pictureOf('rocket'))).toBe(false);
  });

  it('obrázek v albu omalovánky s obrysem se pozná jako dřív (podle ověřeného obrázku)', async () => {
    const page = loadPage(lockDevice());
    await photograph(page, 'car');
    const album = await readAlbum(page.records, setPictures());

    unlockPaintedPictures({ storage: page.storage, pictures: setPictures(), album });
    const locks = openPictureLocks({
      pictures: COLORING_PICTURES,
      storage: page.storage,
      keyRewards: page.keys,
    });

    expect(locks.isLocked(pictureOf('car'))).toBe(false);
    expect(locks.isLocked(pictureOf('fish')), 'bez obrázku zůstává zamčená').toBe(true);
  });
});

describe('#211 AC4: plné úložiště klíč neutratí a odemčení se neztratí', () => {
  it('když se utracení klíče nepodaří uložit, klíč zůstane, zámek se jen zhoupne a zapíše se varování', async () => {
    const warn = watchWarnings();
    const device = lockDevice();
    const page = loadPage(device);
    completeMaps(page.keys, 2);
    const locks = await enterColoring(page);
    device.storage.failWrite = () => true;

    const tap = tapTwice(choiceWith(locks), 'car');

    expect(tap, 'animace odemčení se nespustí').toMatchObject({
      kind: 'locked',
      index: previewIndexOf('car'),
    });
    expect(locks.isLocked(pictureOf('car')), 'auto zůstává zamčené').toBe(true);
    expect(page.keys.balance().wholeKeys, 'klíč zůstal').toBe(1);
    expect(warn.mock.calls.flat().join(' '), 'varování s autem').toMatch(/klíč.*car/s);

    device.storage.failWrite = () => false;
    const reloaded = loadPage(device);
    expect(reloaded.keys.balance().wholeKeys, 'po načtení stránky klíč pořád je').toBe(1);
    expect((await enterColoring(reloaded)).isLocked(pictureOf('car'))).toBe(true);
  });

  it('když se úložiště uvolní, stejný klíč auto odemkne', async () => {
    watchWarnings();
    const device = lockDevice();
    const page = loadPage(device);
    completeMaps(page.keys, 2);
    const locks = await enterColoring(page);
    const choice = choiceWith(locks);
    device.storage.failWrite = () => true;
    tapTwice(choice, 'car');

    device.storage.failWrite = () => false;
    unlockByTap(choice, 'car');

    expect(locks.isLocked(pictureOf('car'))).toBe(false);
  });

  it('odemčení, které se uložilo, vydrží načtení stránky znovu', async () => {
    const device = lockDevice();
    const page = loadPage(device);
    completeMaps(page.keys, 2);
    unlockByTap(choiceWith(await enterColoring(page)), 'car');

    const reloaded = loadPage(device);
    const locks = await enterColoring(reloaded);

    expect(locks.isLocked(pictureOf('car')), 'auto je po načtení stránky odemčené').toBe(false);
    expect(reloaded.keys.balance().wholeKeys, 'klíč je utracený').toBe(0);
  });

  it('když se záznam odemčení zdarma nepodaří uložit, zapíše se varování a rozmalovaná omalovánka je odemčená i po načtení stránky', async () => {
    const warn = watchWarnings();
    const device = lockDevice();
    const page = loadPage(device);
    paintPage(page, 'car');
    device.storage.failWrite = () => true;

    const locks = await enterColoring(page);

    expect(locks.isLocked(pictureOf('car')), 'v téže hře odemčené').toBe(false);
    expect(warn.mock.calls.flat().join(' '), 'varování').toMatch(
      /odemčené omalovánky nejde uložit/,
    );
    device.storage.failWrite = () => false;
    const reopened = await enterColoring(loadPage(device));
    expect(reopened.isLocked(pictureOf('car')), 'po načtení stránky se zkontroluje znovu').toBe(
      false,
    );
  });
});
