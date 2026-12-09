import { afterEach, describe, expect, it, vi } from 'vitest';

import { readAlbum } from '../../../src/games/coloring/logic/album';
import type { BroomFeedback } from '../../../src/games/coloring/logic/pictureChoice';
import { startPictureChoice } from '../../../src/games/coloring/logic/pictureChoice';
import { loadPicturePreview } from '../../../src/games/coloring/logic/picturePreview';
import type { PicturePreview } from '../../../src/games/coloring/logic/picturePreview';
import { COLORING_PICTURES } from '../../../src/games/coloring/logic/pictureSet';
import { openColoring } from '../../../src/games/coloring/logic/savedPicture';
import type { PictureIdentity } from '../../../src/games/coloring/logic/savedPicture';
import { HOLD_TO_GO_HOME_MS } from '../../../src/shared/logic/homeButton';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  albumOf,
  albumPicturesOf,
  fillAlbum,
  openWithAlbum,
  paintLeft,
  takePhoto,
} from './albumHelpers';
import { holdTrash } from './bigPictureHelpers';
import {
  EMA,
  SwapDevice,
  albumOn,
  albumPixels,
  choiceOn,
  openBigPicture,
  pageOf,
  showPainting,
  tapContinue,
} from './continuePaintingHelpers';
import {
  PAGE_COLOR,
  isClean,
  paintPageDirectly,
  previewColors,
  settleLong,
} from './pageToAlbumHelpers';
import {
  PLACES_PER_PICKER_PAGE,
  backToPicker,
  coloringStorage,
  enterPicker,
  openFromPicker,
  tapSetPreview,
  turnPickerTo,
} from './pictureChoiceHelpers';
import {
  CHRISTMAS_SET,
  CHRISTMAS_SET_IDS,
  EXPECTED_SET,
  SET_BEFORE_218,
} from './realPicturesHelpers';
import { paint, paintedPixels, pixelsOf, twoHalves } from './savedPictureHelpers';
import { at } from './strokeHelpers';
import { MARKER_BLUE, giveColor, toolColorsOf } from './toolColorsHelpers';

/**
 * Testy k #218: vánoční stromeček, skřítek a dáreček na konci sady za
 * sovou (jako #132 a #152, aby se známé náhledy neposunuly). Sada ve hře
 * je `COLORING_PICTURES`, sada před #218 je `SET_BEFORE_218` (papír
 * a 16 omalovánek), schválně opsaná v `realPicturesHelpers.ts`.
 *
 * S 20 náhledy má výběr 2 stránky po 12 (#150): 1. stránka zůstane stejná,
 * na 2. stránce je 8 náhledů (pět z #152 a za nimi tři vánoční na místech
 * 6–8). Dítě se k nim dostane šipkou ▶ (`tapSetPreview`).
 *
 * Logika výběru, ukládání a alba obrys nezná, všechny omalovánky mají
 * proto zkušební obrys `twoHalves()` jako v #128, #132 a #152.
 * Obrysy PNG (AC2), uzavřené oblasti (AC3) a původ (AC5) testují
 * `realPictureOutlines.test.ts`, `outlineLeaks.test.ts`
 * a `openLineEnds.test.ts`, stažení obrysů až s hrou
 * `tests/shared/boundaries.test.ts`, otevřené omalovánky bez zámku
 * `allPicturesUnlocked.test.ts`, nenačtený obrys (AC4)
 * `realPictureSet.test.ts`.
 */

afterEach(() => {
  vi.useRealTimers();
});

/** Místo omalovánky v sadě ve hře (0 je papír). */
function indexInSet(picture: PictureIdentity): number {
  return COLORING_PICTURES.findIndex(
    (each) => each.id === picture.id && each.version === picture.version,
  );
}

/** Místo vánoční omalovánky na 2. stránce výběru (5–7), spočítané z pořadí v zadání. */
function placeOnSecondPage(id: string): number {
  const christmasIds: readonly string[] = CHRISTMAS_SET_IDS;
  return SET_BEFORE_218.length - PLACES_PER_PICKER_PAGE + christmasIds.indexOf(id);
}

