import Phaser from 'phaser';

import {
  BLUE,
  FONT_FAMILY,
  PAGE_BACKGROUND,
  SUCCESS_GREEN,
  TEXT,
  WHITE,
  colorNumber,
} from '../../../shared/logic/theme';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import type { CrosswordPuzzle } from '../logic/crosswordPuzzle';
import { layoutCrosswordSettings } from '../logic/crosswordSettingsLayout';
import type { CrosswordSettingsLayout, SettingsCard } from '../logic/crosswordSettingsLayout';
import { pictureTexture } from './crosswordTextures';

/** Panel je nad vším ostatním, aby ťuknutí nepropadla do hry pod ním. */
const PANEL_DEPTH = 100;
const PANEL_FADE_MS = 150;
/** Zhoupnutí karty nebo ✓ po ťuknutí; panel se zavře až po něm. */
const BOUNCE_SCALE = 1.06;
const BOUNCE_MS = 90;
/** Prst, který ujede víc než tolik CSS px, posouvá mřížku a nic nevybere. */
const TAP_SLOP_CSS = 10;

/**
 * Karta je bílá jako obrázek tajenky. Nevybraná má šedý okraj, vybraná
 * silný modrý okraj a modrou tajenku.
 */
const CARD_STYLE = {
  unselected: { fill: WHITE, border: '#D1D1D6', text: TEXT },
  selected: { fill: WHITE, border: BLUE, text: BLUE },
} as const;

/** ✓ jako v nastavení ostatních her. */
const CONFIRM_STYLE = { fill: SUCCESS_GREEN, tick: WHITE, cornerShare: 0.25, tickShare: 0.13 };

/** Co panel potřebuje od hry. */
export interface SettingsPanelHost {
  /** Křížovky jazyka v pořadí. */
  readonly puzzles: readonly CrosswordPuzzle[];
  /** Pořadí rozdělané nebo právě luštěné křížovky (zvýrazněná karta). */
  readonly selected: () => number;
  readonly choose: (index: number) => void;
  /** ✓: zavření bez výběru. */
  readonly close: () => void;
}

/** Prst na panelu: kde začal a na které kartě (kvůli posouvání a výběru). */
interface Press {
  readonly pointerId: number;
  readonly startY: number;
  readonly startScroll: number;
  readonly card: number | null;
  moved: boolean;
}

/**
 * Nastavení Křížovky pro rodiče (#228): karty všech křížovek jazyka
 * v mřížce (obrázek tajenky, pod ním tajenka velkými písmeny), rozdělaná
 * křížovka zvýrazněná modře, a zelené ✓, které zavře bez výběru. Kdyby
 * se karty nevešly, mřížka se posouvá prstem. Rozměry jsou
 * v `crosswordSettingsLayout.ts`, co výběr udělá, řídí sezení hry.
 */
export class SettingsPanel {
  private readonly container: Phaser.GameObjects.Container;
  private layout: CrosswordSettingsLayout | null = null;
  private grid: Phaser.GameObjects.Container | null = null;
  private maskShape: Phaser.GameObjects.Graphics | null = null;
  private unitsPerCssPx = 1;
  private scroll = 0;
  private press: Press | null = null;
  /** Ťuknutí už panel zavírá (po zhoupnutí); další ťuknutí se nepočítají. */
  private closing = false;

  private readonly onPointerMove = (pointer: Phaser.Input.Pointer): void => {
    const press = this.press;
    if (press === null || pointer.id !== press.pointerId || this.layout === null) {
      return;
    }
    const shift = press.startY - pointer.worldY;
    if (Math.abs(shift) > TAP_SLOP_CSS * this.unitsPerCssPx) {
      press.moved = true;
    }
    if (press.moved && this.layout.maxScroll > 0) {
      this.scrollTo(press.startScroll + shift);
    }
  };

