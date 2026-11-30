import type Phaser from 'phaser';

import { FONT_FAMILY, colorNumber } from '../../../shared/logic/theme';
import type { BusScreenLayout, Point, Rect, TextArea } from '../logic/busLayout';
import type { ShownCounts } from '../logic/busSession';
import { CALLOUT_STYLE, COUNT_STYLE, changeLabel } from '../logic/theme';

/** Kdo prošel dveřmi: vystoupil („−N“), nebo nastoupil („+N“). */
export type PassengerChange = 'left' | 'boarded';

/** Jak dlouho číslo zastávky naskočí (zvětší se z malého). */
const POP_MS = 320;
/** Jak dlouho čísla zastávky a štítek s počtem blednou, když autobus odjíždí. */
const FADE_OUT_MS = 300;
/** Jak dlouho naskočí štítek s počtem lidí. */
const COUNT_POP_MS = 260;
/** Jak dlouho se starý počet ve štítku zmenší, než ho přepíše nový. */
const COUNT_SWAP_MS = 140;
/** Zhoupnutí štítku po ťuknutí: úhel ve stupních a délka jednoho kývnutí. */
const SWAY_DEGREES = 6;
const SWAY_MS = 90;

/**
 * Čísla nad autobusem (#205, #209, #210): s prvním vystupujícím naskočí nad
 * dveřmi „−N“ v teplé barvě za celou zastávku, s prvním nastupujícím
 * zelené „+N“. U smíšené zastávky stojí obě vedle sebe („−2  +3“), jinak
 * je jediné číslo na středu nad dveřmi. Čísla zůstanou vidět, dokud autobus
 * neodpoví správně, i po chybě. Když autobus zastaví, naskočí v řádku nad
 * nimi (v nízkém okně daleko vlevo) bílá bublina s tmavým počtem lidí, se
 * kterými přijel. Po správné odpovědi čísla zastávky vyblednou, počet
 * v bublině se přepíše na nový a odtud letí hvězdička, takže nový počet
 * s „−N +N“ netvoří špatný příklad (#210 AC2). Bublina není tlačítko,
 * ťuknutí ji jen jemně zhoupne. Všechno je
 * v plochách z rozložení (`layout.change`, `layout.count`), které končí nad
 * okny s cestujícími, takže nikoho z počítaných nezakryjí. Čísla naskočí ze
 * zmenšení bez překmitu, aby i s obrysem zůstala ve své ploše.
 */
