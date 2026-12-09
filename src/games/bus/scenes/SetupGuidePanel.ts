import Phaser from 'phaser';

import { createRudyVoicePlayer } from '../../../shared/audio/rudyVoicePlayer';
import { isSharedAudioUnlocked, sharedAudioContext } from '../../../shared/audio/sharedAudio';
import type { RudyVoicePlayer } from '../../../shared/logic/rudyVoice';
import { FONT_FAMILY, colorNumber } from '../../../shared/logic/theme';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import {
  chooseGuideOption,
  finishBusGuide,
  guideRowStyle,
  guideVoiceUrl,
  hasBackButton,
  nextStep,
  previousStep,
  rightButton,
  startBusGuide,
  stepIndicatorText,
} from '../logic/busGuide';
import type { BusGuideLineId, BusGuideState } from '../logic/busGuide';
import { layoutBusGuideStep } from '../logic/busGuideLayout';
import type { BusGuideLayout, GuideMessage, GuideSlot } from '../logic/busGuideLayout';
import { createGuideVoice, handleGuideVoice, speakerPulses } from '../logic/busGuideVoice';
import type { GuideVoiceEvent, GuideVoiceState, GuideVoiceTapTarget } from '../logic/busGuideVoice';
import type { BusSettings } from '../logic/busSettings';
import { BUS_SETTINGS_ROWS } from '../logic/busSettings';
import { busTexts } from '../texts/busTexts';
import { GUIDE_STYLE, SETTINGS_PANEL_BACKGROUND } from '../logic/theme';
import { PANEL_DEPTH, PANEL_FADE_MS } from './SettingsPanel';
import { SettingsRowsView } from './SettingsRowsView';

/** Jemné pulzování reproduktoru, dokud rodič poprvé neťukne (jako v Počítání). */
const SPEAKER_PULSE = { scale: 1.08, durationMs: 600 } as const;
const BUTTON_BOUNCE = { scale: 1.06, durationMs: 90 } as const;
/** Zaoblení tlačítek jako díl výšky. */
const BUTTON_CORNER_SHARE = 0.18;

/** Vzhled tlačítka průvodce: jako číselník, nebo zelené „Začít hrát“. */
interface ButtonLook {
  readonly background: string;
  readonly border: string;
  readonly text: string;
}

const PLAIN_BUTTON: ButtonLook = {
  background: GUIDE_STYLE.buttonBackground,
  border: GUIDE_STYLE.buttonBorderColor,
  text: GUIDE_STYLE.buttonTextColor,
};

const START_PLAYING_BUTTON: ButtonLook = {
  background: GUIDE_STYLE.startPlayingBackground,
  border: GUIDE_STYLE.startPlayingBackground,
  text: GUIDE_STYLE.startPlayingTextColor,
};

interface GuideButton {
  readonly container: Phaser.GameObjects.Container;
  readonly background: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly slot: GuideSlot;
}

/** Co se po otočení zařízení nakreslí znovu podle nového rozložení. */
interface GuideView {
  readonly rows: SettingsRowsView;
  readonly frame: Phaser.GameObjects.Graphics;
  readonly message: Phaser.GameObjects.Text;
  readonly indicator: Phaser.GameObjects.Text;
  readonly back: GuideButton;
  readonly right: GuideButton;
  readonly speaker: Phaser.GameObjects.Container;
}

/**
 * Průvodce nastavením Autobusu při prvním spuštění (#207), jako průvodce
 * Počítání: krok na každou řadu s radou, shrnutí se „Začít hrát“
 * a dospělý hlas průvodce. O krocích rozhoduje `busGuide.ts`, o hlasu
 * `busGuideVoice.ts` a o rozložení `busGuideLayout.ts`; panel je jen
 * kreslí a předává ťuknutí. Nahrávky stahuje postupně z vlastních souborů
 * hry; když chybí, průvodce mlčí.
 */
