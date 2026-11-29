import { describe, expect, it, vi } from 'vitest';

import type { AlbumContents } from '../../../src/games/coloring/logic/album';
import {
  FREE_CHECK_LIMIT_MS,
  checkPaintedPicturesOnce,
} from '../../../src/games/coloring/logic/freeUnlockCheck';
import {
  OUTLINE_LOAD_LIMIT_MS,
  waitForOutlineImage,
} from '../../../src/games/coloring/logic/outlineImageLoad';
import type { LoadingImage } from '../../../src/games/coloring/logic/outlineImageLoad';
import {
  checkablePictures,
  prepareOutlinesInTurn,
} from '../../../src/games/coloring/logic/outlinePreparation';
import {
  openPictureLocks,
  unlockPaintedPictures,
} from '../../../src/games/coloring/logic/pictureLocks';
import type { PictureLocks } from '../../../src/games/coloring/logic/pictureLocks';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import {
  UNLOCK_FINISH_LIMIT_MS,
  finishUnlock,
} from '../../../src/games/coloring/logic/unlockFinish';
import type { UnlockFinishSteps } from '../../../src/games/coloring/logic/unlockFinish';
import { settle } from './albumHelpers';
import {
  advanceLockClock,
  choiceWith,
  completeMaps,
  enterColoring,
  loadPage,
  lockDevice,
  pictureOf,
  setPictures,
  tapPicture,
} from './pictureLocksHelpers';
import type { LockPage } from './pictureLocksHelpers';
import { twoHalves } from './savedPictureHelpers';

/**
 * Testy k #203 (Safari na iPadu): klíč doletí do zámku a otočí se, ale
 * omalovánka zůstane zamčená. Chromium chybu neukázal, příčiny jsou
 * v rozdílech Safari, které tu testy napodobují:
 *
 * - Safari má na všechna plátna stránky pevný limit paměti. Nad ním
 *   `getContext('2d')` vrátí `null` a Phaser při další textuře (otevřený
 *   zámek po utracení klíče) vyhodí výjimku. Výjimka v animaci zastaví
 *   herní smyčku: obrazovka zamrzne s otočeným klíčem v zavřeném zámku.
 *   Napodobí ho krok, který vyhodí výjimku, nebo animace, která nedoběhne.
 * - Když čtení alba nebo příprava obrysu skončí výjimkou nebo se nikdy
 *   nedokončí, odemčení zdarma neproběhlo a klíč v zámku čekal
 *   donekonečna (#195). Napodobí ho zamítnutý a nikdy nesplněný slib.
 * - Safari umí zamítnout `decode()` načteného obrázku; obrys pak chyběl
 *   a klíč omalovánku neodemkl (#140 AC2). Napodobí ho podvržený obrázek.
 */