export class BusCallouts {
  private readonly counts = new Map<PassengerChange, Phaser.GameObjects.Text>();
  private badge: Phaser.GameObjects.Container | null = null;
  private badgeDigits: Phaser.GameObjects.Text | null = null;
  private visible = true;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: BusScreenLayout,
  ) {}

  destroy(): void {
    this.hideCounts();
    this.hideBusCount();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const count of this.counts.values()) {
      count.setVisible(visible);
    }
    this.badge?.setVisible(visible);
  }

  /**
   * Ukáže čísla zastávky podle sezení. `mixed`: zastávka, kde lidé
   * vystupují i nastupují, takže čísla mají místo vedle sebe hned od
   * prvního. Nové číslo s `animate` naskočí, už ukázané zůstane, jak je.
   */
  showCounts(shown: ShownCounts, mixed: boolean, animate: boolean): void {
    this.showCount('left', shown.left, mixed, animate);
    this.showCount('boarded', shown.boarded, mixed, animate);
  }

  /** Správná odpověď: čísla zastávky krátce vyblednou a zmizí, bublina s počtem zůstane. */
  fadeOutStopCounts(): void {
    for (const count of this.counts.values()) {
      this.fadeOut(count);
    }
    this.counts.clear();
  }

  /** Autobus odjíždí: čísla zastávky i bublina s počtem krátce vyblednou a zmizí. */
  fadeOutCounts(): void {
    this.fadeOutStopCounts();
    if (this.badge) {
      this.fadeOut(this.badge);
    }
    this.badge = null;
    this.badgeDigits = null;
  }

  private fadeOut(target: Phaser.GameObjects.Text | Phaser.GameObjects.Container): void {
    this.scene.tweens.killTweensOf(target);
    this.scene.tweens.add({
      targets: target,
      alpha: 0,
      duration: FADE_OUT_MS,
      onComplete: () => target.destroy(),
    });
  }

  /** Čísla zastávky hned zmizí (překreslení scény). */
  hideCounts(): void {
    for (const count of this.counts.values()) {
      this.scene.tweens.killTweensOf(count);
      count.destroy();
    }
    this.counts.clear();
  }

  /**
   * Počet lidí ve štítku nad autobusem (#210). Bez štítku s `animate`
   * naskočí; už ukázaný štítek se jen přepíše (s `animate` se starý počet
   * zmenší a nový naskočí). Bez `animate` je tam hned (po otočení).
   */
  showBusCount(value: number, animate: boolean): void {
    const digits = this.badgeDigits;
    if (this.badge === null || digits === null) {
      this.badge = this.createBadge(String(value));
      if (animate) {
        this.popBadge(this.badge, 0.3);
      }
      return;
    }
    if (digits.text === String(value)) {
      return;
    }
    if (!animate) {
      digits.setText(String(value));
      return;
    }
    this.scene.tweens.killTweensOf(digits);
    this.scene.tweens.add({
      targets: digits,
      scale: 0.3,
      duration: COUNT_SWAP_MS,
      ease: 'Quad.easeIn',
      onComplete: () => {
        digits.setText(String(value));
        this.scene.tweens.add({
          targets: digits,
          scale: 1,
          duration: COUNT_POP_MS,
          ease: 'Quad.easeOut',
        });
      },
    });
  }

  hideBusCount(): void {
    if (this.badge) {
      this.scene.tweens.killTweensOf(this.badge);
      if (this.badgeDigits) {
        this.scene.tweens.killTweensOf(this.badgeDigits);
      }
      this.badge.destroy();
      this.badge = null;
      this.badgeDigits = null;
    }
  }

  /** Střed štítku s počtem lidí (odtud letí hvězdička). */
  countPoint(): Point {
    return centerOf(this.layout.count.box);
  }

  /** Bílý štítek s tmavým okrajem na celou plochu `layout.count` a tmavé číslice v něm. */
  private createBadge(label: string): Phaser.GameObjects.Container {
    const { box, fontSize } = this.layout.count;
    const at = centerOf(box);
    const border = COUNT_STYLE.borderWidth * this.layout.unitsPerCssPx;
    const radius = box.height * COUNT_STYLE.cornerShare;
    const plate = this.scene.add.graphics();
    plate.fillStyle(colorNumber(COUNT_STYLE.fill), 1);
    plate.fillRoundedRect(-box.width / 2, -box.height / 2, box.width, box.height, radius);
    plate.lineStyle(border, colorNumber(COUNT_STYLE.border), 1);
    plate.strokeRoundedRect(
      -box.width / 2 + border / 2,
      -box.height / 2 + border / 2,
      box.width - border,
      box.height - border,
      Math.max(0, radius - border / 2),
    );
    const digits = this.scene.add
      .text(0, 0, label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(fontSize)}px`,
        fontStyle: COUNT_STYLE.fontWeight,
        color: COUNT_STYLE.digit,
      })
      .setOrigin(0.5);
    this.badgeDigits = digits;
    const badge = this.scene.add
      .container(at.x, at.y, [plate, digits])
      .setSize(box.width, box.height)
      .setVisible(this.visible);
    badge.setInteractive();
    badge.on('pointerdown', () => this.sway(badge));
    return badge;
  }

  /** Ťuknutí na bublinu: jemně se zhoupne, nic jiného se nestane (není to tlačítko). */
  private sway(badge: Phaser.GameObjects.Container): void {
    if (this.scene.tweens.isTweening(badge)) {
      return;
    }
    badge.setAngle(0);
    this.scene.tweens.add({
      targets: badge,
      angle: { from: -SWAY_DEGREES, to: SWAY_DEGREES },
      duration: SWAY_MS,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => badge.setAngle(0),
    });
  }

  private popBadge(target: Phaser.GameObjects.Container, fromScale: number): void {
    target.setScale(fromScale);
    this.scene.tweens.add({
      targets: target,
      scale: 1,
      duration: COUNT_POP_MS,
      ease: 'Quad.easeOut',
    });
  }

  private showCount(
    kind: PassengerChange,
    count: number | null,
    mixed: boolean,
    animate: boolean,
  ): void {
    if (count === null || this.counts.has(kind)) {
      return;
    }
    const slots = this.layout.change;
    const box = mixed ? slots.pair[kind === 'left' ? 0 : 1] : slots.single;
    const color = kind === 'left' ? CALLOUT_STYLE.leftColor : CALLOUT_STYLE.boardedColor;
    const label = this.text(
      changeLabel(kind, count),
      color,
      { box, fontSize: slots.fontSize },
      centerOf(box),
    );
    this.counts.set(kind, label);
    if (animate) {
      this.pop(label, 0.4, POP_MS);
    }
  }

  private pop(target: Phaser.GameObjects.Text, fromScale: number, duration: number): void {
    target.setScale(fromScale);
    this.scene.tweens.add({ targets: target, scale: 1, duration, ease: 'Quad.easeOut' });
  }

  private text(label: string, color: string, area: TextArea, at: Point): Phaser.GameObjects.Text {
    const fontSize = Math.round(area.fontSize);
    return this.scene.add
      .text(at.x, at.y, label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${fontSize}px`,
        fontStyle: CALLOUT_STYLE.fontWeight,
        color,
        stroke: CALLOUT_STYLE.outline,
        strokeThickness: Math.max(2, Math.round(fontSize * CALLOUT_STYLE.outlineShare)),
      })
      .setOrigin(0.5)
      .setVisible(this.visible);
  }
}

function centerOf(box: Rect): Point {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
