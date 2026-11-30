import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkablePictures,
  prepareOutlinesInTurn,
} from '../../../src/games/coloring/logic/outlinePreparation';
import {
  openPictureLocks,
  unlockPaintedPictures,
} from '../../../src/games/coloring/logic/pictureLocks';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import { releaseCanvas } from '../../../src/games/coloring/scenes/canvasMemory';
import {
  addCanvasTexture,
  removeCanvasTexture,
  trackCanvas,
} from '../../../src/games/coloring/scenes/canvasTextures';
import { paintingOutline, preparePicture } from '../../../src/games/coloring/scenes/pictureCanvas';
import type { PreparedPicture } from '../../../src/games/coloring/scenes/pictureCanvas';
import {
  choiceWith,
  completeMaps,
  loadPage,
  lockDevice,
  pictureOf,
  unlockByTap,
} from './pictureLocksHelpers';
import type { LockPage } from './pictureLocksHelpers';

/**
 * Testy k #211 AC2 a AC3: Safari na iPadu má na všechna 2D plátna stránky
 * dohromady pevný limit paměti. Po jeho překročení `getContext('2d')`
 * vrátí `null`. Dřív jedno otevření Omalovánek založilo plátno obrysu
 * 1024 × 768 pro každou omalovánku sady (asi 53 MB) a nikde ho neuvolnilo,
 * takže po několika otevřeních se obrysy nepřipravily a klíč omalovánku
 * neodemkl.
 *
 * Testy napodobují limit jako vyšetření ve WebKitu: plátna stránky
 * (`document.createElement('canvas')`) mají společný rozpočet, do kterého
 * se počítá `šířka × výška × 4` každého plátna s kontextem. Plátno
 * zmenšené na 0 × 0 paměť vrací. Jedno otevření Omalovánek připraví obrysy
 * celé sady (jako scéna výběru) a otevře malování jedné omalovánky.
 */

// Phaser v Node bez okna nejde načíst; textury pláten z něj potřebují jen
// jméno události zničení scény.
vi.mock('phaser', () => ({ default: { Scenes: { Events: { DESTROY: 'destroy' } } } }));

/** Rozpočet pláten jako ve vyšetření ve WebKitu (asi 14 MB). */
const CANVAS_BUDGET_BYTES = 14 * 1024 * 1024;

/** Rozměr vrstvy barev a obrysu (iPad, `ColoringScene`). */
const WIDTH = 1024;
const HEIGHT = 768;

/** Plátna stránky se společným limitem paměti jako v Safari. */
class CanvasMemory {
  private readonly canvases = new Set<FakeCanvas>();

  constructor(readonly budget: number) {}

  /** Bajty všech pláten s kontextem. */
  usedBytes(): number {
    let bytes = 0;
    for (const canvas of this.canvases) {
      bytes += canvas.bytes();
    }
    return bytes;
  }

  create(): FakeCanvas {
    return new FakeCanvas(this);
  }

  /** Kontext pro plátno; `null`, když by plátno přesáhlo rozpočet. */
  contextFor(canvas: FakeCanvas): boolean {
    this.canvases.delete(canvas);
    if (this.usedBytes() + canvas.width * canvas.height * 4 > this.budget) {
      return false;
    }
    this.canvases.add(canvas);
    return true;
  }
}

class FakeCanvas {
  width = 300;
  height = 150;
  private context: object | null = null;

  constructor(private readonly memory: CanvasMemory) {}

  bytes(): number {
    return this.context === null ? 0 : this.width * this.height * 4;
  }

  getContext(kind: string): object | null {
    if (kind !== '2d') {
      return null;
    }
    if (this.context !== null) {
      return this.context;
    }
    if (!this.memory.contextFor(this)) {
      return null;
    }
    this.context = {
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
    };
    return this.context;
  }
}

