import type Phaser from 'phaser';

import appleUrl from '../images/apple.webp';
import basketFrontUrl from '../images/basket-front.webp';
import basketUrl from '../images/basket.webp';
import bowlFrontUrl from '../images/bowl-front.webp';
import bowlUrl from '../images/bowl.webp';
import eatUrl from '../images/hedgehog-eat.webp';
import happyUrl from '../images/hedgehog-happy.webp';
import waitUrl from '../images/hedgehog-wait.webp';
import meadowUrl from '../images/meadow.webp';

/**
 * Obrázky Ježka (#213 AC7): louka, ježek ve třech pózách (čeká, papá,
 * raduje se), jablko, košík a miska. Jsou ve vstupu hry, takže se
 * stáhnou až po otevření hry (ťuknutí na dlaždici v menu) a načte je
 * `preload` scény.
 */

export const MEADOW_TEXTURE = 'hedgehog-meadow';
export const APPLE_TEXTURE = 'hedgehog-apple';
/** Košík s uchem (za jablky) a jeho přední stěna (přes spodní řadu jablek). */
export const BASKET_TEXTURE = 'hedgehog-basket';
export const BASKET_FRONT_TEXTURE = 'hedgehog-basket-front';
/** Miska a její přední stěna (přes jablíčka v misce). */
export const BOWL_TEXTURE = 'hedgehog-bowl';
export const BOWL_FRONT_TEXTURE = 'hedgehog-bowl-front';

/** Póza ježka: čeká na jablka, papá, nebo se raduje. */
export type HedgehogPose = 'wait' | 'eat' | 'happy';

export const POSE_TEXTURES: Readonly<Record<HedgehogPose, string>> = {
  wait: 'hedgehog-wait',
  eat: 'hedgehog-eat',
  happy: 'hedgehog-happy',
};

/** Adresa louky i pro pozadí stránky kolem plátna. */
export const MEADOW_URL = meadowUrl;

/** Barva louky, kdyby se obrázek pozadí stránky nenačetl. */
export const MEADOW_COLOR = '#A9D46F';

export function loadHedgehogTextures(scene: Phaser.Scene): void {
  scene.load.image(MEADOW_TEXTURE, meadowUrl);
  scene.load.image(APPLE_TEXTURE, appleUrl);
  scene.load.image(BASKET_TEXTURE, basketUrl);
  scene.load.image(BASKET_FRONT_TEXTURE, basketFrontUrl);
  scene.load.image(BOWL_TEXTURE, bowlUrl);
  scene.load.image(BOWL_FRONT_TEXTURE, bowlFrontUrl);
  scene.load.image(POSE_TEXTURES.wait, waitUrl);
  scene.load.image(POSE_TEXTURES.eat, eatUrl);
  scene.load.image(POSE_TEXTURES.happy, happyUrl);
}