/** Ruční časovač skutečného času: běží jen, když ho test posune. */
function manualTimers() {
  let now = 0;
  const pending: { at: number; run: () => void; cancelled: boolean }[] = [];
  return {
    after(ms: number, run: () => void): () => void {
      const timer = { at: now + ms, run, cancelled: false };
      pending.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
    advance(ms: number): void {
      now += ms;
      for (const timer of [...pending]) {
        if (!timer.cancelled && timer.at <= now) {
          timer.cancelled = true;
          timer.run();
        }
      }
    },
  };
}

/** Co dítě po utraceném klíči vidí; kroky scény jako podvrhy. */
function unlockScreen(overrides: Partial<UnlockFinishSteps> = {}) {
  const timers = manualTimers();
  const seen = {
    keyTurned: false,
    lockOpened: false,
    lockHidden: false,
    paintingOpened: 0,
    running: true,
  };
  const steps: UnlockFinishSteps = {
    turnKey: (done) => {
      seen.keyTurned = true;
      done();
    },
    showSpentKey: () => undefined,
    openLock: (done) => {
      seen.lockOpened = true;
      done();
    },
    showUnlocked: () => {
      seen.lockHidden = true;
    },
    openPainting: () => {
      seen.paintingOpened += 1;
    },
    isRunning: () => seen.running,
    after: timers.after,
    ...overrides,
  };
  return { steps, seen, timers };
}

/** Safari nad limitem paměti pláten: Phaser nevytvoří texturu a vyhodí výjimku. */
function canvasLimitError(): Error {
  return new TypeError("null is not an object (evaluating 'this.context.getImageData')");
}

/** Dítě má celý klíč a ťukne dvakrát na auto: klíč se utratí. */
async function spendKeyOnCar(): Promise<{ device: ReturnType<typeof lockDevice>; page: LockPage }> {
  const device = lockDevice();
  const page = loadPage(device);
  completeMaps(page.keys, 2);
  // Dřívější otevření: odemčení zdarma už proběhlo.
  await enterColoring(loadPage(device));
  const choice = choiceWith(await enterColoring(page));
  expect(tapPicture(choice, 'car').kind, 'první ťuknutí pošle klíč').toBe('keyToLock');
  choice.keyLanded();
  expect(tapPicture(choice, 'car').kind, 'druhé ťuknutí klíč utratí').toBe('unlocked');
  return { device, page };
}

describe('#203 Safari: po utraceném klíči se omalovánka vždy otevře', () => {
  it('když Safari po utracení klíče nevytvoří plátno otevřeného zámku, zámek zmizí a malování se otevře', async () => {
    const { device } = await spendKeyOnCar();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const screen = unlockScreen({
      openLock: () => {
        throw canvasLimitError();
      },
    });

    expect(() => finishUnlock(screen.steps), 'výjimka nezastaví herní smyčku').not.toThrow();

    expect(screen.seen.keyTurned, 'klíč se otočil').toBe(true);
    expect(screen.seen.lockHidden, 'zámek na náhledu zmizel').toBe(true);
    expect(screen.seen.paintingOpened, 'malování se otevřelo jednou').toBe(1);
    const reloaded = await enterColoring(loadPage(device));
    expect(reloaded.isLocked(pictureOf('car')), 'auto zůstane odemčené i po obnovení').toBe(false);
    expect(reloaded.keyIndicator(), 'klíč je utracený jen jednou').toEqual({
      wholeKeys: 0,
      hasHalf: false,
    });
    warn.mockRestore();
  });

  it('když selže už překreslení ukazatele klíčů, malování se otevře a nic nevyletí ven', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const screen = unlockScreen({
      showSpentKey: () => {
        throw canvasLimitError();
      },
    });

    expect(() => finishUnlock(screen.steps)).not.toThrow();

    expect(screen.seen.lockHidden, 'zámek zmizel').toBe(true);
    expect(screen.seen.paintingOpened, 'malování').toBe(1);
    warn.mockRestore();
  });

  it('když otočení klíče nikdy nedoběhne (zastavená smyčka), malování se otevře po limitu skutečného času', () => {
    const screen = unlockScreen({ turnKey: () => undefined });

    finishUnlock(screen.steps);
    screen.timers.advance(UNLOCK_FINISH_LIMIT_MS - 1);
    expect(screen.seen.paintingOpened, 'těsně před limitem se ještě čeká na animaci').toBe(0);
    screen.timers.advance(1);

    expect(screen.seen.lockHidden, 'zámek zmizel').toBe(true);
    expect(screen.seen.paintingOpened, 'malování se otevřelo').toBe(1);
  });

  it('když animace doběhne, malování se otevře až po otevření zámku a jen jednou', () => {
    const order: string[] = [];
    const screen = unlockScreen({
      turnKey: (done) => {
        order.push('klíč');
        done();
      },
      openLock: (done) => {
        order.push('zámek');
        done();
      },
      openPainting: () => {
        order.push('malování');
      },
    });

    finishUnlock(screen.steps);
    screen.timers.advance(UNLOCK_FINISH_LIMIT_MS);

    expect(order).toEqual(['klíč', 'zámek', 'malování']);
    expect(screen.seen.lockHidden, 'záchrana nebyla potřeba').toBe(false);
  });

  it('pozdě doběhnutá animace po záchraně malování znovu neotevře', () => {
    const lateTurn: { done: () => void } = { done: () => undefined };
    const screen = unlockScreen({
      turnKey: (done) => {
        lateTurn.done = done;
      },
    });

    finishUnlock(screen.steps);
    screen.timers.advance(UNLOCK_FINISH_LIMIT_MS);
    lateTurn.done();

    expect(screen.seen.paintingOpened, 'malování jen jednou').toBe(1);
    expect(screen.seen.lockOpened, 'zámek se už neotvírá').toBe(false);
  });

  it('po odchodu ze hry se po limitu nic neotevře', () => {
    const screen = unlockScreen({ turnKey: () => undefined });

    finishUnlock(screen.steps);
    screen.seen.running = false;
    screen.timers.advance(UNLOCK_FINISH_LIMIT_MS);

    expect(screen.seen.paintingOpened).toBe(0);
    expect(screen.seen.lockHidden).toBe(false);
  });
});