/** Stránka s plátny s limitem paměti `budget`. */
function installCanvasMemory(budget: number): CanvasMemory {
  const memory = new CanvasMemory(budget);
  vi.stubGlobal('document', {
    createElement: (tag: string) => {
      if (tag !== 'canvas') {
        throw new Error(`neočekávaný prvek ${tag}`);
      }
      return memory.create();
    },
  });
  return memory;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Načtený obrázek obrysu (kreslí se do zkušebního plátna). */
const LOADED_OUTLINE = {} as HTMLImageElement;

/** Scéna výběru připraví obrysy celé sady po jedné (`PickerScene.loadPictures`). */
async function prepareSet(): Promise<Map<string, PreparedPicture>> {
  const assets = prepareOutlinesInTurn(COLORING_PICTURES, {
    load: () => Promise.resolve(LOADED_OUTLINE),
    prepare: (picture, image) => preparePicture(picture, image, WIDTH, HEIGHT),
    pause: () => Promise.resolve(),
  });
  const prepared = new Map<string, PreparedPicture>();
  for (const each of assets) {
    prepared.set(each.picture.id, await each.prepared);
  }
  return prepared;
}

/**
 * Jedno otevření Omalovánek: obrysy sady, odemčení zdarma jako ve scéně
 * výběru a malování domku, které se zavře (`ColoringScene` uvolní plátno
 * obrysu). Vrátí, kolik obrysů se opravdu vykreslilo.
 */
async function openColoringOnce(page: LockPage): Promise<number> {
  const prepared = await prepareSet();
  const drawn = [...prepared.values()].filter((each) => each.outline.drawn);
  const pictures = await checkablePictures(
    [...prepared.values()].map((each) => ({ prepared: Promise.resolve(each) })),
  );
  unlockPaintedPictures({
    storage: page.storage,
    pictures,
    withoutOutline: COLORING_PICTURES.filter(
      (picture) => !pictures.some((each) => each.identity.id === picture.id),
    ),
    album: { status: 'read', entries: [], recordCount: 0 },
  });
  const house = prepared.get('house');
  if (house === undefined) {
    throw new Error('domek chybí');
  }
  const painting = paintingOutline(house, WIDTH, HEIGHT);
  releaseCanvas(painting.canvas);
  return drawn.length;
}

describe('#211 AC2: Omalovánky plátna uvolňují', () => {
  it('po 10 otevřeních Omalovánek se obrysy dál připraví a klíč omalovánku odemkne', async () => {
    const memory = installCanvasMemory(CANVAS_BUDGET_BYTES);
    const device = lockDevice();

    for (let opening = 1; opening <= 10; opening += 1) {
      const drawn = await openColoringOnce(loadPage(device));
      expect(drawn, `${opening}. otevření: všechny obrysy`).toBe(COLORING_PICTURES.length);
      expect(memory.usedBytes(), `${opening}. otevření: plátna se uvolnila`).toBe(0);
    }

    const page = loadPage(device);
    completeMaps(page.keys, 2);
    const locks = openPictureLocks({
      pictures: COLORING_PICTURES,
      storage: page.storage,
      keyRewards: page.keys,
    });
    unlockByTap(choiceWith(locks), 'owl');
    expect(locks.isLocked(pictureOf('owl')), 'sova je odemčená').toBe(false);
  });

  it('plné plátno obrysu existuje jen, dokud je otevřené malování', async () => {
    const memory = installCanvasMemory(CANVAS_BUDGET_BYTES);
    const prepared = await prepareSet();
    expect(memory.usedBytes(), 'po přípravě obrysů žádné plátno').toBe(0);
    const car = prepared.get('car');
    if (car === undefined) {
      throw new Error('auto chybí');
    }

    const painting = paintingOutline(car, WIDTH, HEIGHT);

    expect(painting.drawn, 'obrys auta se v malování nakreslí').toBe(true);
    expect(memory.usedBytes(), 'otevřené malování má jedno plátno obrysu').toBe(WIDTH * HEIGHT * 4);
    releaseCanvas(painting.canvas);
    expect(memory.usedBytes(), 'zavřené malování plátno uvolní').toBe(0);
  });
});

describe('#211 AC3: když plátno nejde vytvořit, hra pokračuje', () => {
  it('obrys bez plátna zapíše varování s označením omalovánky a vrátí omalovánku bez obrysu', () => {
    installCanvasMemory(0);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const prepared = preparePicture(pictureOf('rocket'), LOADED_OUTLINE, WIDTH, HEIGHT);

    expect(prepared.outline.drawn, 'obrys se nenakreslil').toBe(false);
    expect(prepared.regions.width, 'mapa oblastí je celá plocha').toBe(WIDTH);
    expect(warn.mock.calls.flat(), 'varování s raketou').toContain('rocket');
  });

  it('ani bez jediného plátna klíč nerozmalovanou omalovánku neodmítne', async () => {
    installCanvasMemory(0);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const device = lockDevice();

    expect(await openColoringOnce(loadPage(device)), 'jen papír, který obrys nemá').toBe(1);

    const page = loadPage(device);
    completeMaps(page.keys, 2);
    const locks = openPictureLocks({
      pictures: COLORING_PICTURES,
      storage: page.storage,
      keyRewards: page.keys,
    });
    unlockByTap(choiceWith(locks), 'castle');
    expect(locks.isLocked(pictureOf('castle'))).toBe(false);
  });
});

/** Plné plátno vrstvy (1024 × 768) z plátna stránky. */
function fullCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

/**
 * Scéna Phaseru pro textury z pláten: `addCanvas` jako Phaser kontext
 * plátna vyžádá (nad limitem paměti bez textury), zničení scény pustí
 * posluchače `destroy` jako `Phaser.Scenes.Events.DESTROY`.
 */
function canvasScene() {
  const textures = new Map<string, HTMLCanvasElement>();
  const destroyListeners: Array<() => void> = [];
  const scene = {
    textures: {
      addCanvas: (key: string, canvas: HTMLCanvasElement) => {
        if (textures.has(key) || canvas.getContext('2d') === null) {
          return null;
        }
        textures.set(key, canvas);
        return {};
      },
      exists: (key: string) => textures.has(key),
      get: (key: string) => ({ getSourceImage: () => textures.get(key) }),
      remove: (key: string) => textures.delete(key),
    },
    events: {
      once: (event: string, listener: () => void) => {
        if (event === 'destroy') {
          destroyListeners.push(listener);
        }
      },
    },
  };
  const destroy = (): void => {
    destroyListeners.splice(0).forEach((listener) => listener());
  };
  return { scene: scene as never, destroy };
}

describe('#211 AC2: textury z pláten ve scénách paměť vracejí', () => {
  it('smazaná textura plátno uvolní hned a nová textura se vejde', () => {
    const memory = installCanvasMemory(CANVAS_BUDGET_BYTES);
    vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
    const { scene } = canvasScene();
    const fitting = Math.floor(CANVAS_BUDGET_BYTES / (WIDTH * HEIGHT * 4));
    for (let index = 0; index < fitting; index += 1) {
      expect(addCanvasTexture(scene, `photo${index}`, fullCanvas()), `${index}. fotka`).toBe(true);
    }
    expect(addCanvasTexture(scene, 'over', fullCanvas()), 'nad rozpočtem textura nevznikne').toBe(
      false,
    );

    removeCanvasTexture(scene, 'photo0');

    expect(memory.usedBytes(), 'smazaná fotka paměť vrátila').toBe(
      (fitting - 1) * WIDTH * HEIGHT * 4,
    );
    expect(addCanvasTexture(scene, 'next', fullCanvas()), 'další fotka se vejde').toBe(true);
  });

  it('po 10 otevřeních a zničeních scény se plátna textur dál vytvoří', () => {
    const memory = installCanvasMemory(CANVAS_BUDGET_BYTES);
    vi.stubGlobal('HTMLCanvasElement', FakeCanvas);

    for (let opening = 1; opening <= 10; opening += 1) {
      const { scene, destroy } = canvasScene();
      const layer = fullCanvas();
      layer.getContext('2d');
      trackCanvas(scene, layer);
      expect(addCanvasTexture(scene, 'photo', fullCanvas()), `${opening}. otevření: fotka`).toBe(
        true,
      );
      removeCanvasTexture(scene, 'photo');
      expect(addCanvasTexture(scene, 'sweep', fullCanvas()), `${opening}. otevření: smetení`).toBe(
        true,
      );

      // Odchod ze hry: Phaser scénu jen zničí, smetení ani vrstva se nesmazaly.
      destroy();

      expect(memory.usedBytes(), `${opening}. otevření: plátna se uvolnila`).toBe(0);
    }
  });
});