export class SetupGuidePanel {
  private guide: BusGuideState = startBusGuide();
  private readonly container: Phaser.GameObjects.Container;
  private area: GameArea;
  private view: GuideView;
  private layout: BusGuideLayout;
  private speakerPulse: Phaser.Tweens.Tween | undefined;
  private voice: GuideVoiceState = createGuideVoice({ audioUnlocked: isSharedAudioUnlocked() });
  private readonly voicePlayer: RudyVoicePlayer = createRudyVoicePlayer({
    fetch: (url) => window.fetch(url),
    context: () => sharedAudioContext(),
  });
  private closed = false;
  /** Ťuknutí už zpracovalo tlačítko nebo volba; jinak jde o ťuknutí „jinam“. */
  private tapHandled = false;
  private readonly onAnyPointerDown = (): void => {
    if (!this.tapHandled) {
      this.sendVoice({ kind: 'tapped', target: 'elsewhere', step: this.guide.step });
    }
    this.tapHandled = false;
  };
  private readonly onVisibilityChange = (): void =>
    this.sendVoice({ kind: document.hidden ? 'hidden' : 'shown' });

  constructor(
    private readonly scene: Phaser.Scene,
    area: GameArea,
    private readonly onFinish: (settings: BusSettings) => void,
  ) {
    this.container = scene.add.container(0, 0).setDepth(PANEL_DEPTH);
    this.area = area;
    this.layout = layoutBusGuideStep(area, this.guide.step);
    this.view = this.buildView();
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onAnyPointerDown);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    // Kdyby scéna skončila jinak než „Začít hrát“, posluchači nezůstanou viset.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.close());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.close());
    this.render();
    this.sendVoice({ kind: 'opened' });
    this.container.setAlpha(0);
    scene.tweens.add({ targets: this.container, alpha: 1, duration: PANEL_FADE_MS });
  }

  /**
   * Volá scéna v každém snímku (#216): když Safari odemkl zvuk až po
   * otevření průvodce, věta aktuálního kroku zazní sama. Jen kontrola stavu.
   */
  checkAudioUnlocked(): void {
    if (this.voice.phase === 'open' && !this.voice.unlocked && isSharedAudioUnlocked()) {
      this.sendVoice({ kind: 'audioUnlocked' });
    }
  }

  /** Po otočení zařízení se průvodce nakreslí znovu; krok, volby i hlas zůstanou. */
  fitTo(area: GameArea): void {
    this.area = area;
    this.stopSpeakerPulse();
    this.scene.tweens.killTweensOf(this.container.list);
    this.container.removeAll(true);
    this.layout = layoutBusGuideStep(area, this.guide.step);
    this.view = this.buildView();
    this.render();
    this.updateSpeakerPulse();
  }

  /** Průvodce zmizí, hlas ztichne a posluchači stránky se odpojí. */
  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.sendVoice({ kind: 'closed' });
    this.voicePlayer.stop();
    this.scene.input.off(Phaser.Input.Events.POINTER_DOWN, this.onAnyPointerDown);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.stopSpeakerPulse();
    this.scene.tweens.killTweensOf(this.container);
    this.container.destroy();
  }

  private buildView(): GuideView {
    const { area, layout } = this;
    // Neprůhledné pozadí stejné barvy jako stránka zachytí ťuknutí mimo ovládání.
    const backdrop = this.scene.add
      .rectangle(0, 0, area.width, area.height, colorNumber(SETTINGS_PANEL_BACKGROUND), 1)
      .setOrigin(0)
      .setInteractive();
    this.container.add(backdrop);
    const rows = new SettingsRowsView(
      this.scene,
      this.container,
      layout.rows,
      layout.optionLook,
      () => this.guide.choice,
      (change) => {
        this.guide = chooseGuideOption(this.guide, change);
        this.tapVoice('option');
      },
    );
    const frame = this.scene.add.graphics();
    this.container.add(frame);
    // Zpět je jen od 2. kroku, místo má na všech krocích stejné.
    const backSlot = layoutBusGuideStep(area, 2).back ?? layout.right;
    const texts = busTexts();
    return {
      rows,
      frame,
      message: this.addMessage(layout.message),
      indicator: this.addIndicator(layout.indicator),
      back: this.addButton(backSlot, texts.guideButtons.back, () => this.onBack()),
      right: this.addButton(layout.right, '', () => this.onRight()),
      speaker: this.addSpeaker(layout.speaker),
    };
  }

  private onBack(): void {
    this.guide = previousStep(this.guide);
    this.render();
    this.tapVoice('back');
  }

  private onRight(): void {
    const now = this.scene.time.now;
    if (rightButton(this.guide) === 'next') {
      this.guide = nextStep(this.guide, now);
      this.render();
      this.tapVoice('next');
      return;
    }
    this.tapVoice('startPlaying');
    const settings = finishBusGuide(this.guide, now);
    if (settings !== null) {
      this.close();
      this.onFinish(settings);
    }
  }

  private tapVoice(target: GuideVoiceTapTarget): void {
    this.tapHandled = true;
    this.sendVoice({ kind: 'tapped', target, step: this.guide.step });
  }

  /** Předá událost hlasu a provede jeho příkazy. */
  private sendVoice(event: GuideVoiceEvent): void {
    const result = handleGuideVoice(this.voice, event);
    this.voice = result.state;
    for (const command of result.commands) {
      switch (command.kind) {
        case 'load':
          this.loadLine(command.id);
          break;
        case 'play':
          this.voicePlayer.play(guideVoiceUrl(command.id));
          break;
        case 'stop':
          this.voicePlayer.stop();
          break;
      }
    }
    if (!this.closed) {
      this.updateSpeakerPulse();
    }
  }

  /** Stáhne nahrávku věty; chybějící soubor nebo výpadek je jen ticho. */
  private loadLine(id: BusGuideLineId): void {
    this.voicePlayer.load(guideVoiceUrl(id)).then(
      () => this.sendVoice({ kind: 'loaded', id }),
      () => this.sendVoice({ kind: 'loadFailed', id }),
    );
  }

  private updateSpeakerPulse(): void {
    const pulses = speakerPulses(this.voice);
    if (pulses && this.speakerPulse === undefined) {
      this.speakerPulse = this.scene.tweens.add({
        targets: this.view.speaker,
        scale: SPEAKER_PULSE.scale,
        duration: SPEAKER_PULSE.durationMs,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else if (!pulses && this.speakerPulse !== undefined) {
      this.stopSpeakerPulse();
    }
  }

  private stopSpeakerPulse(): void {
    this.speakerPulse?.stop();
    this.speakerPulse = undefined;
    this.view.speaker.setScale(1);
  }

  /** Překreslí krok podle stavu z logiky. */
  private render(): void {
    const { view } = this;
    this.layout = layoutBusGuideStep(this.area, this.guide.step);
    for (const row of BUS_SETTINGS_ROWS) {
      const style = guideRowStyle(this.guide, row.kind);
      view.rows.setRowStyle(row.kind, style.opacity, style.tappable);
    }
    view.rows.repaint();
    this.drawFrame();
    view.message.setText(this.layout.message.lines.join('\n'));
    view.indicator.setText(stepIndicatorText(this.guide));
    view.back.container.setVisible(hasBackButton(this.guide));
    this.paintButton(view.back, PLAIN_BUTTON);
    const right = rightButton(this.guide);
    view.right.label.setText(busTexts().guideButtons[right]);
    this.paintButton(view.right, right === 'startPlaying' ? START_PLAYING_BUTTON : PLAIN_BUTTON);
  }

  private drawFrame(): void {
    const graphics = this.view.frame.clear();
    const frame = this.layout.frame;
    if (frame === null) {
      return;
    }
    // Souřadnice rámečku jsou vnější hrana, čára se kreslí dovnitř.
    const inset = frame.lineWidth / 2;
    graphics
      .lineStyle(frame.lineWidth, colorNumber(GUIDE_STYLE.frameColor), 1)
      .strokeRoundedRect(
        frame.x - frame.width / 2 + inset,
        frame.y - frame.height / 2 + inset,
        frame.width - frame.lineWidth,
        frame.height - frame.lineWidth,
        frame.lineWidth * 4,
      );
  }

  /** Rada kroku: řádky jsou už zalomené v rozložení. */
  private addMessage(slot: GuideMessage): Phaser.GameObjects.Text {
    const alignLeft = slot.align === 'left';
    const alignTop = slot.verticalAlign === 'top';
    const text = this.scene.add
      .text(
        alignLeft ? slot.x - slot.width / 2 : slot.x,
        alignTop ? slot.y - slot.height / 2 : slot.y,
        '',
        {
          fontFamily: FONT_FAMILY,
          fontSize: `${slot.fontSize}px`,
          color: GUIDE_STYLE.textColor,
          align: slot.align,
        },
      )
      .setOrigin(alignLeft ? 0 : 0.5, alignTop ? 0 : 0.5);
    // Phaser dává řádky po výšce písma z prohlížeče a mezeře navíc.
    text.setLineSpacing(slot.lineHeight - text.getTextMetrics().fontSize);
    this.container.add(text);
    return text;
  }

  private addIndicator(slot: GuideSlot): Phaser.GameObjects.Text {
    const text = this.scene.add
      .text(slot.x, slot.y, '', {
        fontFamily: FONT_FAMILY,
        fontSize: `${slot.fontSize}px`,
        color: GUIDE_STYLE.textColor,
      })
      .setOrigin(0.5);
    this.container.add(text);
    return text;
  }

  /** Tlačítko průvodce: zaoblený obdélník s textem, při ťuknutí krátce poskočí. */
  private addButton(slot: GuideSlot, label: string, onTap: () => void): GuideButton {
    const background = this.scene.add.graphics();
    const text = this.scene.add
      .text(0, 0, label, {
        fontFamily: FONT_FAMILY,
        fontSize: `${slot.fontSize}px`,
        color: GUIDE_STYLE.buttonTextColor,
      })
      .setOrigin(0.5);
    const container = this.scene.add
      .container(slot.x, slot.y, [background, text])
      .setSize(slot.width, slot.height)
      .setInteractive();
    container.on('pointerdown', () => {
      if (!container.visible) {
        return;
      }
      this.bounce(container);
      onTap();
    });
    this.container.add(container);
    return { container, background, label: text, slot };
  }

  /** Reproduktor: čtverec jako tlačítka s kreslenou ikonou, bez textu. */
  private addSpeaker(slot: GuideSlot): Phaser.GameObjects.Container {
    const background = this.scene.add.graphics();
    this.drawButtonShape(background, slot.width, slot.height, PLAIN_BUTTON);
    const container = this.scene.add
      .container(slot.x, slot.y, [background, this.createSpeakerIcon(slot.height)])
      .setSize(slot.width, slot.height)
      .setInteractive();
    container.on('pointerdown', () => {
      this.tapVoice('speaker');
      this.stopSpeakerPulse();
      this.bounce(container);
    });
    this.container.add(container);
    return container;
  }

  private bounce(target: Phaser.GameObjects.Container): void {
    // Rychlé ťukání nevrší animace na sebe.
    this.scene.tweens.killTweensOf(target);
    target.setScale(1);
    this.scene.tweens.add({
      targets: target,
      scale: { from: 1, to: BUTTON_BOUNCE.scale },
      duration: BUTTON_BOUNCE.durationMs,
      yoyo: true,
    });
  }

  /** Reproduktor se dvěma vlnkami, kreslený čarou, aby nezávisel na písmu. */
  private createSpeakerIcon(size: number): Phaser.GameObjects.Graphics {
    const unit = size / 12;
    const color = colorNumber(GUIDE_STYLE.speakerIconColor);
    const icon = this.scene.add.graphics();
    icon.fillStyle(color, 1);
    icon.fillRect(-4 * unit, -1.5 * unit, 2 * unit, 3 * unit);
    icon.fillTriangle(-2 * unit, -1.5 * unit, 1 * unit, -4 * unit, 1 * unit, 4 * unit);
    icon.fillTriangle(-2 * unit, -1.5 * unit, -2 * unit, 1.5 * unit, 1 * unit, 4 * unit);
    icon.lineStyle(unit * 0.8, color, 1);
    for (const radius of [2.5 * unit, 4.2 * unit]) {
      icon.beginPath();
      icon.arc(0.5 * unit, 0, radius, -Math.PI / 4, Math.PI / 4);
      icon.strokePath();
    }
    return icon;
  }

  private paintButton(button: GuideButton, look: ButtonLook): void {
    this.drawButtonShape(button.background, button.slot.width, button.slot.height, look);
    button.label.setColor(look.text);
  }

  /** Zaoblený obdélník s okrajem kresleným dovnitř, aby se velikost nezměnila. */
  private drawButtonShape(
    graphics: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    look: ButtonLook,
  ): void {
    const radius = height * BUTTON_CORNER_SHARE;
    const border = (GUIDE_STYLE.buttonBorderWidth * this.layout.borderScale) / this.area.scale;
    graphics
      .clear()
      .fillStyle(colorNumber(look.background), 1)
      .fillRoundedRect(-width / 2, -height / 2, width, height, radius)
      .lineStyle(border, colorNumber(look.border), 1)
      .strokeRoundedRect(
        -width / 2 + border / 2,
        -height / 2 + border / 2,
        width - border,
        height - border,
        radius - border / 2,
      );
  }
}