/** Omalovánky právě otevřené: zámky čekají na odemčení zdarma ze scény. */
function openingColoring(page: LockPage, reading: Promise<AlbumContents>) {
  let ready = false;
  const checked: boolean[] = [];
  const timers = manualTimers();
  const locks: PictureLocks = openPictureLocks({
    pictures: COLORING_PICTURES,
    storage: page.storage,
    keyRewards: page.keys,
    freeCheckDone: () => ready,
  });
  const choice = choiceWith(locks);
  checkPaintedPicturesOnce({
    reading,
    pictures: setPictures,
    storage: page.storage,
    isRunning: () => true,
    after: timers.after,
    onReady: () => {
      ready = true;
    },
    onChecked: (late) => checked.push(late),
  });
  return { locks, choice, checked, timers, isReady: () => ready };
}

/** Dítě ťukne dvakrát na auto, zatímco odemčení zdarma ještě běží. */
function tapCarTwiceWhileChecking(choice: ReturnType<typeof choiceWith>): void {
  expect(tapPicture(choice, 'car').kind, 'první ťuknutí pošle klíč').toBe('keyToLock');
  choice.keyLanded();
  advanceLockClock(1200);
  expect(tapPicture(choice, 'car').kind, 'druhé ťuknutí během kontroly').toBe('keyWaits');
}

describe('#203 Safari: klíč v zámku nečeká na odemčení zdarma donekonečna', () => {
  it('když čtení alba skončí výjimkou, zapamatované druhé ťuknutí auto odemkne', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    const opening = openingColoring(
      page,
      Promise.reject(
        new DOMException('Connection to Indexed Database server lost', 'UnknownError'),
      ),
    );
    tapCarTwiceWhileChecking(opening.choice);

    await settle();

    expect(opening.isReady(), 'kontrola proběhla i bez alba').toBe(true);
    expect(opening.choice.freeCheckFinished()?.kind, 'po kontrole').toBe('unlocked');
    expect(opening.locks.isLocked(pictureOf('car'))).toBe(false);
    expect(page.keys.balance().wholeKeys, 'klíč se utratil').toBe(0);
    warn.mockRestore();
  });

  it('když se čtení alba nikdy nedokončí, klíč se po limitu vrátí nespotřebovaný a nic nezamrzne', () => {
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    const opening = openingColoring(page, new Promise<AlbumContents>(() => undefined));
    tapCarTwiceWhileChecking(opening.choice);

    opening.timers.advance(FREE_CHECK_LIMIT_MS - 1);
    expect(opening.isReady(), 'před limitem se čeká').toBe(false);
    opening.timers.advance(1);

    expect(opening.isReady(), 'po limitu se kontrola počítá za hotovou').toBe(true);
    expect(opening.choice.freeCheckFinished()?.kind, 'zámek se jen zhoupne').toBe('locked');
    expect(opening.choice.keyInLock(), 'klíč se vrátil do ukazatele').toBeNull();
    expect(page.keys.balance().wholeKeys, 'nic se neutratilo').toBe(1);
  });

  it('pozdě dočtené album po limitu kontrolu dokončí a auto pak klíč odemkne', async () => {
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    let finishReading: (album: AlbumContents) => void = () => undefined;
    const opening = openingColoring(
      page,
      new Promise<AlbumContents>((resolve) => {
        finishReading = resolve;
      }),
    );
    opening.timers.advance(FREE_CHECK_LIMIT_MS);

    finishReading({ status: 'read', entries: [], recordCount: 0 });
    await settle();

    expect(opening.checked, 'kontrola proběhla dodatečně').toEqual([true]);
    expect(tapPicture(opening.choice, 'car').kind).toBe('keyToLock');
    opening.choice.keyLanded();
    expect(tapPicture(opening.choice, 'car').kind, 'druhé ťuknutí odemkne').toBe('unlocked');
  });

  it('když čtení doběhne včas, kontrola proběhne jednou a limit už nic neudělá', async () => {
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    const opening = openingColoring(
      page,
      Promise.resolve({ status: 'read', entries: [], recordCount: 0 }),
    );

    await settle();
    opening.timers.advance(FREE_CHECK_LIMIT_MS);

    expect(opening.checked, 'jedna kontrola včas').toEqual([false]);
  });
});

