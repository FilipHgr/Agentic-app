/**
 * Zamčené omalovánky (#140), čistá logika bez Phaseru. Odemčené jsou:
 * - první 3 omalovánky sady (domek, kočka, pejsek) od začátku (AC1),
 * - omalovánky odemčené zdarma, které měly při prvním otevření Omalovánek
 *   po změně rozmalovanou stránku s aspoň jednou zabarvenou plochou nebo
 *   obrázek v albu (AC2, `unlockPaintedPictures`),
 * - omalovánky, za které profil utratil klíč z Počítání (AC5).
 *
 * Odemčení zdarma je záznam v úložišti hry aktivního profilu
 * (`PICTURE_UNLOCKS_KEY`). Odemčení klíčem záznam nemá: je to seznam věcí,
 * za které se utratil klíč (`KeyRewards.spentItems`, `coloring/<id>`), takže
 * se klíč a odemčení uloží jedním zápisem a nemůže se stát, že by klíč
 * zmizel a omalovánka zůstala zamčená, ani naopak (AC7). Poškozený záznam
 * utracení vrátí klíče i zámky, poškozený záznam odemčení zdarma se
 * přepočítá ze stránek a alba. Omalovánku, jejíž stránka ještě není
 * zkontrolovaná, klíč neodemkne. Bez připraveného obrysu se zkontroluje
 * jen omalovánka bez uložené stránky (#211 AC1); rozmalovaná čeká na obrys.
 * Utracení klíče, které se nepodaří uložit (plné úložiště), klíč neutratí
 * a omalovánku neodemkne (#211 AC4).
 *
 * Omalovánka se odemyká podle označení (`id`), ne verze obrysu, aby změna
 * obrysu odemčenou omalovánku nezamkla. Stav se čte znovu při každém
 * volání, takže dva panely vidí stejné odemčení i klíče (AC6). Selhání
 * úložiště ani klíčů hra nikdy nevyhodí (AC7).
 *
 * Prázdný papír (#151) není nikdy zamčený: klíč nebere a ukazatel klíčů
 * ho nepočítá.
 */

import type { KeyRewards } from '../../../shared/logic/keyRewards';
import { setItemChecked } from '../../../shared/storage/keyValueStorage';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import { NO_COLOR } from './coloring';
import type { AlbumContents, AlbumPicture } from './album';
import { isBlankPaper } from './blankPaper';
import { COLORING_PICTURES } from './pictureSet';
import { pageKeyOf, readStoredPage } from './savedPicture';
import type { PictureIdentity } from './savedPicture';

/** Omalovánky odemčené od začátku (#140 AC1). */
export const FREE_PICTURE_IDS: readonly string[] = ['house', 'cat', 'dog'];

/** Klíč záznamu odemčení zdarma v úložišti hry (#140 AC2). */
export const PICTURE_UNLOCKS_KEY = 'pictureUnlocks';

/** Začátek označení věci, za kterou se utrácí klíč (označení hry). */
const SPEND_ITEM_PREFIX = 'coloring/';

/** Co ukáže ukazatel klíčů: celé klíče a jestli má dítě i půlku (#140 AC3). */
export interface KeyIndicatorState {
  readonly wholeKeys: number;
  readonly hasHalf: boolean;
}

/**
 * Co ukazatel klíčů nakreslí (#195 AC3, AC4): klíč je na výběru vidět jen
 * jednou. Hlavní klíč je zlatý, když je v ukazateli aspoň jeden celý klíč;
 * s 0 klíči šedý obrys (s půlkou se zlatou hlavou). Půlka je obrys se
 * zlatou hlavou, vedle zlatého klíče jen tehdy, když dítě půlku má (dřív
 * tam byl vždy prázdný obrys a vypadal jako druhý klíč). Když je klíč
 * mimo ukazatel (letí do zámku, čeká v něm, nebo se vrací), ukazatel ho
 * nepočítá: zbylé celé klíče, a když žádný nezbyl, šedý obrys s číslicí 0
 * jako s 0 klíči (s půlkou se zlatou hlavou). Zlatý je tak jen ten
 * letící a utracením se ukazatel už nezmění; samotná 0 bez obrysu
 * nebyla srozumitelná.
 */
