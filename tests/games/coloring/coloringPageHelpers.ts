/**
 * Pomůcky pro testy Omalovánek se skutečnou sadou a správou profilů.
 * Do #212 sloužily testům zámků a klíčů (#140); zámky i klíče jsou od #212
 * pryč, všechny omalovánky jsou odemčené od začátku.
 *
 * Zařízení (`ColoringDevice`) má `localStorage` (`DeviceStorage`) a záznamy
 * her v IndexedDB (polička v paměti `MemoryRecordsShelf`). Jedno „načtení
 * stránky“ je `loadPage(device)`: správa profilů nad stejnými daty
 * (`openProfiles(storage, memoryProfileRecords(shelf))`), úložiště a album
 * Omalovánek aktivního profilu. Dva panely jsou dvě načtení stránky nad
 * stejným zařízením.
 *
 * Testy pracují se skutečnou sadou (`COLORING_PICTURES`, od #151 papír
 * a 11 omalovánek, od #152 papír a 16 omalovánek na 2 stránkách výběru).
 * Obrys mají všechny zkušební (`twoHalves()`).
 */

import { expect } from 'vitest';

import { readAlbum, removeAlbumEntry } from '../../../src/games/coloring/logic/album';
import type { AlbumPicture } from '../../../src/games/coloring/logic/album';
import { startPictureChoice } from '../../../src/games/coloring/logic/pictureChoice';
import type { PictureChoice, PreviewTap } from '../../../src/games/coloring/logic/pictureChoice';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import { openColoring, pageKeyOf } from '../../../src/games/coloring/logic/savedPicture';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import { HOLD_TO_GO_HOME_MS } from '../../../src/shared/logic/homeButton';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';
import {
  createMemoryRecordsShelf,
  memoryProfileRecords,
} from '../../../src/shared/storage/profileRecords';
import type { GameRecords, MemoryRecordsShelf } from '../../../src/shared/storage/profileRecords';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import type { ProfileStore } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import { fillAlbum, paintLeft } from './albumHelpers';
import { PLACES_PER_PICKER_PAGE, tapSetPreview } from './pictureChoiceHelpers';
import { twoHalves } from './savedPictureHelpers';

/** Označení Omalovánek; úložiště a záznamy hry jsou pod ním. */
const COLORING = 'coloring';

/** Omalovánka sady podle označení. */
export function pictureOf(id: string): PictureIdentity {
  const picture = COLORING_PICTURES.find((each) => each.id === id);
  if (picture === undefined) {
    throw new Error(`v sadě chybí omalovánka ${id}`);
  }
  return picture;
}

/** Místo omalovánky v sadě (0 je 1. náhled 1. stránky). */
function setIndexOf(id: string): number {
  const index = COLORING_PICTURES.findIndex((each) => each.id === id);
  if (index < 0) {
    throw new Error(`v sadě chybí omalovánka ${id}`);
  }
  return index;
}

/**
 * Místo náhledu omalovánky na její stránce výběru (0–11, #150), jak ho
 * hlásí `PreviewTap.index`. Do #152 byla celá sada na 1. stránce a místo
 * bylo rovnou pořadí v sadě.
 */
export function previewIndexOf(id: string): number {
  return setIndexOf(id) % PLACES_PER_PICKER_PAGE;
}

/** Omalovánky sady i s (zkušebním) obrysem, jak je scéna dá albu. */
export function setPictures(): AlbumPicture[] {
  const regions = twoHalves();
  return COLORING_PICTURES.map((identity) => ({ identity, regions }));
}

/** Zařízení s `localStorage` a IndexedDB v paměti. */
export interface ColoringDevice {
  readonly storage: DeviceStorage;
  readonly shelf: MemoryRecordsShelf;
}

export function coloringDevice(): ColoringDevice {
  return { storage: new DeviceStorage(), shelf: createMemoryRecordsShelf() };
}

/** Jedno načtení stránky: aktivní profil, jeho úložiště a album Omalovánek. */
export interface ColoringPage {
  readonly store: ProfileStore;
  readonly storage: KeyValueStorage;
  readonly records: GameRecords;
}

