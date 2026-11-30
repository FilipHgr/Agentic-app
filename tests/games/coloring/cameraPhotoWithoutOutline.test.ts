import { afterEach, describe, expect, it, vi } from 'vitest';

import { CameraPhotoView } from '../../../src/games/coloring/scenes/CameraPhotoView';
import type { CameraPhotoStart } from '../../../src/games/coloring/scenes/CameraPhotoView';

/**
 * Test k #211 AC1: omalovánka, jejíž obrys se nepřipravil (Safari nad
 * limitem paměti pláten), jde po odemčení klíčem malovat a fotit do alba.
 * Textura obrysu pak neexistuje a fotka by místo obrysu ukázala zástupnou
 * texturu Phaseru `__MISSING` (zelený čtverec přes obrázek).
 */

// Phaser v Node bez okna nejde načíst; fotka z něj potřebuje jen jméno
// události zničení scény (textury pláten).
vi.mock('phaser', () => ({ default: { Scenes: { Events: { DESTROY: 'destroy' } } } }));

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Herní objekt, jehož nastavovací metody jen vrací sám sebe. */
function gameObject(): object {
  const object: object = new Proxy(
    {},
    {
      get: (_target, property) => (property === 'then' ? undefined : () => object),
    },
  );
  return object;
}

/** Plátno snímku obrázku s kontextem. */
class FakeCanvas {
  width = 1024;
  height = 768;
  getContext(): object {
    return {};
  }
}

/** Scéna malování s texturami `loaded`; vrátí i klíče textur obrázků fotky. */
function photoScene(loaded: readonly string[]) {
  const textures = new Map<string, unknown>(loaded.map((key) => [key, {}]));
  const imageKeys: string[] = [];
  const scene = {
    textures: {
      addCanvas: (key: string, canvas: unknown) => {
        textures.set(key, canvas);
        return {};
      },
      exists: (key: string) => textures.has(key),
      get: (key: string) => ({ getSourceImage: () => textures.get(key) }),
      remove: (key: string) => textures.delete(key),
    },
    events: { once: () => undefined },
    add: {
      graphics: gameObject,
      rectangle: gameObject,
      container: gameObject,
      image: (_x: number, _y: number, key: string) => {
        imageKeys.push(key);
        return gameObject();
      },
    },
    tweens: { addCounter: gameObject },
  };
  return { scene: scene as never, imageKeys };
}

/** Cvak fotoaparátu nad omalovánkou s obrysem pod klíčem `outlineKey`. */
function photoStart(outlineKey: string): CameraPhotoStart {
  return {
    picture: { left: 0, top: 0, width: 800, height: 600 },
    layerSize: { width: 800, height: 600 },
    snapshot: new FakeCanvas() as unknown as HTMLCanvasElement,
    outlineTextureKey: outlineKey,
    camera: {
      setPressScale: () => undefined,
      center: () => ({ x: 900, y: 500 }),
      side: () => 64,
      bounce: () => undefined,
    } as never,
    cssScale: 1,
    depth: 10,
  };
}

describe('#211 AC1: fotka omalovánky bez připraveného obrysu', () => {
  it('fotka omalovánky bez obrysu ukáže jen barvy, bez zástupné textury', () => {
    vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
    const { scene, imageKeys } = photoScene([]);

    new CameraPhotoView(scene, 'photo').start(photoStart('coloringOutline'));

    expect(imageKeys, 'jen snímek barev').toEqual(['photo:1']);
  });

  it('fotka omalovánky s obrysem ukáže barvy i obrys', () => {
    vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
    const { scene, imageKeys } = photoScene(['coloringOutline']);

    new CameraPhotoView(scene, 'photo').start(photoStart('coloringOutline'));

    expect(imageKeys, 'snímek barev a nad ním obrys').toEqual(['photo:1', 'coloringOutline']);
  });
});
