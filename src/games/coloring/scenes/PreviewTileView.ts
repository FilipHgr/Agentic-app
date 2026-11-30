/**
 * Dlaždice náhledu omalovánky na výběru (#124): bílá se zaoblením a jemným
 * stínem jako dlaždice v menu, obrázek přes celou dlaždici a zaoblené rohy
 * ho ořežou. Náhled se nejdřív ukáže jen s obrysem a barvy dítěte se
 * dokreslí, až je omalovánka připravená (AC7). Co je v pixelech náhledu,
 * řeší `logic/picturePreview.ts`; tady se jen kreslí.
 *
 * Od #129 je stejná dlaždice i velký obrázek z alba: umí se zvětšit
 * z místa náhledu, zmenšit zpátky a zmenšit a zmizet po smazání.
 *
 * Od #140 umí zamčená omalovánka ztlumení bílým závojem a zámek uprostřed
 * (`setLocked`): zámek se umí zhoupnout a otevřít.
 *
 * Od #141 umí kopie náhledu odletět do knihy (`flyInto`), když se
 * rozmalovaný obrázek přesune do alba.
 */

import Phaser from 'phaser';

import { CANVAS_PIXELS_PER_CSS_PX } from '../../../shared/logic/canvasResolution';
import { FONT_FAMILY } from '../../../shared/logic/theme';
import type { LayoutRect } from '../logic/coloringLayout';
import { previewCellHex } from '../logic/picturePreview';
import type { PicturePreview, PreviewCell } from '../logic/picturePreview';
import {
  ALBUM_PAGE_STYLE,
  BOOK_FLIGHT_STYLE,
  PAPER_MARK_STYLE,
  PICKER_TILE_STYLE,
  PICTURE_LOCK_STYLE,
  rgbOf,
} from '../logic/theme';
import { LOCK_ICON_FILE, UNLOCKED_ICON_FILE } from '../logic/toolIcons';
import { releaseCanvas } from './canvasMemory';
import { addCanvasTexture, removeCanvasTexture } from './canvasTextures';
import { iconFileTexture } from './toolIconTextures';

/** Zámek bez načteného SVG: systémové emoji (symbol, ne text jazyka). */
const LOCK_SYMBOL = '🔒';
const UNLOCKED_SYMBOL = '🔓';

/** Značka prázdného papíru na výběru (#151): tužka bez emoji podoby (symbol, ne text jazyka). */
const PAPER_MARK_SYMBOL = '✎';

/** Závoj a zámek zamčené omalovánky (#140). */
interface LockLayer {
  readonly container: Phaser.GameObjects.Container;
  readonly icon: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
  /** Zámek se otevírá: co se zavolá, až zmizí (i když se otevírání přeruší). */
  readonly onOpened?: () => void;
}

/** Kde a jak velká je dlaždice: obdélník a zaoblení v herních jednotkách, CSS px na jednotku. */
export interface PreviewTilePlace {
  readonly rect: LayoutRect;
  readonly cornerRadius: number;
  readonly cssScale: number;
}

/** Zpomalení na konci pohybu. */
function easeOut(value: number): number {
  return 1 - (1 - value) * (1 - value);
}