export interface KeyIndicatorLook {
  /** `gold` zlatý klíč, `half` obrys se zlatou hlavou, `empty` šedý obrys. */
  readonly mainKey: 'gold' | 'half' | 'empty';
  /** Číslice: celé klíče, které jsou v ukazateli. */
  readonly wholeKeys: number;
  /** Půlka vedle zlatého klíče (obrys se zlatou hlavou). */
  readonly halfBeside: boolean;
}

/** Vzhled ukazatele se stavem `state`; `keyOut`, když je jeden klíč mimo ukazatel (#159). */
export function keyIndicatorLook(state: KeyIndicatorState, keyOut: boolean): KeyIndicatorLook {
  const wholeKeys = Math.max(0, state.wholeKeys - (keyOut ? 1 : 0));
  if (wholeKeys > 0) {
    return { mainKey: 'gold', wholeKeys, halfBeside: state.hasHalf };
  }
  if (state.hasHalf) {
    return { mainKey: 'half', wholeKeys, halfBeside: false };
  }
  return { mainKey: 'empty', wholeKeys, halfBeside: false };
}

/** Jak dopadlo ťuknutí na zamčenou omalovánku: odemčená klíčem, už odemčená, nebo bez klíče. */
export type PictureUnlock = 'unlocked' | 'alreadyUnlocked' | 'noKey';

export interface PictureLocks {
  /** Je omalovánka zamčená? */
  isLocked(picture: PictureIdentity): boolean;
  /** Stav ukazatele klíčů; `null`, když není zamčená žádná omalovánka (ukazatel zmizí). */
  keyIndicator(): KeyIndicatorState | null;
  /**
   * Odemkl by ji teď celý klíč (#159)? Omalovánka je zamčená, její stránka
   * je zkontrolovaná (#140 AC2) a dítě má celý klíč. Nic nemění.
   */
  canUnlock(picture: PictureIdentity): boolean;
  /**
   * Čeká omalovánka na první kontrolu odemčení zdarma (#195)? Je zamčená,
   * dítě má celý klíč, kontrola při tomto otevření ještě neproběhla a dřív
   * ji také nikdo nezkontroloval. Klíč do jejího zámku smí vyletět, ale
   * utratí se, až kontrola doběhne. Nic nemění; bez metody nic nečeká.
   */
  awaitsFreeCheck?(picture: PictureIdentity): boolean;
  /** Odemkne omalovánku jedním celým klíčem. */
  unlock(picture: PictureIdentity): PictureUnlock;
}

/**
 * Záznam odemčení zdarma: omalovánky, jejichž stránka a obrázky v albu už
 * jsou zkontrolované, a omalovánky odemčené zdarma.
 */
interface UnlocksRecord {
  readonly pagesChecked: readonly string[];
  readonly albumChecked: readonly string[];
  readonly unlocked: readonly string[];
}

const NO_UNLOCKS: UnlocksRecord = { pagesChecked: [], albumChecked: [], unlocked: [] };

/** Označení všech omalovánek sady; jiná v záznamu nejsou. */
const KNOWN_IDS: readonly string[] = COLORING_PICTURES.map((picture) => picture.id);

/** Záznam odemčení zdarma; chybějící, poškozený nebo nečitelný je „nic zkontrolováno“. */
function readUnlocks(storage: KeyValueStorage | undefined): UnlocksRecord {
  if (storage === undefined) {
    return NO_UNLOCKS;
  }
  let saved: string | null;
  try {
    saved = storage.getItem(PICTURE_UNLOCKS_KEY);
  } catch (error) {
    console.warn('Omalovánky: odemčené omalovánky nejde přečíst', error);
    return NO_UNLOCKS;
  }
  return saved === null ? NO_UNLOCKS : parseUnlocks(saved);
}

