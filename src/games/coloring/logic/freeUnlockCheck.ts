/**
 * Jednorázové odemčení zdarma při otevření Omalovánek (#140 AC2), jak ho
 * spouští scéna výběru, čistá logika bez Phaseru (#203, Safari).
 *
 * Scéna nejdřív připraví obrysy všech omalovánek a přečte album, teprve
 * pak odemkne zdarma rozmalované omalovánky (`unlockPaintedPictures`)
 * a od té chvíle platí, že kontrola proběhla (`onReady`): klíč, který na
 * ni čekal v zámku, se utratí nebo vrátí (#195). Dřív se kontrola
 * spouštěla jen po úspěšném čtení: když čtení alba nebo příprava obrysu
 * skončily výjimkou nebo se nikdy nedokončily (Safari: nedekódovaný
 * obrázek, IndexedDB, plátno nad limitem paměti), kontrola neproběhla
 * vůbec. Klíč pak v zámku čekal donekonečna, poskakoval a omalovánka
 * zůstala zamčená.
 *
 * - Čtení, které skončí výjimkou, je „album nejde přečíst“: kontrola
 *   proběhne nad stránkami omalovánek (album se zkontroluje při dalším
 *   otevření).
 * - Omalovánka bez připraveného obrysu a bez uložené stránky se
 *   zkontroluje i tak (#211 AC1), klíč ji pak odemkne.
 * - Když čtení nedoběhne do `FREE_CHECK_LIMIT_MS`, kontrola se počítá za
 *   hotovou (`onReady`), aby klíč nečekal donekonečna. Nezkontrolované
 *   omalovánky klíč neodemkne (#140 AC2). Až čtení doběhne, kontrola
 *   proběhne dodatečně a pak je klíč odemkne.
 * - `onChecked` se zavolá, až kontrola opravdu proběhla (pak smí stránky
 *   do alba, #141). Po konci scény se nic nevolá. Nikdy nevyhodí výjimku.
 */

import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';
import type { AlbumContents, AlbumPicture } from './album';
import { unlockPaintedPictures } from './pictureLocks';
import type { PictureIdentity } from './savedPicture';

/**
 * Nejdelší čekání na přípravu obrysů a přečtení alba. Na iPadu trvají
 * 6–11 s (#195), na pomalém tabletu i déle; limit je s rezervou.
 */
export const FREE_CHECK_LIMIT_MS = 20_000;

export interface FreeCheckOptions {
  /** Čtení alba po přípravě obrysů. */
  readonly reading: Promise<AlbumContents>;
  /** Omalovánky s připraveným obrysem v době kontroly. */
  readonly pictures: () => readonly AlbumPicture[];
  /**
   * Omalovánky, jejichž obrys se nepřipravil (#211 AC1): bez uložené
   * stránky se zkontrolují i tak. Bez volby žádné.
   */
  readonly withoutOutline?: () => readonly PictureIdentity[];
  readonly storage: KeyValueStorage | undefined;
  /** Běží scéna? */
  readonly isRunning: () => boolean;
  /** Zavolá `run` po `ms` skutečného času; vrátí zrušení. */
  readonly after: (ms: number, run: () => void) => () => void;
  /** Kontrola se počítá za hotovou (proběhla, nebo vypršel limit). Nejvýš jednou. */
  readonly onReady: () => void;
  /** Kontrola proběhla (i dodatečně po limitu). Nejvýš jednou. */
  readonly onChecked: (late: boolean) => void;
}

/** Spustí odemčení zdarma po přečtení alba; nikdy nečeká déle než `FREE_CHECK_LIMIT_MS`. */
export function checkPaintedPicturesOnce(options: FreeCheckOptions): void {
  let ready = false;

  const markReady = (): void => {
    if (ready) {
      return;
    }
    ready = true;
    cancelLimit();
    notify('kontrolu odemčení nejde dokončit', options.onReady);
  };

  const cancelLimit = options.after(FREE_CHECK_LIMIT_MS, () => {
    if (options.isRunning()) {
      markReady();
    }
  });

  const albumOrNothing = options.reading.then(
    (album): AlbumContents | null => album,
    (error: unknown): AlbumContents | null => {
      console.warn('Omalovánky: album pro odemčení zdarma nejde přečíst', error);
      return null;
    },
  );
  void albumOrNothing.then((album) => {
    if (!options.isRunning()) {
      cancelLimit();
      return;
    }
    runCheck(options, album);
    const late = ready;
    markReady();
    notify('stránky po kontrole nejde přesunout', () => options.onChecked(late));
  });
}

function runCheck(options: FreeCheckOptions, album: AlbumContents | null): void {
  try {
    unlockPaintedPictures({
      storage: options.storage,
      pictures: options.pictures(),
      withoutOutline: options.withoutOutline?.() ?? [],
      album,
    });
  } catch (error) {
    // Nezkontrolované omalovánky zůstanou zamčené, zkontrolují se při dalším otevření.
    console.warn('Omalovánky: odemčení zdarma selhalo', error);
  }
}

/** Zavolá scénu; její výjimka nesmí nechat kontrolu nedokončenou. */
function notify(what: string, call: () => void): void {
  try {
    call();
  } catch (error) {
    console.warn(`Omalovánky: ${what}`, error);
  }
}