function previewCells(preview: PicturePreview): string[] {
  const cells: string[] = [];
  for (let y = 0; y < preview.height; y += 1) {
    for (let x = 0; x < preview.width; x += 1) {
      cells.push(JSON.stringify(preview.cellAt(x, y)));
    }
  }
  return cells;
}

describe('#218 AC1: stromeček, skřítek a dáreček na konci sady za sovou', () => {
  it('na konci sady za sovou přibude stromeček, skřítek a dáreček, každý s vlastním označením verze 1', () => {
    expect(COLORING_PICTURES).toEqual(EXPECTED_SET);
    expect(COLORING_PICTURES.slice(-3), 'poslední 3 omalovánky').toEqual(CHRISTMAS_SET);
    expect(COLORING_PICTURES[COLORING_PICTURES.length - 4], 'před vánočními je sova').toEqual({
      id: 'owl',
      version: 1,
    });
    for (const picture of CHRISTMAS_SET) {
      expect(
        COLORING_PICTURES.filter((each) => each.id === picture.id),
        picture.id,
      ).toEqual([{ id: picture.id, version: 1 }]);
    }
  });

  it('výběr má 20 míst včetně papíru a domku', () => {
    const choice = enterPicker(COLORING_PICTURES);
    expect(choice.previews().length, 'náhledů ve výběru').toBe(20);
    expect(choice.previews()[0], '1. místo').toEqual({ id: 'paper', version: 1 });
    expect(choice.previews()[1], '2. místo').toEqual({ id: 'house', version: 1 });
  });

  it('dosavadní papír a 16 omalovánek zůstanou na začátku sady ve stejném pořadí a 1. stránka výběru se nezmění', () => {
    expect(COLORING_PICTURES.slice(0, SET_BEFORE_218.length)).toEqual(SET_BEFORE_218);
    expect(enterPicker(COLORING_PICTURES).pagePreviews(), '1. stránka výběru').toEqual(
      SET_BEFORE_218.slice(0, PLACES_PER_PICKER_PAGE),
    );
  });

  it('šipka ▶ nalistuje 2. stránku s 8 náhledy: pět omalovánek z #152 a za nimi stromeček, skřítek a dáreček', () => {
    const choice = enterPicker(COLORING_PICTURES);
    turnPickerTo(choice, 1);

    expect(choice.pagePreviews().length, 'náhledů na 2. stránce').toBe(8);
    expect(choice.pagePreviews(), '2. stránka').toEqual([
      ...SET_BEFORE_218.slice(PLACES_PER_PICKER_PAGE),
      ...CHRISTMAS_SET,
    ]);
    expect(choice.tapPickerArrow('next').kind, '2. stránka je poslední').toBe('edge');
    expect(choice.tapPreview(8), '9. místo 2. stránky je prázdné').toEqual({ kind: 'ignored' });

    turnPickerTo(choice, 0);
    expect(choice.pagePreviews(), 'šipka ◀ vrátí 1. stránku').toEqual(
      SET_BEFORE_218.slice(0, PLACES_PER_PICKER_PAGE),
    );
  });

  it('ťuknutí na náhled stromečku, skřítka nebo dárečku na 2. stránce otevře právě tuto omalovánku', () => {
    for (const picture of CHRISTMAS_SET) {
      const choice = enterPicker(COLORING_PICTURES);
      expect(tapSetPreview(choice, indexInSet(picture)), picture.id).toMatchObject({
        kind: 'open',
        index: placeOnSecondPage(picture.id),
        picture,
      });
      choice.paintingShown();
      expect(choice.screen(), `malování ${picture.id}`).toEqual({ kind: 'painting', picture });
    }
  });
});

