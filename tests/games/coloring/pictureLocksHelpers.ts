/**
 * Pomůcky pro testy k #140 (zamčené omalovánky odemyká klíč z Počítání).
 *
 * Zařízení (`LockDevice`) má `localStorage` (`DeviceStorage`) a záznamy
 * her v IndexedDB (polička v paměti `MemoryRecordsShelf`). Jedno „načtení
 * stránky“ je `loadPage(device)`: správa profilů nad stejnými daty
 * (`openProfiles(storage, memoryProfileRecords(shelf))`), úložiště a album
 * Omalovánek aktivního profilu a klíče aktivního profilu tak, jak je
 * stránka dá hře (`openKeyRewards(gameStorage(KEY_REWARDS_AREA))`). Dva
 * panely jsou dvě načtení stránky nad stejným zařízením.
 *
 * Půlky klíčů dává Počítání hlášením dokončených map
 * (`keys.reportCompletedMaps`, #139). Testy Omalovánek Počítání
 * nespouštějí (hra smí importovat jen sebe a sdílenou část), hlásí mapy
 * přímo klíčům, jako by dítě hrálo Počítání.
 *
 * Jedno „otevření Omalovánek“ (`enterColoring`) udělá to, co scéna při
 * otevření hry: přečte album, jednou odemkne omalovánky s rozmalovanou
 * stránkou nebo obrázkem v albu (`unlockPaintedPictures`, #140 AC2)
 * a otevře zámky (`openPictureLocks`) nad úložištěm hry a klíči od
 * stránky. Výběr (`startPictureChoice`) dostane zámky volbou `locks`.
 *
 * Testy pracují se skutečnou sadou (`COLORING_PICTURES`, od #151 papír a 11 omalovánek,
 * od #152 papír a 16 omalovánek na 2 stránkách výběru),
 * protože AC1 jmenuje, které tři jsou odemčené. Obrys mají všechny
 * zkušební (`twoHalves()`), logika zámků obrys nezná.
 *
 * Testy neznají klíče záznamů zámků v úložišti: poškozený záznam vznikne
 * přepsáním všeho, co odemykání zapsalo (`damageWritesSince`).
 */

import { expect } from 'vitest';

import { readAlbum, removeAlbumEntry } from '../../../src/games/coloring/logic/album';
import type { AlbumContents, AlbumPicture } from '../../../src/games/coloring/logic/album';
import { startPictureChoice } from '../../../src/games/coloring/logic/pictureChoice';
import type { PictureChoice, PreviewTap } from '../../../src/games/coloring/logic/pictureChoice';
import {
  openPictureLocks,
  unlockPaintedPictures,
} from '../../../src/games/coloring/logic/pictureLocks';
import type { PictureLocks } from '../../../src/games/coloring/logic/pictureLocks';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import { openColoring, pageKeyOf } from '../../../src/games/coloring/logic/savedPicture';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import { HOLD_TO_GO_HOME_MS } from '../../../src/shared/logic/homeButton';
import type { KeyRewards } from '../../../src/shared/logic/keyRewards';
import type { KeyValueStorage } from '../../../src/shared/storage/keyValueStorage';
import { KEY_REWARDS_AREA, openKeyRewards } from '../../../src/shared/storage/keyRewardsStorage';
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

/** Omalovánky odemčené od začátku (#140 AC1), schválně opsané, ne konstanta z kódu. */
export const FREE_IDS: readonly string[] = ['house', 'cat', 'dog'];

/**
 * Zbylých 8 omalovánek sady v pořadí náhledů, na začátku zamčené (#140 AC1).
 * Upraveno k #152 AC3: na konci je navíc 5 nových omalovánek, které jsou
 * také zamčené (celkem 13).
 */
export const LOCKED_IDS: readonly string[] = [
  'car',
  'butterfly',
  'fish',
  'sea',
  'mermaid',
  'rainbow',
  'ornament',
  'unicorn',
  'dinosaur',
  'rocket',
  'tractor',
  'castle',
  'owl',
];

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

/** Omalovánky sady i s (zkušebním) obrysem, jak je scéna dá albu a zámkům. */
export function setPictures(): AlbumPicture[] {
  const regions = twoHalves();
  return COLORING_PICTURES.map((identity) => ({ identity, regions }));
}

/** Zařízení s `localStorage` a IndexedDB v paměti. */
export interface LockDevice {
  readonly storage: DeviceStorage;
  readonly shelf: MemoryRecordsShelf;
}

export function lockDevice(): LockDevice {
  return { storage: new DeviceStorage(), shelf: createMemoryRecordsShelf() };
}

