import { describe, expect, it, vi } from 'vitest';

import {
  OUTLINE_LOAD_LIMIT_MS,
  waitForOutlineImage,
} from '../../../src/games/coloring/logic/outlineImageLoad';
import type { LoadingImage } from '../../../src/games/coloring/logic/outlineImageLoad';
import {
  checkablePictures,
  prepareOutlinesInTurn,
} from '../../../src/games/coloring/logic/outlinePreparation';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import { settle } from './albumHelpers';
import { pictureChoice, tapPicture } from './coloringPageHelpers';
import { twoHalves } from './savedPictureHelpers';

/**
 * Testy k #203 (Safari na iPadu): příprava obrysů omalovánek. Do #212 byly
 * v `keyUnlockSafari.test.ts` spolu s testy zámků a klíčů; ty jsou od #212
 * pryč, testy obrysů zůstaly. Rozdíly Safari, které testy napodobují:
 *
 * - Safari má na všechna plátna stránky pevný limit paměti. Nad ním
 *   `getContext('2d')` vrátí `null` a Phaser vyhodí výjimku. Napodobí ho
 *   příprava, která vyhodí výjimku.
 * - Safari umí zamítnout `decode()` načteného obrázku; obrys pak chyběl.
 *   Napodobí ho podvržený obrázek.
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

/** Safari nad limitem paměti pláten: Phaser nevytvoří texturu a vyhodí výjimku. */
function canvasLimitError(): Error {
  return new TypeError("null is not an object (evaluating 'this.context.getImageData')");
}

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

/** Připravená omalovánka v testu: obrys vykreslený, mapa oblastí zkušební. */
function preparedOf(picture: PictureIdentity) {
  return { picture, outline: { drawn: true }, regions: twoHalves() };
}

describe('#203 Safari: jeden nepřipravený obrys nezastaví ostatní', () => {
  it('když se jeden obrys nepřipraví, ostatní se připraví a omalovánky se otevřou', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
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

    expect(
      pictures.map((picture) => picture.identity.id),
      'připravené omalovánky bez kočky',
    ).toEqual(COLORING_PICTURES.map((picture) => picture.id).filter((id) => id !== 'cat'));
    // Upraveno k #218 AC1: poslední omalovánkou sady je dáreček.
    expect(tapPicture(pictureChoice(), 'gift').kind, 'poslední omalovánka sady').toBe('open');
    warn.mockRestore();
  });
});
