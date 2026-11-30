/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';

import { LAST_GUIDE_STEP, rowOfStep, stepSentences } from '../../../src/games/bus/logic/busGuide';
import {
  MESSAGE_CHARACTER_EM,
  layoutBusGuideStep,
} from '../../../src/games/bus/logic/busGuideLayout';
import type { BusGuideLayout } from '../../../src/games/bus/logic/busGuideLayout';
import { layoutBusSettings } from '../../../src/games/bus/logic/busSettingsLayout';
import type { BusTexts } from '../../../src/games/bus/texts/busTexts';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { settingsGearFor } from '../../../src/shared/logic/settingsGear';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import type { SharedTexts } from '../../../src/shared/texts/sharedTexts';
import { dictionariesByLanguage } from '../../shared/textChecks';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  NO_NOTCH,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  isInside,
  overlaps,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';

/**
 * Testy k #207 AC2 a AC5: rozložení průvodce nastavením Autobusu jako
 * průvodce Počítání (obrázky S, 2026-11-04), jako pravidla v cyklu přes
 * zkušební okna iPadu, telefonu na šířku i na výšku, všechny kroky
 * a všechny jazyky se souborem textů, měřené v CSS px okna.
 */

const MIN_TOUCH_CSS = 64;
const MIN_GAP_CSS = 8;
const CHARACTER_WIDTH_RATIO = 0.6;

const SCALED_WINDOW: TestWindow = {
  name: '600×400 zmenšené zobrazení',
  width: 600,
  height: 400,
  safeArea: NO_NOTCH,
};

const DEVICE_WINDOWS: readonly TestWindow[] = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
];
const ALL_WINDOWS = [...DEVICE_WINDOWS, SCALED_WINDOW];
const PORTRAIT_WINDOWS = [...PHONE_PORTRAIT_WINDOWS, ...PHONE_PORTRAIT_EDGE_WINDOWS];
const STEPS = Array.from({ length: LAST_GUIDE_STEP }, (_, index) => index + 1);

const BUS_TEXTS = dictionariesByLanguage(
  import.meta.glob('../../../src/games/bus/texts/*.ts', { eager: true }),
) as unknown as Record<string, BusTexts>;
const SHARED_TEXTS = dictionariesByLanguage(
  import.meta.glob('../../../src/shared/texts/[a-z][a-z].ts', { eager: true }),
) as unknown as Record<string, SharedTexts>;

interface Guide {
  readonly name: string;
  readonly window: TestWindow;
  readonly area: GameArea;
  readonly step: number;
  readonly language: string;
  readonly texts: BusTexts;
  readonly layout: BusGuideLayout;
}

function guides(windows: readonly TestWindow[] = ALL_WINDOWS): Guide[] {
  return windows.flatMap((window) =>
    Object.entries(BUS_TEXTS).flatMap(([language, texts]) =>
      STEPS.map((step) => {
        const area = gameAreaFor(viewportOf(window), 'fullWindow');
        const prepositions = SHARED_TEXTS[language]?.oneLetterPrepositions ?? [];
        return {
          name: `${language}, ${window.name}, krok ${step}`,
          window,
          area,
          step,
          language,
          texts,
          layout: layoutBusGuideStep(area, step, texts, prepositions),
        };
      }),
    ),
  );
}

