/**
 * Čekání na načtení obrázku obrysu omalovánky (#203, Safari), čistá logika
 * bez Phaseru. Obrázek se dekóduje přes `decode()`, aby první kreslení
 * nezdrželo snímek.
 *
 * Safari umí `decode()` zamítnout (`EncodingError`), i když se obrázek
 * načte, nebo slib nechat viset. Dřív to znamenalo „obrys se nestáhl“:
 * omalovánka byla bez obrysu, její stránku nešlo zkontrolovat a klíč ji
 * neodemkl (#140 AC2). Teď:
 *
 * - zamítnuté `decode()` u načteného obrázku (`complete` a nenulová šířka)
 *   je načtený obrázek,
 * - událost `load` je načtený obrázek, i když `decode()` ještě neskončilo,
 * - jinak se počká na `load` (obrázek je) nebo `error` (není),
 * - nejdéle `OUTLINE_LOAD_LIMIT_MS`: pak rozhodne, jestli je obrázek
 *   načtený.
 *
 * Nikdy nevyhodí výjimku.
 */

/** Nejdelší čekání na obrázek obrysu. */
export const OUTLINE_LOAD_LIMIT_MS = 15_000;

/** Část obrázku prohlížeče, kterou čekání potřebuje; v testech jde podvrhnout. */
export interface LoadingImage {
  decode(): Promise<void>;
  readonly complete: boolean;
  readonly naturalWidth: number;
  addEventListener(type: 'load' | 'error', listener: () => void): void;
}

/** Je obrázek načtený (má rozměry)? */
function isLoaded(image: LoadingImage): boolean {
  return image.complete && image.naturalWidth > 0;
}

/**
 * Počká na obrázek; `true`, když je načtený a jde kreslit. `after` zavolá
 * `run` po `ms` skutečného času a vrátí zrušení.
 */
export function waitForOutlineImage(
  image: LoadingImage,
  after: (ms: number, run: () => void) => () => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (loaded: boolean): void => {
      if (settled) {
        return;
      }
      settled = true;
      cancelLimit();
      resolve(loaded);
    };
    const cancelLimit = after(OUTLINE_LOAD_LIMIT_MS, () => finish(isLoaded(image)));
    // Načtený obrázek jde kreslit, i když `decode()` ještě visí (Safari).
    image.addEventListener('load', () => finish(true));
    image.addEventListener('error', () => finish(false));
    decodeOf(image).then(
      () => finish(true),
      (error: unknown) => {
        if (isLoaded(image)) {
          // Safari zamítl dekódování načteného obrázku: obrázek se dekóduje při kreslení.
          finish(true);
          return;
        }
        // Rozhodne až načtení, nebo chyba obrázku.
        console.warn('obrys omalovánky: dekódování selhalo, čeká se na načtení', error);
      },
    );
  });
}

/** `decode()`, jehož výjimka je zamítnutý slib. */
function decodeOf(image: LoadingImage): Promise<void> {
  try {
    return image.decode();
  } catch (error) {
    return Promise.reject(error);
  }
}
