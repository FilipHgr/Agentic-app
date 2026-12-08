import Phaser from 'phaser';

import { FONT_FAMILY, SUCCESS_GREEN, WHITE, colorNumber } from '../../../shared/logic/theme';
import type { Rect } from '../logic/lettersLayout';
import type { ChoiceState } from '../logic/lettersSession';

/** Bílá karta s jemným okrajem a stínem (Apple styl jako ostatní hry). */
const CARD_FILL = colorNumber(WHITE);
const CARD_BORDER = colorNumber('#E5E5EA');
const SHADOW = 0x000000;
const SHADOW_ALPHA = 0.08;
/** Zešedlá karta po chybě. */
const DIMMED_FILL = colorNumber('#EFEFF4');
const DIMMED_LETTER = '#C7C7CC';
const DIMMED_ALPHA = 0.7;
/** Nalezené písmeno: zelený okraj a zlatá záře kolem karty. */
const FOUND_BORDER = colorNumber(SUCCESS_GREEN);
const GLOW_COLOR = colorNumber('#FFD60A');

const CORNER_SHARE = 0.18;
const LETTER_SIZE_SHARE = 0.66;
/** Okraj a stín v CSS px (na herní jednotky je přepočítá `unit`). */
const BORDER_CSS = 2;
const FOUND_BORDER_CSS = 5;
const SHADOW_OFFSET_CSS = 4;
const GLOW_SPREAD_CSS = 10;
const SHAKE_CSS = 9;
const WOBBLE_DEGREES = 4;
/** Ostatní karty při oslavě. */
const FADED_ALPHA = 0.35;

/**
 * Jedna karta s velkým barevným písmenem (#214). Karta je kontejner se
 * středem uprostřed karty, aby šla zvětšit a zatřást kolem středu.
 * Co karta ukazuje, řídí sezení; karta jen kreslí a animuje.
 */
export class LetterCard {
  private readonly container: Phaser.GameObjects.Container;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rect: Rect,
    letter: string,
    private readonly color: string,
    private readonly unit: number,
    state: ChoiceState,
  ) {
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    this.glow = scene.add.graphics().setAlpha(0);
    this.face = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, letter, {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(rect.height * LETTER_SIZE_SHARE)}px`,
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5, 0.5);
    this.container = scene.add
      .container(centerX, centerY, [this.glow, this.face, this.label])
      .setDepth(1);
    this.drawGlow();
    this.show(state);
  }

  /** Střed karty v herních jednotkách (odtud letí hvězdička). */
  get center(): { x: number; y: number } {
    return { x: this.rect.left + this.rect.width / 2, y: this.rect.top + this.rect.height / 2 };
  }

  /** Karta se objeví s malým poskočením. */
  popIn(delayMs: number): void {
    this.container.setScale(0);
    this.scene.tweens.add({
      targets: this.container,
      scale: 1,
      duration: 300,
      delay: delayMs,
      ease: 'Back.easeOut',
    });
  }

  /** Správné písmeno poskočí, zazáří a dostane zelený okraj. */
  celebrate(): void {
    this.show('found');
    this.container.setDepth(2);
    this.scene.tweens.killTweensOf(this.container);
    this.container.setScale(1);
    // Malý skok a zvětšení, aby karta nesahala na reproduktor ani na sousední karty.
    const jump = this.rect.height * 0.04;
    const restY = this.rect.top + this.rect.height / 2;
    this.scene.tweens.add({
      targets: this.container,
      y: restY - jump,
      scale: 1.06,
      duration: 220,
      ease: 'Quad.easeOut',
      yoyo: true,
      hold: 120,
      onComplete: () => this.container.setPosition(this.container.x, restY),
    });
    this.scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0, to: 1 },
      duration: 260,
      yoyo: true,
      hold: 500,
      repeat: 0,
    });
  }

  /** Špatné písmeno se jemně zatřese a zešedne. */
  shakeAndDim(): void {
    this.scene.tweens.killTweensOf(this.container);
    const restX = this.rect.left + this.rect.width / 2;
    this.container.setPosition(restX, this.rect.top + this.rect.height / 2).setScale(1);
    this.scene.tweens.add({
      targets: this.container,
      x: { from: restX - SHAKE_CSS * this.unit, to: restX + SHAKE_CSS * this.unit },
      duration: 70,
      yoyo: true,
      repeat: 2,
      ease: 'Sine.easeInOut',
      onComplete: () => this.container.setX(restX),
    });
    this.scene.tweens.add({
      targets: this.label,
      alpha: 0.6,
      duration: 380,
      onComplete: () => this.show('dimmed'),
    });
  }

  /**
   * Ťuknutí na zešedlé písmeno: karta se krátce zhoupne (bez zvuku), aby
   * dítě vidělo, že ťuknutí hra zaznamenala; nepočítá se jako chyba.
   */
  wobble(): void {
    if (this.scene.tweens.isTweening(this.container)) {
      return;
    }
    this.scene.tweens.add({
      targets: this.container,
      angle: { from: -WOBBLE_DEGREES, to: WOBBLE_DEGREES },
      duration: 90,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
      onComplete: () => this.container.setAngle(0),
    });
  }

  /** Ostatní karty při oslavě ustoupí do pozadí (`animate: false` hned, po otočení zařízení). */
  fadeBack(animate = true): void {
    if (!animate) {
      this.container.setAlpha(FADED_ALPHA);
      return;
    }
    this.scene.tweens.add({ targets: this.container, alpha: FADED_ALPHA, duration: 250 });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.container, this.glow, this.label]);
    this.container.destroy();
  }

  /** Nakreslí kartu podle stavu písmene. */
  private show(state: ChoiceState): void {
    const { width, height } = this.rect;
    const radius = CORNER_SHARE * Math.min(width, height);
    const left = -width / 2;
    const top = -height / 2;
    const dimmed = state === 'dimmed';
    const borderWidth = (state === 'found' ? FOUND_BORDER_CSS : BORDER_CSS) * this.unit;
    this.face.clear();
    if (!dimmed) {
      this.face
        .fillStyle(SHADOW, SHADOW_ALPHA)
        .fillRoundedRect(left, top + SHADOW_OFFSET_CSS * this.unit, width, height, radius);
    }
    this.face
      .fillStyle(dimmed ? DIMMED_FILL : CARD_FILL, 1)
      .fillRoundedRect(left, top, width, height, radius)
      .lineStyle(borderWidth, state === 'found' ? FOUND_BORDER : CARD_BORDER, 1)
      .strokeRoundedRect(
        left + borderWidth / 2,
        top + borderWidth / 2,
        width - borderWidth,
        height - borderWidth,
        radius,
      );
    this.label.setColor(dimmed ? DIMMED_LETTER : this.color).setAlpha(1);
    this.container.setAlpha(dimmed ? DIMMED_ALPHA : 1);
  }

  /** Zlatá záře kolem karty ve dvou vrstvách (vnější slabší). */
  private drawGlow(): void {
    const { width, height } = this.rect;
    const radius = CORNER_SHARE * Math.min(width, height);
    for (const [spread, alpha] of [
      [GLOW_SPREAD_CSS, 0.35],
      [GLOW_SPREAD_CSS / 2, 0.55],
    ] as const) {
      const grow = spread * this.unit;
      this.glow
        .fillStyle(GLOW_COLOR, alpha)
        .fillRoundedRect(
          -width / 2 - grow,
          -height / 2 - grow,
          width + 2 * grow,
          height + 2 * grow,
          radius + grow,
        );
    }
  }
}
