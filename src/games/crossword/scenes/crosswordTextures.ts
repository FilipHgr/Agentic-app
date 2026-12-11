import type Phaser from 'phaser';

import type { CrosswordPicture } from '../logic/crosswordPuzzle';
import appleUrl from '../pictures/apple.webp';
import autoUrl from '../pictures/auto.webp';
import ballUrl from '../pictures/ball.webp';
import bearUrl from '../pictures/bear.webp';
import bedUrl from '../pictures/bed.webp';
import cakeUrl from '../pictures/cake.webp';
import catUrl from '../pictures/cat.webp';
import dogUrl from '../pictures/dog.webp';
import duhaUrl from '../pictures/duha.webp';
import eggUrl from '../pictures/egg.webp';
import foxUrl from '../pictures/fox.webp';
import frogUrl from '../pictures/frog.webp';
import hatUrl from '../pictures/hat.webp';
import henUrl from '../pictures/hen.webp';
import kiteUrl from '../pictures/kite.webp';
import koloUrl from '../pictures/kolo.webp';
import kozaUrl from '../pictures/koza.webp';
import lamaUrl from '../pictures/lama.webp';
import lampaUrl from '../pictures/lampa.webp';
import levUrl from '../pictures/lev.webp';
import listUrl from '../pictures/list.webp';
import moonUrl from '../pictures/moon.webp';
import mouseUrl from '../pictures/mouse.webp';
import mrakUrl from '../pictures/mrak.webp';
import mrkevUrl from '../pictures/mrkev.webp';
import nestUrl from '../pictures/nest.webp';
import nosUrl from '../pictures/nos.webp';
import oknoUrl from '../pictures/okno.webp';
import oselUrl from '../pictures/osel.webp';
import pianoUrl from '../pictures/piano.webp';
import pigUrl from '../pictures/pig.webp';
import robotUrl from '../pictures/robot.webp';
import rybaUrl from '../pictures/ryba.webp';
import slonUrl from '../pictures/slon.webp';
import sovaUrl from '../pictures/sova.webp';
import sunUrl from '../pictures/sun.webp';
import tygrUrl from '../pictures/tygr.webp';

/**
 * Obrázky slov a tajenek Křížovky (#220 AC1, AC7, #225 AC1, AC2). Jsou ve
 * vstupu hry, takže se stáhnou až po otevření hry (ťuknutí na dlaždici
 * v menu) a načte je `preload` scény, jen pro křížovky jazyka hry.
 */

const PICTURE_URLS: Readonly<Record<CrosswordPicture, string>> = {
  duha: duhaUrl,
  kolo: koloUrl,
  ryba: rybaUrl,
  auto: autoUrl,
  slon: slonUrl,
  osel: oselUrl,
  lampa: lampaUrl,
  okno: oknoUrl,
  nos: nosUrl,
  mrak: mrakUrl,
  mrkev: mrkevUrl,
  robot: robotUrl,
  lama: lamaUrl,
  koza: kozaUrl,
  list: listUrl,
  lev: levUrl,
  piano: pianoUrl,
  sova: sovaUrl,
  tygr: tygrUrl,
  cat: catUrl,
  hat: hatUrl,
  kite: kiteUrl,
  egg: eggUrl,
  cake: cakeUrl,
  frog: frogUrl,
  pig: pigUrl,
  sun: sunUrl,
  hen: henUrl,
  bear: bearUrl,
  ball: ballUrl,
  bed: bedUrl,
  apple: appleUrl,
  moon: moonUrl,
  mouse: mouseUrl,
  dog: dogUrl,
  fox: foxUrl,
  nest: nestUrl,
};

/** Klíč textury obrázku ve scéně. */
export function pictureTexture(picture: CrosswordPicture): string {
  return `crossword-${picture}`;
}

/** Načte obrázky jen pro křížovky jazyka (řádky a tajenky). */
export function loadCrosswordTextures(
  scene: Phaser.Scene,
  pictures: readonly CrosswordPicture[],
): void {
  for (const picture of pictures) {
    scene.load.image(pictureTexture(picture), PICTURE_URLS[picture]);
  }
}
