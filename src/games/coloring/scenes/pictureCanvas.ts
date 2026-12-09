/// <reference types="vite/client" />
/**
 * Obrysy omalovánek sady (#88, #124) vykreslené do plátna. Ze stejného
 * plátna se spočítá mapa oblastí (`getImageData`) a nakreslí obrys nad
 * vrstvou barev, takže obrys na obrazovce přesně sedí s hranicemi oblastí.
 * Obrys domku je SVG, obrysy skutečných omalovánek (#128) jsou PNG z nástroje
 * `tools/design/outline-from-image.mjs`. Všechny jsou v repozitáři a stáhnou
 * se až s hrou z vlastního serveru, nic se nestahuje z cizích serverů.
 * Při změně obrysu se v `logic/pictureSet.ts` zvýší verze omalovánky (#92).
 * Prázdný papír (#151) obrys nemá: jeho plátno zůstane průhledné a mapa
 * oblastí je celá plocha jako jedna oblast (`blankPaperRegions`).
 */

import { blankPaperRegions, isBlankPaper } from '../logic/blankPaper';
import { waitForOutlineImage } from '../logic/outlineImageLoad';
import { afterRealTime } from '../logic/realTime';
import { buildRegionMap, outlineFromImage } from '../logic/regionMap';
import type { OutlineImage, RegionMap } from '../logic/regionMap';
import type { PictureIdentity } from '../logic/savedPicture';
import { releaseCanvas } from './canvasMemory';
import butterflyUrl from '../pictures/butterfly.png';
import carUrl from '../pictures/car.png';
import castleUrl from '../pictures/castle.png';
import catUrl from '../pictures/cat.png';
import dinosaurUrl from '../pictures/dinosaur.png';
import dogUrl from '../pictures/dog.png';
import elfUrl from '../pictures/elf.png';
import fishUrl from '../pictures/fish.png';
import giftUrl from '../pictures/gift.png';
import houseSvg from '../pictures/house.svg?raw';
import mermaidUrl from '../pictures/mermaid.png';
import ornamentUrl from '../pictures/ornament.png';
import owlUrl from '../pictures/owl.png';
import rainbowUrl from '../pictures/rainbow.png';
import rocketUrl from '../pictures/rocket.png';
import seaUrl from '../pictures/sea.png';
import tractorUrl from '../pictures/tractor.png';
import treeUrl from '../pictures/tree.png';
import unicornUrl from '../pictures/unicorn.png';

/** SVG obrysu podle označení omalovánky ze sady (domek). */
const OUTLINE_SVGS: Readonly<Record<string, string>> = {
  house: houseSvg,
};

/** Adresa PNG obrysu podle označení omalovánky ze sady (#128, #132, #152, #218). */
const OUTLINE_PNG_URLS: Readonly<Record<string, string>> = {
  cat: catUrl,
  dog: dogUrl,
  car: carUrl,
  butterfly: butterflyUrl,
  fish: fishUrl,
  sea: seaUrl,
  mermaid: mermaidUrl,
  rainbow: rainbowUrl,
  ornament: ornamentUrl,
  unicorn: unicornUrl,
  dinosaur: dinosaurUrl,
  rocket: rocketUrl,
  tractor: tractorUrl,
  castle: castleUrl,
  owl: owlUrl,
  tree: treeUrl,
  elf: elfUrl,
  gift: giftUrl,
};

/** Plátno s obrysem a jestli se obrys opravdu vykreslil. */
export interface PictureOutline {
  readonly canvas: HTMLCanvasElement;
  readonly drawn: boolean;
}

/**
 * Omalovánka připravená k malování i k náhledu: obrázek obrysu, mapa
 * oblastí a jestli se obrys při přípravě opravdu vykreslil. Plné plátno
 * obrysu si nedrží (#211): po spočítání mapy oblastí se uvolní a znovu
 * vznikne jen pro otevřené malování (`paintingOutline`).
 */
export interface PreparedPicture {
  readonly picture: PictureIdentity;
  /** Načtený obrys pro ostré zmenšení v náhledu; `null`, když se nenačetl. */
  readonly image: HTMLImageElement | null;
  readonly outline: { readonly drawn: boolean };
  readonly regions: RegionMap;
}