/** Jedno načtení stránky: aktivní profil, jeho úložiště a album Omalovánek a jeho klíče. */
export interface LockPage {
  readonly store: ProfileStore;
  readonly storage: KeyValueStorage;
  readonly records: GameRecords;
  readonly keys: KeyRewards;
}

export function loadPage(device: LockDevice): LockPage {
  const store = openProfiles(device.storage, memoryProfileRecords(device.shelf));
  return pageOfStore(store);
}

/** Úložiště, album a klíče aktivního profilu správy profilů `store`. */
export function pageOfStore(store: ProfileStore): LockPage {
  return {
    store,
    storage: store.gameStorage(COLORING),
    records: store.gameRecords(COLORING),
    keys: openKeyRewards(store.gameStorage(KEY_REWARDS_AREA)),
  };
}

/** Dítě v Počítání dokončí mapy až do `maps` (každá mapa půl klíče). */
export function completeMaps(keys: KeyRewards, maps: number): void {
  for (let completed = 1; completed <= maps; completed += 1) {
    keys.reportCompletedMaps(completed);
  }
}

export interface EnterOptions {
  /** Klíče od stránky; bez volby klíče stránky, `undefined` = stránka žádné nedala. */
  readonly keys?: KeyRewards | undefined;
  /** Album; bez volby album stránky. */
  readonly records?: GameRecords;
  /**
   * Omalovánky, jejichž obrys se nestáhl (scéna je albu nedá). Odemčení
   * zdarma je od #211 dostane zvlášť (`withoutOutline`): bez uložené
   * stránky se zkontrolují, s uloženou stránkou až s obrysem.
   */
  readonly missingOutlines?: readonly string[];
}

/**
 * Dítě ťukne v menu na Omalovánky: scéna přečte album, jednou odemkne
 * rozmalované omalovánky (AC2) a otevře zámky nad úložištěm hry a klíči.
 */
export async function enterColoring(
  page: LockPage,
  options: EnterOptions = {},
): Promise<PictureLocks> {
  const keyRewards = 'keys' in options ? options.keys : page.keys;
  const missing = options.missingOutlines ?? [];
  const pictures = setPictures().filter((picture) => !missing.includes(picture.identity.id));
  const album: AlbumContents = await readAlbum(options.records ?? page.records, pictures);
  const withoutOutline = COLORING_PICTURES.filter((picture) => missing.includes(picture.id));
  unlockPaintedPictures({ storage: page.storage, pictures, withoutOutline, album });
  return openPictureLocks({ pictures: COLORING_PICTURES, storage: page.storage, keyRewards });
}

/** Omalovánky právě otevřené, zatímco scéna ještě připravuje obrysy (#195). */
export interface PreparingColoring {
  /** Zámky, jak je výběr dostane hned při otevření (dítě už může ťukat). */
  readonly locks: PictureLocks;
  /**
   * Scéna připravila všechny obrysy a přečetla album: proběhne odemčení
   * zdarma (#140 AC2) a teprve pak platí, že odemčení zdarma proběhlo.
   */
  finishPreparing(): Promise<void>;
}

/**
 * Dítě ťukne v menu na Omalovánky a výběr je hned vidět, ale scéna ještě
 * několik sekund připravuje obrysy všech omalovánek a čte album (na iPadu
 * 6–11 s, #195). Zámky dostanou, jestli odemčení zdarma už proběhlo,
 * stejně jako je dává scéna (`freeCheckDone`).
 */
export function openColoringWhilePreparing(page: LockPage): PreparingColoring {
  let freeCheckDone = false;
  const locks = openPictureLocks({
    pictures: COLORING_PICTURES,
    storage: page.storage,
    keyRewards: page.keys,
    freeCheckDone: () => freeCheckDone,
  });
  return {
    locks,
    finishPreparing: async () => {
      const pictures = setPictures();
      const album = await readAlbum(page.records, pictures);
      unlockPaintedPictures({ storage: page.storage, pictures, album });
      freeCheckDone = true;
    },
  };
}

/** Které omalovánky sady jsou zamčené (v pořadí náhledů). */
export function lockedIdsOf(locks: PictureLocks): string[] {
  return COLORING_PICTURES.filter((picture) => locks.isLocked(picture)).map(
    (picture) => picture.id,
  );
}

/** Zkušební hodiny výběru v ms; jdou jen dopředu. */
const clock = { now: 0 };

export function lockClock(): number {
  return clock.now;
}

/** Posune zkušební hodiny výběru o `ms` (klíč čeká v zámku 5 s, #159 AC4). */
export function advanceLockClock(ms: number): void {
  clock.now += ms;
}