describe('#218 AC1: stránky, album a obrázky dosavadních omalovánek se ukážou stejně', () => {
  it('rozmalované stránky a barvy nástrojů papíru a 16 omalovánek z doby před #218 se po rozšíření ukážou pixel po pixelu stejně', () => {
    const device = new DeviceStorage();
    const regions = twoHalves();
    const before = SET_BEFORE_218.map((_, index) => {
      const choice = enterPicker(SET_BEFORE_218);
      const game = openFromPicker(choice, index, coloringStorage(openProfiles(device)), regions);
      giveColor(game, 'marker', MARKER_BLUE);
      giveColor(game, 'brush', index % 12);
      const y = 10 + (index % 12) * 15;
      paint(game, [at(20 + Math.floor(index / 12) * 30, y), at(140, y)]);
      const shown = { pixels: pixelsOf(game, regions), tools: toolColorsOf(game) };
      backToPicker(choice, game);
      return shown;
    });

    SET_BEFORE_218.forEach((picture, index) => {
      const place = indexInSet(picture);
      expect(place, `${picture.id} je na stejném místě sady`).toBe(index);
      const choice = enterPicker(COLORING_PICTURES);
      const game = openFromPicker(choice, place, coloringStorage(openProfiles(device)), regions);
      expect(pixelsOf(game, regions), `${picture.id}: stránka pixel po pixelu`).toEqual(
        before[index]?.pixels,
      );
      expect(toolColorsOf(game), `${picture.id}: barvy nástrojů`).toEqual(before[index]?.tools);
    });
  });

  it('náhledy dosavadních omalovánek na obou stránkách výběru ukazují po rozšíření stejné barvy', () => {
    const storage = coloringStorage(openProfiles(new DeviceStorage()));
    const regions = twoHalves();
    SET_BEFORE_218.forEach((_, index) => {
      const choice = enterPicker(SET_BEFORE_218);
      const game = openFromPicker(choice, index, storage, regions);
      game.tapColor(index % 12);
      paint(game, [at(20, 100), at(140, 100)]);
      backToPicker(choice, game);
    });
    const shownBefore = SET_BEFORE_218.map((picture) =>
      previewCells(loadPicturePreview({ storage, picture, regions, width: 40, height: 30 })),
    );

    const choice = enterPicker(COLORING_PICTURES);
    const shownAfter = choice.previews().slice(0, SET_BEFORE_218.length);
    expect(shownAfter, 'dosavadní náhledy na stejných místech').toEqual(SET_BEFORE_218);
    shownAfter.forEach((picture, index) => {
      expect(
        previewCells(loadPicturePreview({ storage, picture, regions, width: 40, height: 30 })),
        `náhled ${picture.id}`,
      ).toEqual(shownBefore[index]);
    });
  });

  it('album s obrázky dosavadních omalovánek se po rozšíření ukáže celé, ve stejném pořadí a pixel po pixelu stejně', async () => {
    const device = new SwapDevice();
    const records = device.records();
    for (const picture of SET_BEFORE_218) {
      await fillAlbum(records, 1, picture, SET_BEFORE_218);
    }
    const regions = twoHalves();
    const before = await albumOf(records, SET_BEFORE_218);
    const after = await albumOf(records, COLORING_PICTURES);

    expect(before.status).toBe('read');
    expect(after.status).toBe('read');
    const entriesBefore = before.status === 'read' ? before.entries : [];
    const entriesAfter = after.status === 'read' ? after.entries : [];
    expect(entriesBefore.length, 'obrázků v albu před #218').toBe(SET_BEFORE_218.length);
    expect(
      entriesAfter.map((entry) => entry.picture),
      'omalovánky obrázků alba od nejnovějšího',
    ).toEqual(entriesBefore.map((entry) => entry.picture));
    entriesAfter.forEach((entry, index) => {
      const old = entriesBefore[index];
      expect(
        pixelsOf(entry.colors, regions),
        `obrázek alba ${index + 1} (${entry.picture.id})`,
      ).toEqual(old === undefined ? [] : pixelsOf(old.colors, regions));
    });
  });

  it('vánoční omalovánky začínají s prázdnou stránkou, i když dítě dosavadní omalovánky rozmalovalo', () => {
    const storage = coloringStorage(openProfiles(new DeviceStorage()));
    const regions = twoHalves();
    SET_BEFORE_218.forEach((_, index) => {
      const choice = enterPicker(SET_BEFORE_218);
      const game = openFromPicker(choice, index, storage, regions);
      paint(game, [at(20, 100), at(140, 100)]);
      backToPicker(choice, game);
    });

    for (const picture of CHRISTMAS_SET) {
      const game = openFromPicker(
        enterPicker(COLORING_PICTURES),
        indexInSet(picture),
        storage,
        regions,
      );
      expect(paintedPixels(game, regions), picture.id).toBe(0);
    }
  });
});