function between(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/** Díl úseku animace od `start` do `end` v čase `time` (0 až 1). */
function shareOf(time: number, start: number, end: number): number {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

/** Barva pixelu náhledu jako RGB; barvy se převádějí jen jednou. */
const rgbByHex = new Map<string, readonly [number, number, number]>();

function rgbOfCell(cell: PreviewCell): readonly [number, number, number] {
  const hex = previewCellHex(cell);
  let rgb = rgbByHex.get(hex);
  if (rgb === undefined) {
    rgb = rgbOf(hex);
    rgbByHex.set(hex, rgb);
  }
  return rgb;
}

/** Cesta obdélníku se zaoblenými rohy (bez `roundRect`, který starší Safari nemá). */
function roundedRectPath(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(r, 0);
  context.arcTo(width, 0, width, height, r);
  context.arcTo(width, height, 0, height, r);
  context.arcTo(0, height, 0, 0, r);
  context.arcTo(0, 0, width, 0, r);
  context.closePath();
}

/** Šedá tužka ✎ uprostřed dlaždice prázdného papíru (#151). */
function drawPaperMark(context: CanvasRenderingContext2D, width: number, height: number): void {
  const size = Math.round(Math.min(width, height) * PAPER_MARK_STYLE.sizeShare);
  context.fillStyle = PAPER_MARK_STYLE.color;
  context.font = `${size}px ${FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(PAPER_MARK_SYMBOL, width / 2, height / 2);
}

/** Plátno s barvami náhledu (pozadí, obrys a barvy dítěte bez míchání). */
function colorsCanvasOf(preview: PicturePreview, pictureId: string): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = preview.width;
  canvas.height = preview.height;
  const context = canvas.getContext('2d');
  if (context === null) {
    console.warn('Omalovánky: plátno barev náhledu nejde vytvořit', pictureId);
    releaseCanvas(canvas);
    return null;
  }
  const pixels = context.createImageData(preview.width, preview.height);
  const data = pixels.data;
  for (let y = 0; y < preview.height; y += 1) {
    for (let x = 0; x < preview.width; x += 1) {
      const [red, green, blue] = rgbOfCell(preview.cellAt(x, y));
      const offset = (y * preview.width + x) * 4;
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = blue;
      data[offset + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

export class PreviewTileView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly shadow: Phaser.GameObjects.Graphics;
  private image: Phaser.GameObjects.Image | null = null;
  private textureKey: string | null = null;
  private place: PreviewTilePlace | null = null;
  /** Číslo další textury, aby nová textura nikdy nepřepsala tu, která je vidět. */
  private textureCount = 0;
  /** Závoj a zámek zamčené omalovánky; `null` u odemčené (#140). */
  private lock: LockLayer | null = null;
  /** Rozběhnutý odlet do knihy (#141); zastaví se se zrušením dlaždice. */
  private flight: Phaser.Tweens.Tween | null = null;
  /** Zmáčknutí nebo návrat po dotyku prstu (#150). */
  private pressTween: Phaser.Tweens.Tween | null = null;
  /** Dlaždice se zrušila: zmáčknutí už nic nedělá. */
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly name: string,
  ) {
    this.shadow = scene.add.graphics();
    this.container = scene.add.container(0, 0, [this.shadow]);
  }

  /** Velikost obrázku náhledu v pixelech plátna. */
  pixelSize(): { readonly width: number; readonly height: number } | null {
    if (this.place === null) {
      return null;
    }
    const { rect, cssScale } = this.place;
    return {
      width: Math.max(1, Math.round(rect.width * cssScale * CANVAS_PIXELS_PER_CSS_PX)),
      height: Math.max(1, Math.round(rect.height * cssScale * CANVAS_PIXELS_PER_CSS_PX)),
    };
  }

  /** Postaví dlaždici na místo a nakreslí stín. Obrázek je potřeba nakreslit znovu (`show`). */
  setPlace(place: PreviewTilePlace): void {
    this.place = place;
    const { rect, cornerRadius, cssScale } = place;
    const unitsPerCss = 1 / cssScale;
    this.scene.tweens.killTweensOf(this.container);
    this.container
      .setPosition(rect.left + rect.width / 2, rect.top + rect.height / 2)
      .setAngle(0)
      .setScale(1)
      .setAlpha(1);
    this.shadow.clear();
    for (const spreadCss of PICKER_TILE_STYLE.shadowSpreadsCss) {
      const spread = spreadCss * unitsPerCss;
      this.shadow
        .fillStyle(0x000000, PICKER_TILE_STYLE.shadowAlpha)
        .fillRoundedRect(
          -rect.width / 2 - spread,
          -rect.height / 2 - spread + PICKER_TILE_STYLE.shadowOffsetCss * unitsPerCss,
          rect.width + 2 * spread,
          rect.height + 2 * spread,
          cornerRadius + spread,
        );
    }
    // Bílá plocha hned, aby dlaždice byla vidět ještě před načtením obrysu (#124 AC7).
    this.shadow
      .fillStyle(Phaser.Display.Color.HexStringToColor(PICKER_TILE_STYLE.background).color, 1)
      .fillRoundedRect(-rect.width / 2, -rect.height / 2, rect.width, rect.height, cornerRadius);
    // Zámek podle nového místa; otevírání zámku se dokončí hned.
    const wasLocked = this.lock !== null && this.lock.onOpened === undefined;
    this.removeLock();
    if (wasLocked) {
      this.setLocked(true);
    }
  }

  /**
   * Postaví na místo prázdné okénko alba (#158 AC2): jen světlý okraj se
   * zaoblením náhledu, bez stínu a bez obrázku. Zhoupne se a při listování
   * odjede stejně jako náhled.
   */
  setEmptyPlace(place: PreviewTilePlace): void {
    this.place = place;
    const { rect, cornerRadius, cssScale } = place;
    const borderWidth = ALBUM_PAGE_STYLE.emptyBorderWidthCss / cssScale;
    const inset = borderWidth / 2;
    this.scene.tweens.killTweensOf(this.container);
    this.container
      .setPosition(rect.left + rect.width / 2, rect.top + rect.height / 2)
      .setAngle(0)
      .setScale(1)
      .setAlpha(1);
    this.shadow
      .clear()
      .lineStyle(
        borderWidth,
        Phaser.Display.Color.HexStringToColor(ALBUM_PAGE_STYLE.emptyBorderColor).color,
        1,
      )
      .strokeRoundedRect(
        -rect.width / 2 + inset,
        -rect.height / 2 + inset,
        rect.width - borderWidth,
        rect.height - borderWidth,
        Math.max(0, cornerRadius - inset),
      );
  }

  /** Ztlumí náhled a ukáže zámek (`true`), nebo zámek schová (#140). */
  setLocked(locked: boolean): void {
    if (!locked) {
      this.removeLock();
      return;
    }
    if (this.lock !== null || this.place === null) {
      return;
    }
    const { rect, cornerRadius, cssScale } = this.place;
    const style = PICTURE_LOCK_STYLE;
    const veil = this.scene.add.graphics();
    veil
      .fillStyle(Phaser.Display.Color.HexStringToColor(style.veil).color, style.veilAlpha)
      .fillRoundedRect(-rect.width / 2, -rect.height / 2, rect.width, rect.height, cornerRadius);
    const side = Math.min(rect.width, rect.height) * style.lockShare;
    const icon = this.lockIcon(LOCK_ICON_FILE, LOCK_SYMBOL, side, cssScale);
    const container = this.scene.add.container(0, 0, [veil, icon]);
    this.container.add(container);
    this.lock = { container, icon };
  }

  /** Zámek se zhoupne (zamčená omalovánka bez klíče, #140 AC4). */
  wobbleLock(): void {
    const icon = this.lock?.icon;
    if (icon === undefined) {
      return;
    }
    const { wobbleAngle: angle, wobbleMs: ms } = PICTURE_LOCK_STYLE;
    this.scene.tweens.killTweensOf(icon);
    icon.setAngle(0).setScale(icon.getData('scale') as number);
    this.scene.tweens.chain({
      targets: icon,
      tweens: [
        { angle, duration: ms, ease: 'Sine.easeOut' },
        { angle: -angle, duration: 2 * ms, ease: 'Sine.easeInOut' },
        { angle: 0, duration: ms, ease: 'Sine.easeIn' },
      ],
    });
  }

  /**
   * Zámek se otevře (#140 AC5): vymění se za otevřený, poskočí a se
   * závojem zmizí; `onDone` se zavolá na konci (i bez zámku hned).
   */
  openLock(onDone: () => void): void {
    const lock = this.lock;
    if (lock === null || this.place === null) {
      onDone();
      return;
    }
    const style = PICTURE_LOCK_STYLE;
    const side = Math.min(this.place.rect.width, this.place.rect.height) * style.lockShare;
    lock.icon.destroy();
    const icon = this.lockIcon(UNLOCKED_ICON_FILE, UNLOCKED_SYMBOL, side, this.place.cssScale);
    lock.container.add(icon);
    const baseScale = icon.getData('scale') as number;
    this.scene.tweens.chain({
      targets: icon,
      tweens: [
        {
          scale: baseScale * style.openPopScale,
          duration: style.openPopMs,
          ease: 'Sine.easeOut',
          yoyo: true,
        },
      ],
    });
    this.scene.tweens.add({
      targets: lock.container,
      alpha: 0,
      delay: 2 * style.openPopMs,
      duration: style.openFadeMs,
      ease: 'Sine.easeIn',
      onComplete: () => this.removeLock(),
    });
    this.lock = { container: lock.container, icon, onOpened: onDone };
  }

  /** Ikona zámku ze SVG, bez něj emoji, se stranou `side` a středem v počátku. */
  private lockIcon(
    file: string,
    symbol: string,
    side: number,
    cssScale: number,
  ): Phaser.GameObjects.Image | Phaser.GameObjects.Text {
    const key = iconFileTexture(this.scene, file, side * cssScale);
    const icon =
      key === null
        ? this.scene.add.text(0, 0, symbol, { fontSize: `${Math.round(side)}px` }).setOrigin(0.5)
        : this.scene.add.image(0, 0, key).setDisplaySize(side, side);
    // Velikost v klidu, aby zhoupnutí a poskočení vracely ikonu do ní.
    icon.setData('scale', icon.scale);
    return icon;
  }

  private removeLock(): void {
    const lock = this.lock;
    if (lock === null) {
      return;
    }
    this.scene.tweens.killTweensOf(lock.container);
    this.scene.tweens.killTweensOf(lock.icon);
    lock.container.destroy();
    this.lock = null;
    lock.onOpened?.();
  }

  /**
   * Nakreslí obrázek dlaždice: bílá plocha, barvy náhledu (když jsou)
   * a nad nimi ostře zmenšený obrys. Bez obrysu zůstane bílá dlaždice.
   * S `paperMark` je navrch šedá tužka prázdného papíru (#151).
   * `pictureId` je označení omalovánky do varování (#211 AC3).
   */
  show(
    pictureId: string,
    outline: HTMLImageElement | null,
    colors: PicturePreview | null,
    paperMark: boolean = false,
  ): void {
    const size = this.pixelSize();
    if (this.place === null || size === null) {
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (context === null) {
      // Safari nad limitem paměti pláten (#211): dlaždice zůstane, jak byla.
      console.warn('Omalovánky: plátno náhledu nejde vytvořit', pictureId);
      releaseCanvas(canvas);
      return;
    }
    const radiusPx = this.place.cornerRadius * this.place.cssScale * CANVAS_PIXELS_PER_CSS_PX;
    roundedRectPath(context, size.width, size.height, radiusPx);
    context.clip();
    context.fillStyle = PICKER_TILE_STYLE.background;
    context.fillRect(0, 0, size.width, size.height);
    const colorsCanvas = colors === null ? null : colorsCanvasOf(colors, pictureId);
    if (colorsCanvas !== null) {
      // Barvy dítěte bez míchání: každý pixel náhledu má barvu pixelu obrázku (AC3).
      context.imageSmoothingEnabled = false;
      context.drawImage(colorsCanvas, 0, 0, size.width, size.height);
      releaseCanvas(colorsCanvas);
    }
    if (outline !== null) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(outline, 0, 0, size.width, size.height);
    }
    if (paperMark) {
      drawPaperMark(context, size.width, size.height);
    }
    this.setCanvas(canvas);
  }

  /** Hloubka dlaždice ve scéně (velký obrázek je nad náhledy alba). */
  setDepth(depth: number): void {
    this.container.setDepth(depth);
  }

  /**
   * Dlaždice se zvětší z místa `from` (herní jednotky) na své místo za
   * `ms`; `onDone` se zavolá na konci (#129, otevření velkého obrázku).
   */
  growFrom(from: LayoutRect, ms: number, onDone: () => void): void {
    const place = this.place;
    if (place === null) {
      onDone();
      return;
    }
    const { rect } = place;
    this.scene.tweens.killTweensOf(this.container);
    this.container
      .setPosition(from.left + from.width / 2, from.top + from.height / 2)
      .setScale(from.width / rect.width)
      .setAngle(0)
      .setAlpha(1);
    this.scene.tweens.add({
      targets: this.container,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      scale: 1,
      duration: ms,
      ease: 'Sine.easeOut',
      onComplete: onDone,
    });
  }

  /**
   * Dlaždice se za `ms` zmenší na místo `to` (návrat do alba), nebo bez
   * místa uprostřed do ztracena (smazaný obrázek, #129); `onDone` na konci.
   */
  shrinkTo(to: LayoutRect | null, ms: number, onDone: () => void): void {
    const place = this.place;
    if (place === null) {
      onDone();
      return;
    }
    const { rect } = place;
    const target = to ?? {
      left: rect.left + rect.width / 2,
      top: rect.top + rect.height / 2,
      width: 0,
      height: 0,
    };
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      x: target.left + target.width / 2,
      y: target.top + target.height / 2,
      scale: target.width / rect.width,
      alpha: to === null ? 0 : 1,
      angle: 0,
      duration: ms,
      ease: 'Sine.easeIn',
      onComplete: onDone,
    });
  }

  /**
   * Odlet do knihy (#141 AC7): dlaždice se zmenší a natočí, po oblouku
   * doletí do středu `target` velká jako `targetSide` (herní jednotky)
   * a zmizí. `onDone` se zavolá po doletu.
   */
  flyInto(
    target: { readonly x: number; readonly y: number },
    targetSide: number,
    onDone: () => void,
  ): void {
    const place = this.place;
    if (place === null) {
      onDone();
      return;
    }
    const style = BOOK_FLIGHT_STYLE;
    const { rect } = place;
    const startX = rect.left + rect.width / 2;
    const startY = rect.top + rect.height / 2;
    const landedScale = targetSide / Math.max(rect.width, rect.height);
    const pose = (time: number): void => {
      if (time < style.flyStart) {
        const shrink = easeOut(shareOf(time, 0, style.flyStart));
        this.container
          .setPosition(startX, startY)
          .setScale(between(1, style.shrunkScale, shrink))
          .setAngle(between(0, style.shrunkAngle, shrink))
          .setAlpha(1);
        return;
      }
      const fly = easeOut(shareOf(time, style.flyStart, 1));
      // Odlet po mírném oblouku nahoru.
      const arc = -Math.sin(fly * Math.PI) * rect.height * style.arcShare;
      this.container
        .setPosition(between(startX, target.x, fly), between(startY, target.y, fly) + arc)
        .setScale(between(style.shrunkScale, landedScale, fly))
        .setAngle(between(style.shrunkAngle, style.landedAngle, fly))
        .setAlpha(fly > 1 - style.fadeShare ? (1 - fly) / style.fadeShare : 1);
    };
    this.scene.tweens.killTweensOf(this.container);
    this.flight?.remove();
    pose(0);
    this.flight = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: style.durationMs,
      onUpdate: (tween) => pose(tween.getValue() ?? 0),
      onComplete: () => {
        this.flight = null;
        onDone();
      },
    });
  }

  /**
   * Listování alba (#149): dlaždice přijede za `ms` z místa posunutého
   * o `shiftX` (herní jednotky) a objeví se; `onDone` na konci.
   */
  slideIn(shiftX: number, ms: number, onDone: () => void): void {
    const place = this.place;
    if (place === null) {
      onDone();
      return;
    }
    const { rect } = place;
    const x = rect.left + rect.width / 2;
    this.scene.tweens.killTweensOf(this.container);
    this.container.setPosition(x + shiftX, rect.top + rect.height / 2).setAlpha(0);
    this.scene.tweens.add({
      targets: this.container,
      x,
      alpha: 1,
      duration: ms,
      ease: 'Sine.easeOut',
      onComplete: onDone,
    });
  }

  /**
   * Listování alba (#149): dlaždice za `ms` odjede o `shiftX` a zmizí
   * (zmáčknutá se přitom vrátí do své velikosti); `onDone` na konci.
   */
  slideOut(shiftX: number, ms: number, onDone: () => void): void {
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({
      targets: this.container,
      x: this.container.x + shiftX,
      scale: 1,
      alpha: 0,
      duration: ms,
      ease: 'Sine.easeIn',
      onComplete: onDone,
    });
  }

  /**
   * Dotyk prstu na náhledu (#150): dlaždice se hned trochu zmáčkne, bez
   * tónu. Ťuknutí nebo tah pozná výběr až po zvednutí prstu.
   */
  press(): void {
    this.scaleTo(PICKER_TILE_STYLE.pressScale);
  }

  /** Prst se zvedl, táhl nebo se dotyk zrušil: zmáčknutá dlaždice se vrátí do své velikosti. */
  release(): void {
    this.scaleTo(1);
  }

  private scaleTo(scale: number): void {
    if (this.destroyed) {
      return;
    }
    this.pressTween?.remove();
    this.pressTween = this.scene.tweens.add({
      targets: this.container,
      scale,
      duration: PICKER_TILE_STYLE.pressMs,
      ease: 'Sine.easeOut',
    });
  }

  /**
   * Zhoupnutí po ťuknutí (zmáčknutá dlaždice se přitom vrátí do své
   * velikosti); `onDone` se zavolá, až dlaždice dojde zpátky.
   */
  wobble(onDone: () => void): void {
    const { wobbleAngle: angle, wobbleMs: ms } = PICKER_TILE_STYLE;
    this.scene.tweens.killTweensOf(this.container);
    this.container.setAngle(0);
    this.scene.tweens.chain({
      targets: this.container,
      tweens: [
        { angle, scale: 1, duration: ms, ease: 'Sine.easeOut' },
        { angle: -angle, duration: 2 * ms, ease: 'Sine.easeInOut' },
        { angle: 0, duration: ms, ease: 'Sine.easeIn' },
      ],
      onComplete: onDone,
    });
  }

  destroy(): void {
    this.destroyed = true;
    this.pressTween = null;
    this.flight?.remove();
    this.flight = null;
    this.scene.tweens.killTweensOf(this.container);
    this.removeLock();
    this.container.destroy();
    this.removeTexture();
  }

  /** Vymění obrázek dlaždice za nové plátno. */
  private setCanvas(canvas: HTMLCanvasElement): void {
    if (this.place === null) {
      releaseCanvas(canvas);
      return;
    }
    this.textureCount += 1;
    const key = `${this.name}:${this.textureCount}`;
    if (!addCanvasTexture(this.scene, key, canvas)) {
      return;
    }
    const { rect } = this.place;
    if (this.image === null) {
      this.image = this.scene.add.image(0, 0, key);
      this.container.add(this.image);
      if (this.lock !== null) {
        // Závoj a zámek zůstanou nad obrázkem.
        this.container.bringToTop(this.lock.container);
      }
    } else {
      this.image.setTexture(key);
    }
    this.image.setDisplaySize(rect.width, rect.height);
    this.removeTexture();
    this.textureKey = key;
  }

  private removeTexture(): void {
    if (this.textureKey !== null) {
      // Plátno náhledu se uvolní hned, Safari má na plátna limit paměti (#211).
      removeCanvasTexture(this.scene, this.textureKey);
    }
    this.textureKey = null;
  }
}
