import type Phaser from 'phaser';

import { WritingPad } from '../../../shared/ui/WritingPad';
import type { WritingPadModel } from '../../../shared/ui/WritingPad';
import type { AnswerOutcome } from '../../../shared/logic/stars';
import type { Rect, WritingLayout } from '../logic/busLayout';
import {
  canConfirmBusWriting,
  clearBusWriting,
  confirmBusWriting,
  createBusWriting,
  finishBusStroke,
  resizeBusWriting,
  startBusStroke,
  updateBusWriting,
} from '../logic/busWriting';
import type { BusWriting, BusWritingConfirm, DigitRecognizer } from '../logic/busWriting';
import { PAGE_BACKGROUND, WRITING_PAD_LOOK } from '../logic/theme';
import { colorNumber } from '../../../shared/logic/theme';

/** Jak moc závoj okénka zbledí (jako pobledlý číselník, 1 − 0,35). */
const VEIL_ALPHA = 1 - WRITING_PAD_LOOK.disabledAlpha;

/** Co okénka na psaní potřebují od hry. */
export interface BusWritingPadEvents {
  /** Dítě potvrdilo ✓ napsané číslo; vyhodnotí ho sezení hry. */
  readonly answer: (value: number) => AnswerOutcome;
  /** Rozpoznávání číslic, nebo `null`, dokud se nestáhne (zápis zatím čeká). */
  readonly recognizer: () => DigitRecognizer | null;
}

/**
 * Dvě okénka na psaní v Autobusu (#206 AC4): sdílená plocha na psaní
 * (`src/shared/ui/WritingPad.ts`) se smazáním a ✓ jako v Počítání a k ní
 * logika dvou okének (`busWriting.ts`). Rozpoznaná číslice se ukáže modře
 * v okénku, dokud ji dítě nepotvrdí ✓ nebo nepřepíše.
 */
export class BusWritingPad {
  private readonly pad: WritingPad<BusWriting, BusWritingConfirm>;
  /**
   * Než lidé dovystupují a donastupují, jsou okénka pobledlá a ✓ nejde
   * potvrdit, stejně jako pobledlý číselník (#206). Psát se dá už předem.
   */
  private enabled = false;
  private readonly veil: Phaser.GameObjects.Graphics;

  /** @param previous Rozepsaný zápis před otočením zařízení; jinak prázdná okénka. */
  constructor(
    scene: Phaser.Scene,
    layout: WritingLayout,
    detailScale: number,
    events: BusWritingPadEvents,
    previous?: BusWriting,
  ) {
    const [tens] = layout.boxes;
    const area = { width: tens.width, height: tens.height };
    const start = previous ? resizeBusWriting(previous, area) : createBusWriting(area);
    const model: WritingPadModel<BusWriting, BusWritingConfirm> = {
      startStroke: (writing, box, nowMs) => startBusStroke(writing, box === 0 ? 0 : 1, nowMs),
      finishStroke: (writing, stroke, nowMs) => finishBusStroke(writing, stroke, nowMs),
      update: (writing, nowMs) => updateBusWriting(writing, nowMs, events.recognizer()),
      clear: (writing) => clearBusWriting(writing),
      canConfirm: (writing) => this.enabled && canConfirmBusWriting(writing),
      confirm: (writing) => {
        const result = confirmBusWriting(writing, events.answer);
        return { state: result.writing, shake: result.outcome === 'wrong', result };
      },
      strokes: (writing, box) => writing.boxes[box === 0 ? 0 : 1].strokes,
      fading: (writing, box) => writing.boxes[box === 0 ? 0 : 1].fading,
      label: (writing, box) => {
        const value = writing.boxes[box === 0 ? 0 : 1].value;
        return value === null ? null : String(value);
      },
    };
    this.pad = new WritingPad(
      scene,
      {
        writingAreas: layout.boxes.map(centered),
        clearButton: squareButton(layout.clear),
        confirmButton: squareButton(layout.confirm),
        detailScale,
      },
      model,
      start,
      WRITING_PAD_LOOK,
      { onChanged: () => undefined, onConfirmed: () => undefined },
    );
    if (previous) {
      // Rozepsaný zápis po otočení zařízení zůstane vidět.
      this.pad.redrawInk();
    }
    // Závoj v barvě stránky přes okénka; ťuknutí propouští (není interaktivní).
    this.veil = scene.add.graphics().fillStyle(colorNumber(PAGE_BACKGROUND), VEIL_ALPHA);
    for (const box of layout.boxes) {
      this.veil.fillRect(box.left, box.top, box.width, box.height);
    }
  }

  /** Jde odpovídat (dveře se zavřely), nebo jsou okénka pobledlá a ✓ nejde? */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.veil.setVisible(!enabled);
  }

  /** Volá scéna každý snímek. */
  update(nowMs: number): void {
    this.pad.update(nowMs);
  }

  /** Po správné odpovědi se už nepíše, jen se čeká na další zastávku. */
  lock(): void {
    this.pad.lock();
  }

  setHidden(hidden: boolean): void {
    this.pad.setHidden(hidden);
    this.veil.setVisible(!hidden && !this.enabled);
  }

  /** Okénka se zhoupnou: ještě se nepočítá (lidé vystupují nebo nastupují). */
  sway(): void {
    this.pad.sway();
  }

  /** Rozepsaný zápis, aby přežil otočení zařízení. */
  get writing(): BusWriting {
    return this.pad.current;
  }

  destroy(): void {
    this.veil.destroy();
    this.pad.destroy();
  }
}

function centered(rect: Rect): { x: number; y: number; width: number; height: number } {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    width: rect.width,
    height: rect.height,
  };
}

function squareButton(rect: Rect): { x: number; y: number; size: number } {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width };
}