export function loadPage(device: ColoringDevice): ColoringPage {
  const store = openProfiles(device.storage, memoryProfileRecords(device.shelf));
  return pageOfStore(store);
}

/** Úložiště a album aktivního profilu správy profilů `store`. */
export function pageOfStore(store: ProfileStore): ColoringPage {
  return {
    store,
    storage: store.gameStorage(COLORING),
    records: store.gameRecords(COLORING),
  };
}

/** Zkušební hodiny výběru v ms; jdou jen dopředu. */
const clock = { now: 0 };

export function choiceClock(): number {
  return clock.now;
}

/** Posune zkušební hodiny výběru o `ms`. */
export function advanceChoiceClock(ms: number): void {
  clock.now += ms;
}

/** Výběr nad celou sadou (bez alba a výměny s ním). */
export function pictureChoice(): PictureChoice {
  return startPictureChoice(COLORING_PICTURES, { now: choiceClock });
}

/** Výběr s albem a výměnou stránky s albem (Malovat dál, #131). */
export function choiceWithAlbum(page: ColoringPage): PictureChoice {
  return startPictureChoice(COLORING_PICTURES, {
    now: choiceClock,
    records: page.records,
    storage: page.storage,
    albumPictures: setPictures(),
  });
}

/**
 * Dítě ťukne na náhled omalovánky `id`. Od #152 jsou omalovánky 13–17 na
 * 2. stránce: když není na stránce, která je vidět, dítě ji nejdřív
 * nalistuje (`tapSetPreview`).
 */
export function tapPicture(choice: PictureChoice, id: string): PreviewTap {
  return tapSetPreview(choice, setIndexOf(id));
}

/** Malování otevírané omalovánky se ukáže a dítě se domečkem vrátí na výběr. */
export function paintAndReturn(choice: PictureChoice): void {
  choice.paintingShown();
  clock.now += HOLD_TO_GO_HOME_MS;
  expect(choice.holdHome(), 'domeček v malování vede na výběr').toBe('toPicker');
}

/** Omalovánka `id` má rozmalovanou stránku s tahem v levé polovině. */
export function paintPage(page: ColoringPage, id: string): void {
  const game = openColoring({
    regions: twoHalves(),
    picture: pictureOf(id),
    storage: page.storage,
  });
  paintLeft(game, 2);
  game.suspend();
}

/** Omalovánka `id` má uloženou stránku jen s vybranou barvou, bez tahu. */
export function colorOnlyPage(page: ColoringPage, id: string): void {
  const game = openColoring({
    regions: twoHalves(),
    picture: pictureOf(id),
    storage: page.storage,
  });
  game.tapColor(3);
  game.suspend();
}

/** Dítě stránku omalovánky `id` smaže (stránka bez záznamu). */
export function clearPage(page: ColoringPage, id: string): void {
  page.storage.setItem(pageKeyOf(pictureOf(id)), '');
}

/** V albu je obrázek omalovánky `id`. */
export async function photograph(page: ColoringPage, id: string): Promise<void> {
  await fillAlbum(page.records, 1, pictureOf(id), COLORING_PICTURES);
}

/** Dítě smaže z alba všechny obrázky omalovánky `id`. */
export async function removeFromAlbum(page: ColoringPage, id: string): Promise<void> {
  const album = await readAlbum(page.records, setPictures());
  if (album.status !== 'read') {
    throw new Error('album nejde přečíst');
  }
  for (const entry of album.entries.filter((each) => each.picture.id === id)) {
    expect(await removeAlbumEntry(page.records, entry.recordId), `smazání ${id}`).toBe('removed');
  }
}

/** Album, které při čtení skončí „nedostupné“ (jako zakázaná IndexedDB). */
export const UNAVAILABLE_ALBUM: GameRecords = {
  list: () => Promise.resolve({ status: 'unavailable' }),
  add: () => Promise.resolve({ status: 'unavailable' }),
  remove: () => Promise.resolve('unavailable'),
};

/** Obsah `localStorage` zařízení (pro „nic se nezměnilo“). */
export function snapshotOf(device: ColoringDevice): Record<string, string> {
  return device.storage.snapshot();
}
