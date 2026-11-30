/**
 * Textury z pláten a jejich uvolnění (#211). Safari na iPadu má na všechna
 * plátna stránky dohromady pevný limit paměti; plátno, které už nikdo
 * nekreslí, musí paměť vrátit hned, jinak po několika otevřeních Omalovánek
 * `getContext('2d')` vrátí `null`.
 *
 * - Textura z vlastního plátna (`textures.addCanvas`) si plátno po smazání
 *   nechá v původní velikosti, proto se po smazání zmenší na 0 × 0.
 * - Při odchodu ze hry Phaser scény jen zničí (bez jejich ukončení), takže
 *   by plátna náhledů a malování zůstala v paměti. Scéna si proto pamatuje
 *   všechna svá plátna a při zničení je uvolní všechna.
 */

import Phaser from 'phaser';

import { releaseCanvas } from './canvasMemory';

/** Plátna textur každé scény, která se při zničení scény uvolní. */
const sceneCanvases = new WeakMap<Phaser.Scene, Set<HTMLCanvasElement>>();

/** Zapamatuje plátno textury scény; uvolní se nejpozději se zničením scény. */
export function trackCanvas(scene: Phaser.Scene, canvas: HTMLCanvasElement): void {
  let canvases = sceneCanvases.get(scene);
  if (canvases === undefined) {
    const tracked = new Set<HTMLCanvasElement>();
    canvases = tracked;
    sceneCanvases.set(scene, tracked);
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => {
      tracked.forEach(releaseCanvas);
      tracked.clear();
      sceneCanvases.delete(scene);
    });
  }
  canvases.add(canvas);
}

/**
 * Přidá texturu `key` z plátna `canvas`; vrátí, jestli vznikla. Plátno,
 * ze kterého textura nevznikla, se hned uvolní. Výjimku nevyhodí.
 */
export function addCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
): boolean {
  let added: Phaser.Textures.CanvasTexture | null = null;
  try {
    added = scene.textures.addCanvas(key, canvas);
  } catch (error) {
    // Plátno bez kontextu (Safari nad limitem paměti): bez textury, hra jede dál.
    console.warn('Omalovánky: texturu z plátna nejde vytvořit', key, error);
  }
  if (added === null) {
    releaseCanvas(canvas);
    return false;
  }
  trackCanvas(scene, canvas);
  return true;
}

/** Smaže texturu `key` (když existuje) a uvolní plátno, ze kterého vznikla. */
export function removeCanvasTexture(scene: Phaser.Scene, key: string): void {
  if (!scene.textures.exists(key)) {
    return;
  }
  const source = scene.textures.get(key).getSourceImage();
  scene.textures.remove(key);
  if (source instanceof HTMLCanvasElement) {
    releaseCanvas(source);
    sceneCanvases.get(scene)?.delete(source);
  }
}