/** Obrázek obrysu, jak se chová v Safari. */
class SafariImage implements LoadingImage {
  complete = false;
  naturalWidth = 0;
  private readonly listeners = new Map<string, (() => void)[]>();

  constructor(private readonly decodeResult: Promise<void>) {}

  decode(): Promise<void> {
    return this.decodeResult;
  }

  addEventListener(type: 'load' | 'error', listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  finishLoading(): void {
    this.complete = true;
    this.naturalWidth = 1024;
    for (const listener of this.listeners.get('load') ?? []) {
      listener();
    }
  }

  failLoading(): void {
    this.complete = true;
    for (const listener of this.listeners.get('error') ?? []) {
      listener();
    }
  }
}

function encodingError(): DOMException {
  return new DOMException('Decoding failed', 'EncodingError');
}

describe('#203 Safari: obrys, který Safari odmítl dekódovat, se neztratí', () => {
  it('načtený obrys se zamítnutým dekódováním se použije', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const image = new SafariImage(Promise.reject(encodingError()));
    image.finishLoading();

    await expect(waitForOutlineImage(image, manualTimers().after)).resolves.toBe(true);
    warn.mockRestore();
  });

  it('obrys, který se načte až po zamítnutém dekódování, se použije', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const image = new SafariImage(Promise.reject(encodingError()));
    const waiting = waitForOutlineImage(image, manualTimers().after);
    await settle();

    image.finishLoading();

    await expect(waiting).resolves.toBe(true);
    warn.mockRestore();
  });

  it('obrys, který se opravdu nenačte, se nepoužije', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const image = new SafariImage(Promise.reject(encodingError()));
    const waiting = waitForOutlineImage(image, manualTimers().after);
    await settle();

    image.failLoading();

    await expect(waiting).resolves.toBe(false);
    warn.mockRestore();
  });

  it('když dekódování nikdy neskončí, načtený obrys se po limitu použije', async () => {
    const image = new SafariImage(new Promise<void>(() => undefined));
    const timers = manualTimers();
    const waiting = waitForOutlineImage(image, timers.after);
    image.complete = true;
    image.naturalWidth = 1024;

    timers.advance(OUTLINE_LOAD_LIMIT_MS);

    await expect(waiting).resolves.toBe(true);
  });

  it('obrys, který se načte, zatímco dekódování ještě visí, se použije hned po načtení', async () => {
    const image = new SafariImage(new Promise<void>(() => undefined));
    const waiting = waitForOutlineImage(image, manualTimers().after);

    image.finishLoading();

    await expect(waiting).resolves.toBe(true);
  });

  it('dekódovaný obrys se použije hned', async () => {
    const image = new SafariImage(Promise.resolve());

    await expect(waitForOutlineImage(image, manualTimers().after)).resolves.toBe(true);
  });
});

