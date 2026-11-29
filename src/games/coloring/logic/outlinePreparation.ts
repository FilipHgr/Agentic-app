/**
 * Příprava obrysů omalovánek sady po jedné (#203), čistá logika bez
 * Phaseru. Scéna dodá načtení obrázku, přípravu (plátno a mapa oblastí)
 * a pauzu do dalšího snímku; tady je jen pořadí a co dál s výsledky.
 *
 * - Obrázky všech omalovánek se začnou načítat hned, příprava běží po
 *   jedné, každá po pauze, aby nezdržela vykreslení.
 * - Selhání jedné omalovánky (Safari: plátno nad limitem paměti, obrázek)
 *   nezastaví přípravu dalších. Dřív se chyba přenesla na všechny další
 *   omalovánky, odemčení zdarma neproběhlo a klíč v zámku čekal donekonečna.
 * - Album a odemčení zdarma dostanou jen omalovánky s opravdu vykresleným
 *   obrysem (`checkablePictures`); nepřipravená nebo bez obrysu se
 *   zkontroluje při dalším otevření (#140 AC2).
 */

import type { AlbumPicture } from './album';
import type { RegionMap } from './regionMap';
import type { PictureIdentity } from './savedPicture';

/** Co z připravené omalovánky potřebuje album a odemčení zdarma. */
export interface PreparedOutline {
  readonly picture: PictureIdentity;
  readonly outline: { readonly drawn: boolean };
  readonly regions: RegionMap;
}

/** Omalovánka sady: načtený obrázek hned, připravená postupně. */
export interface OutlineAssets<Image, Prepared extends PreparedOutline> {
  readonly picture: PictureIdentity;
  readonly image: Promise<Image>;
  readonly prepared: Promise<Prepared>;
}

export interface OutlinePreparationSteps<Image, Prepared extends PreparedOutline> {
  /** Načte obrázek obrysu (nikdy nezamítne, `null` bez obrysu). */
  readonly load: (picture: PictureIdentity) => Promise<Image>;
  /** Vykreslí obrys a spočítá mapu oblastí; smí vyhodit výjimku. */
  readonly prepare: (picture: PictureIdentity, image: Image) => Prepared;
  /** Počká do dalšího snímku. */
  readonly pause: () => Promise<void>;
}

/** Spustí načtení všech obrysů a jejich přípravu po jedné. */
export function prepareOutlinesInTurn<Image, Prepared extends PreparedOutline>(
  pictures: readonly PictureIdentity[],
  steps: OutlinePreparationSteps<Image, Prepared>,
): OutlineAssets<Image, Prepared>[] {
  let previous: Promise<unknown> = Promise.resolve();
  return pictures.map((picture) => {
    const image = steps.load(picture);
    const prepared = previous
      .then(steps.pause)
      .then(() => image)
      .then((loaded) => steps.prepare(picture, loaded));
    // Další omalovánka čeká jen na pořadí, ne na úspěch této.
    previous = prepared.catch((error: unknown) => {
      console.warn('Omalovánky: omalovánku nejde připravit', picture.id, error);
    });
    return { picture, image, prepared };
  });
}

/**
 * Omalovánky s vykresleným obrysem, až skončí příprava všech (i nepovedená).
 * Nikdy nezamítne.
 */
export async function checkablePictures(
  assets: readonly { readonly prepared: Promise<PreparedOutline> }[],
): Promise<AlbumPicture[]> {
  const settled = await Promise.allSettled(assets.map((each) => each.prepared));
  const pictures: AlbumPicture[] = [];
  for (const result of settled) {
    if (result.status === 'fulfilled' && result.value.outline.drawn) {
      pictures.push({ identity: result.value.picture, regions: result.value.regions });
    }
  }
  return pictures;
}