function parseUnlocks(saved: string): UnlocksRecord {
  let record: unknown;
  try {
    record = JSON.parse(saved);
  } catch {
    // Poškozený záznam: odemčení zdarma se přepočítá ze stránek a alba (AC7).
    return NO_UNLOCKS;
  }
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return NO_UNLOCKS;
  }
  const { pagesChecked, albumChecked, unlocked } = record as Partial<Record<string, unknown>>;
  if (!Array.isArray(pagesChecked) || !Array.isArray(albumChecked) || !Array.isArray(unlocked)) {
    return NO_UNLOCKS;
  }
  return {
    pagesChecked: knownIdsIn(pagesChecked),
    albumChecked: knownIdsIn(albumChecked),
    unlocked: knownIdsIn(unlocked),
  };
}

/** Jen označení omalovánek sady, každé jednou. */
function knownIdsIn(values: readonly unknown[]): string[] {
  const ids = values.filter(
    (value): value is string => typeof value === 'string' && KNOWN_IDS.includes(value),
  );
  return [...new Set(ids)];
}

/**
 * Uloží záznam odemčení zdarma (#211 AC4). Když se do zařízení uložit
 * nepodaří (plné úložiště), zapíše varování a záznam podrží úložiště
 * profilu v paměti do zavření stránky. Po načtení stránky znovu se
 * omalovánky zkontrolují znovu, rozmalovaná stránka ani album nezmizí.
 */
function writeUnlocks(storage: KeyValueStorage, record: UnlocksRecord): void {
  const value = JSON.stringify(record);
  if (setItemChecked(storage, PICTURE_UNLOCKS_KEY, value)) {
    return;
  }
  console.warn('Omalovánky: odemčené omalovánky nejde uložit, platí do zavření stránky');
  // Druhý zápis už do zařízení nejde: `setItem` úložiště profilu záznam
  // podrží v paměti (obal profilu), aby odemčení platilo do zavření stránky.
  try {
    storage.setItem(PICTURE_UNLOCKS_KEY, value);
  } catch (error) {
    console.warn('Omalovánky: odemčené omalovánky nejde podržet', error);
  }
}

/** Má omalovánka uloženou stránku s aspoň jednou zabarvenou plochou? */
function hasPaintedPage(storage: KeyValueStorage, picture: AlbumPicture): boolean {
  const page = readStoredPage(storage, picture.identity, picture.regions);
  return page.kind === 'painted' && page.layer.some((color) => color !== NO_COLOR);
}

/**
 * Nemá omalovánka žádnou uloženou stránku (#211 AC1)? Pozná se bez obrysu.
 * Nečitelné úložiště je „možná má“: stránka se zkontroluje až s obrysem.
 */
function hasNoStoredPage(storage: KeyValueStorage, picture: PictureIdentity): boolean {
  try {
    const record = storage.getItem(pageKeyOf(picture));
    return record === null || record === '';
  } catch (error) {
    console.warn('Omalovánky: uložený obrázek nejde přečíst', picture.id, error);
    return false;
  }
}

/**
 * Má omalovánka `id` obrázek v přečteném albu? S obrysem podle ověřených
 * obrázků alba (`entries`), bez obrysu podle označení záznamu (#211 AC1).
 */
function isInAlbum(
  album: Extract<AlbumContents, { status: 'read' }>,
  id: string,
  hasOutline: boolean,
): boolean {
  if (album.entries.some((entry) => entry.picture.id === id)) {
    return true;
  }
  return !hasOutline && (album.pictureIds ?? []).includes(id);
}

/**
 * Jednou odemkne zdarma omalovánky s rozmalovanou stránkou nebo obrázkem
 * v albu (#140 AC2). Volá se při otevření Omalovánek, dřív než výběr
 * přijme ťuknutí. `pictures` jsou omalovánky s připraveným obrysem,
 * `withoutOutline` ty, jejichž obrys se nepřipravil (Safari nad limitem
 * pláten, nenačtený obrázek). Stránka a album každé se kontrolují jen jednou:
 *
 * - stránka omalovánky s obrysem podle zabarvených ploch,
 * - stránka omalovánky bez obrysu (#211 AC1): bez uložené stránky je
 *   zkontrolovaná hned (klíč ji pak odemkne), s uloženou stránkou se
 *   zkontroluje až s obrysem při dalším otevření,
 * - album podle označení omalovánky, i bez obrysu; když album nejde
 *   přečíst, zkontroluje se při dalším otevření.
 *
 * Nikdy nevyhodí výjimku.
 */