/**
 * Scéna pro textury ikon: načtené zdroje `loaded` (klíče podle
 * `iconSourceKey`) a vytvoření plátna textury podle `createCanvas`
 * (v Safari nad limitem paměti výjimka).
 */
function iconScene(loaded: readonly string[], createCanvas: () => unknown) {
  const textures = new Set<string>(loaded);
  const removed: string[] = [];
  const scene = {
    textures: {
      exists: (key: string) => textures.has(key),
      get: () => ({ getSourceImage: () => new FakeHtmlImage() }),
      createCanvas: (key: string) => {
        textures.add(key);
        return createCanvas();
      },
      remove: (key: string) => {
        textures.delete(key);
        removed.push(key);
      },
    },
  };
  return { scene, removed, textures };
}

/** Náhrada `HTMLImageElement`, aby ikona měla načtený zdroj. */
class FakeHtmlImage {}

describe('#203 Safari: ikona otevřeného zámku nad limitem paměti pláten', () => {
  it('když Safari nedá plátno pro ikonu, ikona se nevytvoří a výjimka nevyletí', async () => {
    vi.stubGlobal('HTMLImageElement', FakeHtmlImage);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { iconFileTexture, iconSourceKey } =
      await import('../../../src/games/coloring/scenes/toolIconTextures');
    const source = iconSourceKey('unlocked.svg');
    const { scene, removed, textures } = iconScene([source], () => {
      throw canvasLimitError();
    });

    const texture = iconFileTexture(scene as never, 'unlocked.svg', 40);

    expect(texture, 'bez ikony (náhled ukáže emoji zámku)').toBeNull();
    expect([...textures], 'v paměti nezůstala prázdná textura').toEqual([source]);
    expect(removed).toHaveLength(1);
    warn.mockRestore();
    vi.unstubAllGlobals();
  });
});

/** Připravená omalovánka v testu: obrys vykreslený, mapa oblastí zkušební. */
function preparedOf(picture: PictureIdentity) {
  return { picture, outline: { drawn: true }, regions: twoHalves() };
}

describe('#203 Safari: jeden nepřipravený obrys nezastaví ostatní', () => {
  it('když se jeden obrys nepřipraví, ostatní se připraví a zkontrolují', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const page = loadPage(lockDevice());
    completeMaps(page.keys, 2);
    const assets = prepareOutlinesInTurn(COLORING_PICTURES, {
      load: () => Promise.resolve(null),
      prepare: (picture) => {
        if (picture.id === 'cat') {
          // Safari nad limitem paměti pláten: příprava kočky vyhodí výjimku.
          throw canvasLimitError();
        }
        return preparedOf(picture);
      },
      pause: () => Promise.resolve(),
    });

    const pictures = await checkablePictures(assets);
    unlockPaintedPictures({
      storage: page.storage,
      pictures,
      album: { status: 'read', entries: [], recordCount: 0 },
    });
    const locks = openPictureLocks({
      pictures: COLORING_PICTURES,
      storage: page.storage,
      keyRewards: page.keys,
    });

    expect(
      pictures.map((picture) => picture.identity.id),
      'připravené omalovánky bez kočky',
    ).toEqual(COLORING_PICTURES.map((picture) => picture.id).filter((id) => id !== 'cat'));
    const choice = choiceWith(locks);
    expect(tapPicture(choice, 'owl').kind, 'poslední omalovánka sady: klíč letí').toBe('keyToLock');
    choice.keyLanded();
    expect(tapPicture(choice, 'owl').kind, 'zkontrolovanou sovu klíč odemkne').toBe('unlocked');
    warn.mockRestore();
  });
});