describe('#218 AC4: fotoaparát, album, Malovat dál a koště fungují i pro vánoční omalovánky', () => {
  it('obrázek vánoční omalovánky vyfocený fotoaparátem je v albu u své omalovánky', async () => {
    const device = new SwapDevice();
    const records = device.records();
    const regions = twoHalves();
    for (const [index, picture] of CHRISTMAS_SET.entries()) {
      const game = await openWithAlbum({
        storage: undefined,
        records,
        picture,
        pictures: COLORING_PICTURES,
      });
      paintLeft(game, index + 1);
      const photographed = pixelsOf(game, regions);
      const result = await takePhoto(game);
      expect(result.kind, `${picture.id}: uložení do alba`).toBe('saved');

      const album = await albumOf(records, COLORING_PICTURES);
      const newest = album.status === 'read' ? album.entries[0] : undefined;
      expect(newest?.picture, `${picture.id}: nejnovější obrázek alba`).toEqual(picture);
      expect(
        newest === undefined ? [] : pixelsOf(newest.colors, regions),
        `${picture.id}: pixel po pixelu`,
      ).toEqual(photographed);
    }
  });

  it('kniha otevře album s obrázky stromečku, skřítka a dárečku a ťuknutí na obrázek ukáže velký obrázek', async () => {
    const device = new SwapDevice();
    for (const picture of CHRISTMAS_SET) {
      await fillAlbum(device.records(), 1, picture, COLORING_PICTURES);
    }
    vi.useFakeTimers();
    const page = choiceOn(device, { pictures: albumPicturesOf(COLORING_PICTURES) });
    const album = await albumOn(page);
    const shown = album.status === 'read' ? album.entries.map((entry) => entry.picture) : [];
    expect(shown, 'album od nejnovějšího').toEqual([...CHRISTMAS_SET].reverse());

    const entry = await openBigPicture(page, 0);
    expect(entry.picture, 'velký obrázek dárečku').toEqual({ id: 'gift', version: 1 });
  });

  it('obrázek vánoční omalovánky jde v albu smazat podržením koše 1 s', async () => {
    for (const picture of CHRISTMAS_SET) {
      vi.useRealTimers();
      const device = new SwapDevice();
      await fillAlbum(device.records(), 2, picture, COLORING_PICTURES);
      vi.useFakeTimers();
      const page = choiceOn(device, { pictures: albumPicturesOf(COLORING_PICTURES) });
      await openBigPicture(page, 0);

      const result = await holdTrash({
        choice: page.choice,
        records: page.records,
        feedback: page.trashFeedback,
      });
      expect(result, `${picture.id}: obrázek se smazal`).toEqual({ kind: 'deleted' });
      const album = await albumOn(page);
      expect(
        album.status === 'read' ? album.entries.length : -1,
        `${picture.id}: zbyl 1 obrázek`,
      ).toBe(1);
    }
  });

  it('štětec Malovat dál na velkém obrázku vánoční omalovánky otevře malování té omalovánky s obrázkem z alba', async () => {
    for (const picture of CHRISTMAS_SET) {
      vi.useRealTimers();
      const device = new SwapDevice();
      await fillAlbum(device.records(), 2, picture, COLORING_PICTURES);
      vi.useFakeTimers();
      const page = choiceOn(device, { pictures: albumPicturesOf(COLORING_PICTURES) });
      const entry = await openBigPicture(page, 1);
      const albumPicture = pixelsOf(entry.colors, page.regions);

      const outcome = await tapContinue(page);
      expect(outcome, `${picture.id}: štětec otevře malování`).toEqual({
        kind: 'opened',
        picture,
      });
      const game = await showPainting(page, picture);
      expect(pixelsOf(game, page.regions), `${picture.id}: obrázek z alba`).toEqual(albumPicture);
    }
  });

  it('podržení koštěte 1 s vymaže rozmalovanou stránku vánoční omalovánky otevřené z 2. stránky výběru', async () => {
    for (const picture of CHRISTMAS_SET) {
      vi.useFakeTimers();
      const device = new SwapDevice();
      const storage = device.storage();
      const records = device.records();
      const pictures = albumPicturesOf(COLORING_PICTURES);
      const regions = twoHalves();
      const feedback: BroomFeedback[] = [];
      const choice = startPictureChoice(COLORING_PICTURES, {
        now: () => Date.now(),
        records,
        storage,
        albumPictures: pictures,
        onBroom: (event) => {
          feedback.push(event);
        },
      });
      expect(tapSetPreview(choice, indexInSet(picture)).kind, picture.id).toBe('open');
      const contents = await readAlbum(records, pictures);
      const game = openColoring({
        regions,
        picture,
        storage,
        album: { records, contents },
        origin: 'picker',
      });
      choice.attachPainting(game);
      choice.paintingShown();
      vi.advanceTimersByTime(HOLD_TO_GO_HOME_MS);
      paintLeft(game, 3);
      expect(paintedPixels(game, regions), `${picture.id}: dítě malovalo`).toBeGreaterThan(0);

      choice.broomButton.press(1);
      vi.advanceTimersByTime(1000);
      choice.broomButton.release(1);

      expect(
        feedback.filter((event) => event.kind === 'cleared').length,
        `${picture.id}: koště stránku zrušilo`,
      ).toBe(1);
      expect(paintedPixels(game, regions), `${picture.id}: čistý obrys`).toBe(0);
      expect(choice.screen().kind, `${picture.id}: dítě zůstane v malování`).toBe('painting');
      vi.useRealTimers();
    }
  });
});