export function unlockPaintedPictures(options: {
  readonly storage: KeyValueStorage | undefined;
  readonly pictures: readonly AlbumPicture[];
  readonly withoutOutline?: readonly PictureIdentity[];
  readonly album: AlbumContents | null;
}): void {
  const { storage, pictures, album } = options;
  if (storage === undefined) {
    return;
  }
  const preparedIds = pictures.map((picture) => picture.identity.id);
  const withoutOutline = (options.withoutOutline ?? []).filter(
    (picture) => !preparedIds.includes(picture.id),
  );
  const before = readUnlocks(storage);
  const unchecked = (id: string): boolean => !before.pagesChecked.includes(id);
  const newPages = pictures.filter((picture) => unchecked(picture.identity.id));
  const cleanWithoutOutline = withoutOutline.filter(
    (picture) => unchecked(picture.id) && hasNoStoredPage(storage, picture),
  );
  const readAlbum = album !== null && album.status === 'read' ? album : null;
  const allIds = [...preparedIds, ...withoutOutline.map((picture) => picture.id)];
  const newAlbumIds =
    readAlbum === null ? [] : allIds.filter((id) => !before.albumChecked.includes(id));
  if (newPages.length === 0 && cleanWithoutOutline.length === 0 && newAlbumIds.length === 0) {
    return;
  }
  const unlocked = new Set(before.unlocked);
  for (const picture of newPages) {
    if (hasPaintedPage(storage, picture)) {
      unlocked.add(picture.identity.id);
    }
  }
  for (const id of newAlbumIds) {
    if (readAlbum !== null && isInAlbum(readAlbum, id, preparedIds.includes(id))) {
      unlocked.add(id);
    }
  }
  const newPageIds = [
    ...newPages.map((picture) => picture.identity.id),
    ...cleanWithoutOutline.map((picture) => picture.id),
  ];
  writeUnlocks(storage, {
    pagesChecked: knownIdsIn([...before.pagesChecked, ...newPageIds]),
    albumChecked: knownIdsIn([...before.albumChecked, ...newAlbumIds]),
    unlocked: knownIdsIn([...unlocked]),
  });
}

/** Utracené věci od klíčů; klíče, které chybí nebo selžou, nic neutratily. */
function spentItemsOf(keyRewards: KeyRewards | undefined): readonly string[] {
  if (keyRewards === undefined) {
    return [];
  }
  try {
    return keyRewards.spentItems();
  } catch (error) {
    console.warn('Omalovánky: klíče nejde přečíst', error);
    return [];
  }
}

/** Stav ukazatele od klíčů; klíče, které chybí nebo selžou, jsou 0 klíčů (AC7). */
function indicatorOf(keyRewards: KeyRewards | undefined): KeyIndicatorState {
  if (keyRewards === undefined) {
    return { wholeKeys: 0, hasHalf: false };
  }
  try {
    const { wholeKeys, hasHalf } = keyRewards.balance();
    return { wholeKeys: Math.max(0, wholeKeys), hasHalf };
  } catch (error) {
    console.warn('Omalovánky: klíče nejde přečíst', error);
    return { wholeKeys: 0, hasHalf: false };
  }
}

