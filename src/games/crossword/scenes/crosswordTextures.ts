import type Phaser from 'phaser';

import type { CrosswordPicture } from '../logic/crosswordPuzzle';
import autoUrl from '../pictures/auto.webp';
import cakeUrl from '../pictures/cake.webp';
import catUrl from '../pictures/cat.webp';
import duhaUrl from '../pictures/duha.webp';
import eggUrl from '../pictures/egg.webp';
import hatUrl from '../pictures/hat.webp';
import kiteUrl from '../pictures/kite.webp';
import koloUrl from '../pictures/kolo.webp';
import rybaUrl from '../pictures/ryba.webp';

/**
 * Obrázky slov Křížovky a dortu tajenky (#220 AC1, AC7). Jsou ve vstupu
 * hry, takže se stáhnou až po otevření hry (ťuknutí na dlaždici v menu)
 * a načte je `preload` scény.
 */

const PICTURE_URLS: Readonly<Record<CrosswordPicture, string>> = {
  duha: duhaUrl,
  kolo: koloUrl,
  ryba: rybaUrl,
  auto: autoUrl,
  cat: catUrl,
  hat: hatUrl,
  kite: kiteUrl,
  egg: eggUrl,
  cake: cakeUrl,
};

/** Klíč textury obrázku ve scéně. */
export function pictureTexture(picture: CrosswordPicture): string {
  return `crossword-${picture}`;
}

/** Načte obrázky jen pro křížovku jazyka (řádky a dort). */
export function loadCrosswordTextures(
  scene: Phaser.Scene,
  pictures: readonly CrosswordPicture[],
): void {
  for (const picture of pictures) {
    scene.load.image(pictureTexture(picture), PICTURE_URLS[picture]);
  }
}