interface Centered {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function cssOf(slot: Centered, area: GameArea): Box {
  return {
    left: area.offsetX + (slot.x - slot.width / 2) * area.scale,
    right: area.offsetX + (slot.x + slot.width / 2) * area.scale,
    top: area.offsetY + (slot.y - slot.height / 2) * area.scale,
    bottom: area.offsetY + (slot.y + slot.height / 2) * area.scale,
  };
}

const widthOf = (box: Box): number => box.right - box.left;
const heightOf = (box: Box): number => box.bottom - box.top;

interface Part {
  readonly name: string;
  readonly box: Box;
}

/** Na co rodič ťuká: volby, Zpět, reproduktor a Další / Začít hrát. */
function tapParts({ layout, area }: Guide): Part[] {
  const options = layout.rows.flatMap((row) =>
    row.options.map((option) => ({
      name: `${row.kind} ${option.value}`,
      box: cssOf(option, area),
    })),
  );
  const buttons = [
    ...(layout.back ? [{ name: 'Zpět', box: cssOf(layout.back, area) }] : []),
    { name: 'reproduktor', box: cssOf(layout.speaker, area) },
    { name: 'Další', box: cssOf(layout.right, area) },
  ];
  return [...options, ...buttons];
}

/** Všechno, co je vidět kromě rámečku. */
function allParts(guide: Guide): Part[] {
  const { layout, area } = guide;
  const labels = layout.rows.map((row) => ({
    name: `popisek ${row.kind}`,
    box: cssOf(row.label, area),
  }));
  return [
    ...tapParts(guide),
    ...labels,
    { name: 'rada', box: cssOf(layout.message, area) },
    { name: 'ukazatel kroku', box: cssOf(layout.indicator, area) },
  ];
}

function cornerButtons(window: TestWindow): Box[] {
  const home = homeButtonFor(viewportOf(window));
  const gear = settingsGearFor(viewportOf(window));
  return [
    {
      left: home.left,
      right: home.left + home.hitSize,
      top: home.top,
      bottom: home.top + home.hitSize,
    },
    {
      left: window.width - gear.right - gear.hitSize,
      right: window.width - gear.right,
      top: gear.top,
      bottom: gear.top + gear.hitSize,
    },
  ];
}

describe('#207 AC2: průvodce na iPadu i telefonu jako v Počítání', () => {
  it('na každém kroku jsou řady „Do kolika“ a „Odpověď“ se stejnými volbami jako v nastavení', () => {
    for (const guide of guides()) {
      const settings = layoutBusSettings(guide.area, guide.texts.rowLabels);
      expect(
        guide.layout.rows.map((row) => [row.kind, row.options.map((option) => option.value)]),
        guide.name,
      ).toEqual(settings.rows.map((row) => [row.kind, row.options.map((option) => option.value)]));
    }
  });

  it('na telefonu jsou řady přesně na místě jako v nastavení, nic neposkočí', () => {
    for (const guide of guides([...PHONE_WINDOWS, ...PORTRAIT_WINDOWS])) {
      expect(guide.layout.rows, guide.name).toEqual(
        layoutBusSettings(guide.area, guide.texts.rowLabels).rows,
      );
    }
  });

  it('volby a tlačítka mají aspoň 64 × 64 px a mezi sebou aspoň 8 px pro prst', () => {
    for (const guide of guides(DEVICE_WINDOWS)) {
      const parts = tapParts(guide);
      for (const part of parts) {
        expect(widthOf(part.box), `${guide.name}: ${part.name}`).toBeGreaterThanOrEqual(
          MIN_TOUCH_CSS - 0.01,
        );
        expect(heightOf(part.box), `${guide.name}: ${part.name}`).toBeGreaterThanOrEqual(
          MIN_TOUCH_CSS - 0.01,
        );
      }
      for (const [index, part] of parts.entries()) {
        for (const other of parts.slice(index + 1)) {
          const gapX = Math.max(other.box.left - part.box.right, part.box.left - other.box.right);
          const gapY = Math.max(other.box.top - part.box.bottom, part.box.top - other.box.bottom);
          expect(
            Math.max(gapX, gapY),
            `${guide.name}: ${part.name} × ${other.name}`,
          ).toBeGreaterThanOrEqual(MIN_GAP_CSS - 0.01);
        }
      }
    }
  });

  it('celý průvodce je na obrazovce, nic se nepřekrývá a nic neleží pod domečkem ani kolečkem', () => {
    for (const guide of guides()) {
      const { area } = guide;
      const whole = cssOf(
        { x: area.width / 2, y: area.height / 2, width: area.width, height: area.height },
        area,
      );
      const parts = allParts(guide);
      const frame = guide.layout.frame ? cssOf(guide.layout.frame, area) : null;
      for (const [index, part] of parts.entries()) {
        expect(isInside(part.box, whole), `${guide.name}: ${part.name}`).toBe(true);
        for (const corner of cornerButtons(guide.window)) {
          expect(overlaps(part.box, corner), `${guide.name}: ${part.name} v rohu`).toBe(false);
        }
        for (const other of parts.slice(index + 1)) {
          expect(overlaps(part.box, other.box), `${guide.name}: ${part.name} × ${other.name}`).toBe(
            false,
          );
        }
      }
      if (frame !== null) {
        expect(isInside(frame, whole), `${guide.name}: rámeček`).toBe(true);
        for (const corner of cornerButtons(guide.window)) {
          expect(overlaps(frame, corner), `${guide.name}: rámeček v rohu`).toBe(false);
        }
      }
    }
  });

  it('zvýrazněná řada je celá v rámečku a rámeček nezasahuje do rady ani do tlačítek', () => {
    for (const guide of guides()) {
      const { layout, area, step } = guide;
      const kind = rowOfStep(step);
      if (kind === null) {
        expect(layout.frame, guide.name).toBeNull();
        continue;
      }
      expect(layout.frame, guide.name).not.toBeNull();
      const frame = cssOf(layout.frame ?? { x: 0, y: 0, width: 0, height: 0 }, area);
      const row = layout.rows.find((candidate) => candidate.kind === kind);
      for (const part of [row?.label, ...(row?.options ?? [])]) {
        expect(part, guide.name).toBeDefined();
        expect(isInside(cssOf(part ?? layout.message, area), frame), guide.name).toBe(true);
      }
      const others = [
        layout.message,
        layout.indicator,
        layout.speaker,
        layout.right,
        ...(layout.back ? [layout.back] : []),
        ...layout.rows
          .filter((candidate) => candidate.kind !== kind)
          .flatMap((other) => [other.label, ...other.options]),
      ];
      for (const other of others) {
        expect(overlaps(frame, cssOf(other, area)), guide.name).toBe(false);
      }
    }
  });

  it('na iPadu je rada pod řadami a tlačítka pod radou, na telefonu na šířku vpravo od řad, na výšku dole u palce', () => {
    for (const guide of guides()) {
      const { layout, area, name } = guide;
      const rowsBottom = Math.max(
        ...layout.rows.flatMap((row) => row.options.map((option) => cssOf(option, area).bottom)),
      );
      const rowsRight = Math.max(
        ...layout.rows.flatMap((row) => row.options.map((option) => cssOf(option, area).right)),
      );
      const message = cssOf(layout.message, area);
      const right = cssOf(layout.right, area);
      if (PHONE_WINDOWS.includes(guide.window)) {
        expect(message.left, name).toBeGreaterThan(rowsRight);
        expect(right.left, name).toBeGreaterThan(rowsRight);
        expect(right.top, name).toBeGreaterThan(message.bottom);
      } else {
        expect(message.top, name).toBeGreaterThan(rowsBottom);
        expect(right.top, name).toBeGreaterThan(message.bottom);
      }
      if (PORTRAIT_WINDOWS.includes(guide.window)) {
        expect(right.top, name).toBeGreaterThan(area.offsetY + (area.height * area.scale * 2) / 3);
      }
    }
  });

  it('ukazatel kroku je mezi Zpět a Další a reproduktor je na každém kroku na stejném místě', () => {
    for (const window of ALL_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), 'fullWindow');
      const layouts = STEPS.map((step) => layoutBusGuideStep(area, step));
      const first = layouts[0];
      for (const layout of layouts) {
        expect(layout.speaker, window.name).toEqual(first?.speaker);
        expect(layout.right, window.name).toEqual(first?.right);
      }
      expect(first?.back, window.name).toBeNull();
      expect(layouts[1]?.back, window.name).not.toBeNull();
    }
  });
});