/** Utratí klíč za omalovánku; klíče, které chybí nebo selžou, žádný klíč nemají. */
function spendKeyFor(keyRewards: KeyRewards | undefined, pictureId: string): PictureUnlock {
  if (keyRewards === undefined) {
    return 'noKey';
  }
  try {
    switch (keyRewards.spendKey(SPEND_ITEM_PREFIX + pictureId)) {
      case 'spent':
        return 'unlocked';
      case 'alreadySpent':
        return 'alreadyUnlocked';
      case 'noKey':
        return 'noKey';
      case 'notSaved':
        // Plné úložiště (#211 AC4): klíč se neutratil, zámek se jen zhoupne.
        console.warn('Omalovánky: utracení klíče nejde uložit, klíč zůstává', pictureId);
        return 'noKey';
    }
  } catch (error) {
    console.warn('Omalovánky: klíč nejde utratit', error);
    return 'noKey';
  }
}

/**
 * Zámky omalovánek `pictures` nad úložištěm hry aktivního profilu a klíči
 * od stránky (`GameHost.keyRewards`, bez nich 0 klíčů).
 */
export function openPictureLocks(options: {
  readonly pictures: readonly PictureIdentity[];
  readonly storage: KeyValueStorage | undefined;
  readonly keyRewards: KeyRewards | undefined;
  /**
   * Proběhlo už při tomto otevření Omalovánek odemčení zdarma
   * (`unlockPaintedPictures` po přečtení alba)? Scéna ho spustí až po
   * přípravě všech obrysů. Bez volby proběhlo.
   */
  readonly freeCheckDone?: () => boolean;
}): PictureLocks {
  const { pictures, storage, keyRewards } = options;
  const freeCheckDone = options.freeCheckDone ?? (() => true);

  const isLocked = (picture: PictureIdentity): boolean =>
    !isBlankPaper(picture) &&
    !FREE_PICTURE_IDS.includes(picture.id) &&
    !readUnlocks(storage).unlocked.includes(picture.id) &&
    !spentItemsOf(keyRewards).includes(SPEND_ITEM_PREFIX + picture.id);

  /**
   * Je stránka omalovánky zkontrolovaná pro odemčení zdarma? Dokud ne
   * (rozmalovaná stránka bez obrysu, #211 AC1), klíč ji neodemkne, aby
   * dítě neplatilo za rozmalovanou omalovánku (AC2). Bez úložiště hry
   * žádná stránka není.
   */
  const pageChecked = (picture: PictureIdentity): boolean =>
    storage === undefined || readUnlocks(storage).pagesChecked.includes(picture.id);

  /**
   * Zkontrolovalo už dřívější otevření stránku i album omalovánky? Pak ji
   * odemčení zdarma znovu nekontroluje (`unlockPaintedPictures`) a čekat
   * na něj není potřeba (#195). Bez úložiště hry není co kontrolovat.
   */
  const checkedBefore = (picture: PictureIdentity): boolean => {
    if (storage === undefined) {
      return true;
    }
    const record = readUnlocks(storage);
    return record.pagesChecked.includes(picture.id) && record.albumChecked.includes(picture.id);
  };

  /**
   * Smí klíč omalovánku odemknout? Její stránka musí být zkontrolovaná
   * (#140 AC2) a buď už proběhlo odemčení zdarma při tomto otevření, nebo
   * ji zkontrolovalo dřívější otevření. Dřív se čekalo vždy na přípravu
   * všech obrysů (na iPadu 6–11 s) a klíč do té doby nic neodemkl (#195).
   */
  const readyForKey = (picture: PictureIdentity): boolean =>
    pageChecked(picture) && (freeCheckDone() || checkedBefore(picture));

  return {
    isLocked,
    keyIndicator: () => (pictures.some(isLocked) ? indicatorOf(keyRewards) : null),
    canUnlock: (picture) =>
      isLocked(picture) && readyForKey(picture) && indicatorOf(keyRewards).wholeKeys >= 1,
    awaitsFreeCheck: (picture) =>
      !freeCheckDone() &&
      !checkedBefore(picture) &&
      isLocked(picture) &&
      indicatorOf(keyRewards).wholeKeys >= 1,
    unlock: (picture) => {
      if (!isLocked(picture)) {
        return 'alreadyUnlocked';
      }
      return readyForKey(picture) ? spendKeyFor(keyRewards, picture.id) : 'noKey';
    },
  };
}