describe('#218 AC4: rozmalovaná vánoční omalovánka jde do alba sama a náhled je čistý (#141)', () => {
  it('po odchodu domečkem z rozmalované vánoční omalovánky je obrázek v albu a náhled ve výběru je čistý obrys', async () => {
    for (const picture of CHRISTMAS_SET) {
      vi.useFakeTimers();
      const device = new SwapDevice();
      const page = choiceOn(device, { pictures: albumPicturesOf(COLORING_PICTURES) });
      expect(tapSetPreview(page.choice, indexInSet(picture)).kind, picture.id).toBe('open');
      const game = await showPainting(page, picture);
      vi.advanceTimersByTime(HOLD_TO_GO_HOME_MS);
      paintLeft(game, PAGE_COLOR);
      const painted = pixelsOf(game, page.regions);

      expect(page.choice.holdHome(), `${picture.id}: domeček vede na výběr`).toBe('toPicker');
      await page.choice.paintingLeft(game);
      await settleLong();

      const album = await albumPixels(device, EMA, page.pictures);
      expect(album[0], `${picture.id}: nejnovější obrázek alba`).toEqual(painted);
      expect(isClean(pageOf(device, picture)), `${picture.id}: stránka je čistá`).toBe(true);
      expect(previewColors(page.storage, picture), `${picture.id}: náhled je čistý obrys`).toEqual(
        [],
      );
      vi.useRealTimers();
    }
  });

  it('rozmalovaná stránka vánoční omalovánky z dřívějška se při otevření Omalovánek přesune do alba', async () => {
    for (const picture of CHRISTMAS_SET) {
      const device = new SwapDevice();
      const painted = paintPageDirectly(device, picture, PAGE_COLOR);
      const page = choiceOn(device, { pictures: albumPicturesOf(COLORING_PICTURES) });

      await page.choice.movePagesToAlbum();
      await settleLong();

      const album = await albumPixels(device, EMA, page.pictures);
      expect(album[0], `${picture.id}: obrázek je v albu`).toEqual(painted);
      expect(isClean(pageOf(device, picture)), `${picture.id}: stránka je čistá`).toBe(true);
      expect(previewColors(page.storage, picture), `${picture.id}: náhled je čistý obrys`).toEqual(
        [],
      );
    }
  });
});