/** Načte obrázek obrysu omalovánky; `null`, když nejde načíst. */
export async function loadOutlineImage(picture: PictureIdentity): Promise<HTMLImageElement | null> {
  if (isBlankPaper(picture)) {
    // Papír nemá obrys, není co načítat.
    return null;
  }
  const svg = OUTLINE_SVGS[picture.id];
  if (svg !== undefined) {
    return loadSvgOutline(svg);
  }
  const pngUrl = OUTLINE_PNG_URLS[picture.id];
  if (pngUrl !== undefined) {
    return loadImageFrom(pngUrl);
  }
  console.warn('omalovánka nemá obrys', picture.id);
  return null;
}

/** SVG obrysu se načte z dočasné adresy v paměti, která se pak hned uvolní. */
async function loadSvgOutline(svg: string): Promise<HTMLImageElement | null> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    return await loadImageFrom(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Obrázek z adresy; `null`, když se nenačte. Zamítnuté `decode()` u načteného
 * obrázku (Safari) obrázek nezahodí (#203, `waitForOutlineImage`).
 */
async function loadImageFrom(url: string): Promise<HTMLImageElement | null> {
  try {
    const image = new Image();
    image.src = url;
    // Události načtení přijdou až po tomto kroku, čekání je proto zachytí.
    if (await waitForOutlineImage(image, afterRealTime)) {
      return image;
    }
    // Obrázek se nenačetl: plocha zůstane bez obrysu jako jedna oblast, hrát jde dál.
    console.warn('obrys omalovánky se nenačetl', url);
    return null;
  } catch (error) {
    console.warn('obrys omalovánky se nenačetl', error);
    return null;
  }
}

/**
 * Plátno s obrysem v rozměrech vrstvy barev. Když plátno nejde vytvořit
 * (Safari nad limitem paměti pláten vrátí `null` kontext), zapíše varování
 * s označením omalovánky a vrátí uvolněné plátno bez obrysu (#211 AC3).
 */
export function drawPictureOutline(
  picture: PictureIdentity,
  image: HTMLImageElement | null,
  width: number,
  height: number,
): PictureOutline {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context === null) {
    console.warn('Omalovánky: plátno obrysu nejde vytvořit', picture.id);
    releaseCanvas(canvas);
    return { canvas, drawn: false };
  }
  if (image === null) {
    return { canvas, drawn: false };
  }
  context.drawImage(image, 0, 0, width, height);
  return { canvas, drawn: true };
}

/**
 * RGBA snímek celého plátna pro mapu oblastí; bez kontextu průhledná
 * plocha (celá plocha je pak jedna oblast).
 */
function snapshotOf(canvas: HTMLCanvasElement): OutlineImage {
  const context = canvas.getContext('2d');
  if (context === null) {
    return emptyOutlineImage(canvas.width, canvas.height);
  }
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/** Průhledná plocha bez obrysu v rozměrech vrstvy barev. */
function emptyOutlineImage(width: number, height: number): OutlineImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/**
 * Vykreslí načtený obrys omalovánky do plátna, spočítá z něj mapu oblastí
 * a plátno hned uvolní (#211 AC2): dřív zůstalo v paměti plátno každé
 * omalovánky sady (asi 53 MB při každém otevření) a Safari po několika
 * otevřeních přestal plátna vytvářet.
 */
export function preparePicture(
  picture: PictureIdentity,
  image: HTMLImageElement | null,
  width: number,
  height: number,
): PreparedPicture {
  if (isBlankPaper(picture)) {
    // Papír (#151) nemá obrys, ale je „vykreslený“: ukládá se a patří do alba.
    return { picture, image: null, outline: { drawn: true }, regions: blankPaperRegions() };
  }
  const outline = drawPictureOutline(picture, image, width, height);
  try {
    const snapshot = outline.drawn ? snapshotOf(outline.canvas) : emptyOutlineImage(width, height);
    const regions = buildRegionMap(outlineFromImage(snapshot));
    return { picture, image, outline: { drawn: outline.drawn }, regions };
  } finally {
    releaseCanvas(outline.canvas);
  }
}

/**
 * Plátno obrysu pro otevřené malování (#211 AC2): vznikne až při otevření
 * a malování ho při konci uvolní (`releaseCanvas`). Papír má průhledné
 * plátno bez obrysu.
 */
export function paintingOutline(
  prepared: PreparedPicture,
  width: number,
  height: number,
): PictureOutline {
  if (isBlankPaper(prepared.picture)) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return { canvas, drawn: true };
  }
  return drawPictureOutline(prepared.picture, prepared.image, width, height);
}