/** Výběr se zámky nad celou sadou (bez alba a výměny s ním). */
export function choiceWith(locks: PictureLocks): PictureChoice {
  return startPictureChoice(COLORING_PICTURES, { now: lockClock, locks });
}

/** Výběr se zámky, albem a výměnou stránky s albem (Malovat dál, #131). */
export function choiceWithAlbum(page: LockPage, locks: PictureLocks): PictureChoice {
  return startPictureChoice(COLORING_PICTURES, {
    now: lockClock,
    locks,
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

/**
 * Dítě ťukne na zamčenou omalovánku `id` a klíč z ukazatele doletí do
 * jejího zámku (#159 AC2): výběr vrátí `keyToLock` a scéna po letu hlásí
 * `keyLanded`. Selže, když klíč nevyletěl. Vrátí výsledek ťuknutí.
 */
export function sendKeyTo(choice: PictureChoice, id: string): PreviewTap {
  const tap = tapPicture(choice, id);
  expect(tap.kind, `klíč letí do zámku ${id}`).toBe('keyToLock');
  choice.keyLanded();
  return tap;
}

/**
 * Dítě ťukne na omalovánku `id`, a když klíč vyletí do zámku, počká, až
 * doletí, a ťukne na ni podruhé (#159 AC3). Vrátí výsledek posledního
 * ťuknutí (bez klíče v zámku výsledek prvního). Do #159 odemykalo
 * omalovánku jedno ťuknutí (#140 AC5).
 */
export function tapTwice(choice: PictureChoice, id: string): PreviewTap {
  const first = tapPicture(choice, id);
  if (first.kind !== 'keyToLock') {
    return first;
  }
  choice.keyLanded();
  return tapPicture(choice, id);
}

/**
 * Dítě odemkne omalovánku `id` klíčem na výběru a vrátí se na výběr.
 * Od #159 dvěma ťuknutími (první pošle klíč do zámku, druhé odemkne),
 * nahrazuje odemčení jedním ťuknutím z #140 AC5. Selže, když se
 * omalovánka neodemkla.
 */
export function unlockByTap(choice: PictureChoice, id: string): void {
  sendKeyTo(choice, id);
  const tap = tapPicture(choice, id);
  expect(tap.kind, `${id} se odemkne druhým ťuknutím`).toBe('unlocked');
  paintAndReturn(choice);
}

/** Omalovánka `id` má rozmalovanou stránku s tahem v levé polovině. */
export function paintPage(page: LockPage, id: string): void {
  const game = openColoring({
    regions: twoHalves(),
    picture: pictureOf(id),
    storage: page.storage,
  });
  paintLeft(game, 2);
  game.suspend();
}

/** Omalovánka `id` má uloženou stránku jen s vybranou barvou, bez tahu. */
export function colorOnlyPage(page: LockPage, id: string): void {
  const game = openColoring({
    regions: twoHalves(),
    picture: pictureOf(id),
    storage: page.storage,
  });
  game.tapColor(3);
  game.suspend();
}

/** Dítě stránku omalovánky `id` smaže (stránka bez záznamu). */
export function clearPage(page: LockPage, id: string): void {
  page.storage.setItem(pageKeyOf(pictureOf(id)), '');
}

/** V albu je obrázek omalovánky `id`. */
export async function photograph(page: LockPage, id: string): Promise<void> {
  await fillAlbum(page.records, 1, pictureOf(id), COLORING_PICTURES);
}

/** Dítě smaže z alba všechny obrázky omalovánky `id`. */
export async function removeFromAlbum(page: LockPage, id: string): Promise<void> {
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
export function snapshotOf(device: LockDevice): Record<string, string> {
  return device.storage.snapshot();
}

/**
 * Přepíše nesmyslem všechno, co se v `localStorage` od `before` zapsalo
 * nebo změnilo (poškozené záznamy odemčení). Vrátí přepsané klíče.
 */
export function damageWritesSince(device: LockDevice, before: Record<string, string>): string[] {
  const changed = [...device.storage.data.keys()].filter(
    (key) => before[key] !== device.storage.data.get(key),
  );
  for (const key of changed) {
    device.storage.data.set(key, '{nesmysl');
  }
  return changed;
}

/** Klíče, které při každém volání vyhodí výjimku (rozbitá stránka). */
export const THROWING_KEYS: KeyRewards = {
  reportCompletedMaps: () => {
    throw new Error('klíče selhaly');
  },
  balance: () => {
    throw new Error('klíče selhaly');
  },
  spendKey: () => {
    throw new Error('klíče selhaly');
  },
  spentItems: () => {
    throw new Error('klíče selhaly');
  },
};