  private readonly onPointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (this.press?.pointerId === pointer.id) {
      this.press = null;
    }
  };

  constructor(
    private readonly scene: Phaser.Scene,
    area: GameArea,
    private readonly host: SettingsPanelHost,
  ) {
    this.container = scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp);
    this.fitTo(area);
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: PANEL_FADE_MS });
  }

  /** Po otočení nebo změně lišty se panel nakreslí podle nové plochy. */
  fitTo(area: GameArea): void {
    this.scene.tweens.killTweensOf(this.container.list);
    this.container.removeAll(true);
    this.maskShape?.destroy();
    this.maskShape = null;
    this.press = null;
    this.unitsPerCssPx = area.mode !== 'scaled' ? 1 / area.scale : 1;
    const layout = layoutCrosswordSettings(area, this.host.puzzles.length);
    this.layout = layout;
    // Neprůhledné pozadí stejné barvy jako stránka zachytí všechna ťuknutí
    // a posouvá mřížku, i když prst začne mezi kartami.
    const backdrop = this.scene.add
      .rectangle(0, 0, area.width, area.height, colorNumber(PAGE_BACKGROUND), 1)
      .setOrigin(0)
      .setInteractive();
    backdrop.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.startPress(pointer, null));
    this.container.add(backdrop);
    this.grid = this.scene.add.container(0, 0);
    for (const card of layout.cards) {
      this.grid.add(this.createCard(card, layout));
    }
    this.container.add(this.grid);
    if (layout.maxScroll > 0) {
      this.clipGrid(layout);
    }
    this.scrollTo(Math.min(this.scroll, layout.maxScroll));
    this.container.add(this.createConfirm(layout.confirm));
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp);
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.killTweensOf(this.container.list);
    this.maskShape?.destroy();
    this.container.destroy();
  }

  /** Mřížka, která se nevejde, je vidět jen ve své ploše a posouvá se. */
  private clipGrid(layout: CrosswordSettingsLayout): void {
    const { viewport } = layout;
    const shape = this.scene.make
      .graphics({}, false)
      .fillStyle(0xffffff, 1)
      .fillRect(viewport.left, viewport.top, viewport.width, viewport.height);
    this.maskShape = shape;
    this.grid?.setMask(shape.createGeometryMask());
  }

  private scrollTo(offset: number): void {
    const max = this.layout?.maxScroll ?? 0;
    this.scroll = Math.min(max, Math.max(0, offset));
    this.grid?.setY(-this.scroll);
  }

  private startPress(pointer: Phaser.Input.Pointer, card: number | null): void {
    if (this.closing) {
      return;
    }
    this.press = {
      pointerId: pointer.id,
      startY: pointer.worldY,
      startScroll: this.scroll,
      card,
      moved: false,
    };
  }

  /** Karta: obrázek tajenky, pod ním tajenka; rozdělaná křížovka modře. */
  private createCard(
    slot: SettingsCard,
    layout: CrosswordSettingsLayout,
  ): Phaser.GameObjects.Container {
    const puzzle = this.host.puzzles[slot.index];
    const selected = slot.index === this.host.selected();
    const style = selected ? CARD_STYLE.selected : CARD_STYLE.unselected;
    const { card, picture, label } = slot;
    const centerX = card.left + card.width / 2;
    const centerY = card.top + card.height / 2;
    const look = layout.cardLook;
    const border = selected ? look.selectedBorderWidth : look.borderWidth;
    const inset = border / 2;
    const background = this.scene.add
      .graphics()
      .fillStyle(colorNumber(style.fill), 1)
      .fillRoundedRect(
        -card.width / 2,
        -card.height / 2,
        card.width,
        card.height,
        look.cornerRadius,
      )
      .lineStyle(border, colorNumber(style.border), 1)
      .strokeRoundedRect(
        -card.width / 2 + inset,
        -card.height / 2 + inset,
        card.width - border,
        card.height - border,
        look.cornerRadius - inset,
      );
    const parts: Phaser.GameObjects.GameObject[] = [background];
    if (puzzle !== undefined) {
      const image = this.scene.add
        .image(
          picture.left + picture.width / 2 - centerX,
          picture.top + picture.height / 2 - centerY,
          pictureTexture(puzzle.secretPicture),
        )
        .setDisplaySize(picture.width, picture.height);
      const word = this.scene.add
        .text(label.x - centerX, label.y - centerY, puzzle.secret.join(''), {
          fontFamily: FONT_FAMILY,
          fontSize: `${Math.round(label.fontSize)}px`,
          fontStyle: 'bold',
          color: style.text,
        })
        .setOrigin(0.5);
      parts.push(image, word);
    }
    const button = this.scene.add
      .container(centerX, centerY, parts)
      .setSize(card.width, card.height)
      .setInteractive();
    button.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.startPress(pointer, slot.index);
    });
    button.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const press = this.press;
      const tapped =
        press !== null &&
        press.pointerId === pointer.id &&
        press.card === slot.index &&
        !press.moved &&
        this.insideViewport(pointer);
      if (tapped) {
        this.bounceThen(button, () => this.host.choose(slot.index));
      }
    });
    return button;
  }

  /** Ťuknutí na kartu schovanou mimo posouvanou plochu se nepočítá. */
  private insideViewport(pointer: Phaser.Input.Pointer): boolean {
    const viewport = this.layout?.viewport;
    return (
      viewport !== undefined &&
      pointer.worldY >= viewport.top &&
      pointer.worldY <= viewport.top + viewport.height
    );
  }

  private createConfirm(slot: CrosswordSettingsLayout['confirm']): Phaser.GameObjects.Container {
    const { size } = slot;
    const half = size / 2;
    const background = this.scene.add
      .graphics()
      .fillStyle(colorNumber(CONFIRM_STYLE.fill), 1)
      .fillRoundedRect(-half, -half, size, size, size * CONFIRM_STYLE.cornerShare);
    const tick = this.scene.add
      .graphics()
      .lineStyle(size * CONFIRM_STYLE.tickShare, colorNumber(CONFIRM_STYLE.tick), 1)
      .beginPath()
      .moveTo(-size * 0.27, 0)
      .lineTo(-size * 0.07, size * 0.2)
      .lineTo(size * 0.28, -size * 0.18)
      .strokePath();
    const button = this.scene.add
      .container(slot.x, slot.y, [background, tick])
      .setSize(size, size)
      .setInteractive();
    button.on('pointerdown', () => this.bounceThen(button, () => this.host.close()));
    return button;
  }

  /** Krátké zhoupnutí, pak `then` (jen jednou za panel). */
  private bounceThen(target: Phaser.GameObjects.Container, then: () => void): void {
    if (this.closing) {
      return;
    }
    this.closing = true;
    this.press = null;
    this.scene.tweens.add({
      targets: target,
      scale: { from: 1, to: BOUNCE_SCALE },
      duration: BOUNCE_MS,
      yoyo: true,
      onComplete: then,
    });
  }
}