describe('#207 AC5: texty průvodce se vejdou v každém jazyce', () => {
  it('rada se vejde do svého pruhu: každý řádek na šířku a všechny řádky na výšku', () => {
    for (const guide of guides()) {
      const { message } = guide.layout;
      expect(message.lines.length, guide.name).toBeLessThanOrEqual(message.maxLines);
      expect(message.lines.length * message.lineHeight, guide.name).toBeLessThanOrEqual(
        message.height + 0.01,
      );
      for (const line of message.lines) {
        expect(
          line.length * MESSAGE_CHARACTER_EM * message.fontSize,
          `${guide.name}: „${line}“`,
        ).toBeLessThanOrEqual(message.width + 0.01);
      }
    }
  });

  it('rada je celá: řádky dají dohromady přesně obě věty kroku', () => {
    for (const guide of guides()) {
      const words = guide.layout.message.lines.join(' ').split(' ');
      expect(words, guide.name).toEqual(
        stepSentences(guide.step, guide.texts).join(' ').split(' '),
      );
    }
  });

  it('text tlačítek a ukazatel kroku se vejdou do tlačítka', () => {
    for (const guide of guides()) {
      const { layout, texts } = guide;
      const checks: [string, Centered & { fontSize: number }][] = [
        [texts.guideButtons.next, layout.right],
        [texts.guideButtons.startPlaying, layout.right],
        [`${LAST_GUIDE_STEP} / ${LAST_GUIDE_STEP}`, layout.indicator],
        ...(layout.back
          ? [[texts.guideButtons.back, layout.back] as [string, typeof layout.back]]
          : []),
      ];
      for (const [text, slot] of checks) {
        expect(
          text.length * CHARACTER_WIDTH_RATIO * slot.fontSize,
          `${guide.name}: ${text}`,
        ).toBeLessThanOrEqual(slot.width);
        expect(slot.fontSize, `${guide.name}: ${text}`).toBeLessThanOrEqual(slot.height);
      }
    }
  });
});
