/**
 * Rozložení průvodce nastavením Autobusu (#207) jako průvodce Počítání
 * (#49, #60, obrázky S z 2026-11-04): řady jsou na stejném místě jako
 * v nastavení (`busSettingsLayout.ts`), zvýrazněná řada má modrý rámeček.
 * Na iPadu je pod řadami místo ✓ rada na středu a pod ní tlačítka Zpět,
 * reproduktor, ukazatel kroku a Další; na telefonu na šířku řady vlevo
 * a vpravo sloupec s radou nahoře a tlačítky dole, na výšku řady pod
 * sebou, pod nimi rada a dole tlačítka u palce. Rozměry jsou v CSS px
 * a na konci se převedou na herní jednotky plochy. Čistý TypeScript.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import { sharedTexts } from '../../../shared/texts/sharedTexts';
import { busTexts } from '../texts/busTexts';
import type { BusTexts } from '../texts/busTexts';
import { rowOfStep, stepSentences } from './busGuide';
import type { BusGuideStep } from './busGuide';
import { layoutBusSettings, layoutBusTabletRows } from './busSettingsLayout';
import type { BusSettingsLayout, SettingsRow } from './busSettingsLayout';
import { GUIDE_STYLE } from './theme';

/** Obdélník se středem `x`, `y` v herních jednotkách. */
export interface GuideSlot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fontSize: number;
}

/** Rada kroku: pruh, zalomené řádky a jejich zarovnání. */
export interface GuideMessage extends GuideSlot {
  /** Řádky rady; každá věta začíná na novém řádku. */
  readonly lines: readonly string[];
  /** Kolik řádků se do pruhu vejde. */
  readonly maxLines: number;
  readonly lineHeight: number;
  readonly align: 'left' | 'center';
  readonly verticalAlign: 'top' | 'middle';
}

/** Rámeček kolem zvýrazněné řady; souřadnice jsou jeho vnější hrana. */
export interface GuideFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lineWidth: number;
}

export interface BusGuideLayout {
  readonly rows: readonly SettingsRow[];
  readonly optionLook: BusSettingsLayout['optionLook'];
  readonly message: GuideMessage;
  /** Zpět, na 1. kroku chybí. */
  readonly back: GuideSlot | null;
  readonly indicator: GuideSlot;
  /** Další, nebo Začít hrát na shrnutí. */
  readonly right: GuideSlot;
  /** Reproduktor: přehraje větu kroku znovu. */
  readonly speaker: GuideSlot;
  /** Rámeček kolem zvýrazněné řady, na shrnutí chybí. */
  readonly frame: GuideFrame | null;
  /** Násobek tloušťky okraje tlačítek (zmenšené zobrazení má tenčí). */
  readonly borderScale: number;
}

/** iPad bez zmenšení (CSS px), jako průvodce Počítání na ploše 1024 × 768. */
const TABLET = {
  rowsToMessage: 32,
  messageLineHeight: 36,
  messageFontSize: 28,
  messageLines: 2,
  messageToButtons: 24,
  buttonHeight: 72,
  buttonWidth: 240,
  buttonFontSize: 32,
  indicatorWidth: 120,
  indicatorFontSize: 28,
  speakerSize: 72,
  /** Šířka řady tlačítek: Zpět u levého a Další u pravého kraje plochy Počítání. */
  rowWidth: 976,
  frameLineWidth: GUIDE_STYLE.frameLineWidth,
} as const;

/** Telefon (CSS px), jako průvodce Počítání na telefonu (#60). */
const PHONE = {
  messageFontSize: 16,
  messageLineHeight: 22,
  messageLines: 4,
  buttonFontSize: 18,
  buttonHeight: 64,
  backWidth: 80,
  speakerSize: 64,
  rightWidth: 128,
  buttonGap: 8,
  indicatorWidth: 48,
  indicatorHeight: 20,
  indicatorFontSize: 16,
  bottomMargin: 16,
  frameLineWidth: 3,
} as const;

/** Na šířku: sloupec rady a tlačítek vpravo (S-sirka-pruvodce). */
const LANDSCAPE = {
  columnLeftFromRight: 304,
  columnRightMargin: 16,
  messageTop: 80,
  indicatorTopFromBottom: 108,
} as const;

/** Na výšku: rada nad tlačítky u palce (S-vyska-pruvodce). */
const PORTRAIT = {
  messageSideMargin: 16,
  messageTopFromBottom: 180,
} as const;

/** Odhad šířky znaku rady jako díl velikosti písma (16 px → 9,6 px jako v Počítání). */
export const MESSAGE_CHARACTER_EM = 0.6;
/** Rámeček je 8 px vně popisku a řady. */
const FRAME_PADDING = 8;
const CORNER_GAP_CSS = 4;

const PHONE_BUTTON_ROW_WIDTH =
  PHONE.backWidth +
  PHONE.speakerSize +
  PHONE.indicatorWidth +
  PHONE.rightWidth +
  3 * PHONE.buttonGap;

/** Obdélník v CSS px z hran. */
interface CssEdges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

// ---------------------------------------------------------------------------
// Zalomení rady
// ---------------------------------------------------------------------------

/** Slova věty; jednopísmenná předložka (pravidlo jazyka) je spojená s dalším slovem. */
function wrapUnits(sentence: string, prepositions: ReadonlySet<string>): string[] {
  const units: string[] = [];
  let preposition: string | null = null;
  for (const word of sentence.split(' ').filter((part) => part !== '')) {
    if (preposition === null && prepositions.has(word.toLowerCase())) {
      preposition = word;
      continue;
    }
    units.push(preposition === null ? word : `${preposition} ${word}`);
    preposition = null;
  }
  if (preposition !== null) {
    units.push(preposition);
  }
  return units;
}

/** Zalomí větu jen mezi slovy na řádky nejvýš `maxCharacters` znaků. */
function wrapSentence(
  sentence: string,
  maxCharacters: number,
  prepositions: ReadonlySet<string>,
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of wrapUnits(sentence, prepositions)) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (candidate.length <= maxCharacters || current === '') {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current !== '') {
    lines.push(current);
  }
  return lines;
}

/**
 * Řádky rady: každá věta od nového řádku, zalomená jen mezi slovy podle
 * šířky pruhu a písma. Jednopísmenné předložky jsou pravidlo jazyka ze
 * sdílených textů; bez zadání z aktuálního jazyka.
 */
export function wrapGuideMessage(
  sentences: readonly string[],
  widthCssPx: number,
  fontSizeCssPx: number,
  oneLetterPrepositions: readonly string[] = sharedTexts().oneLetterPrepositions,
): readonly string[] {
  const prepositions = new Set(oneLetterPrepositions);
  // Malá rezerva proti chybě v plovoucí čárce (288 / 9,6 = 30).
  const maxCharacters = Math.floor(widthCssPx / (fontSizeCssPx * MESSAGE_CHARACTER_EM) + 1e-9);
  return sentences.flatMap((sentence) => wrapSentence(sentence, maxCharacters, prepositions));
}

// ---------------------------------------------------------------------------
// Převod na herní jednotky
// ---------------------------------------------------------------------------

function slot(edges: CssEdges, fontSize: number, unit: number): GuideSlot {
  return {
    x: ((edges.left + edges.right) / 2) * unit,
    y: ((edges.top + edges.bottom) / 2) * unit,
    width: (edges.right - edges.left) * unit,
    height: (edges.bottom - edges.top) * unit,
    fontSize: fontSize * unit,
  };
}

interface MessageSpec {
  readonly edges: CssEdges;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly maxLines: number;
  readonly align: GuideMessage['align'];
  readonly verticalAlign: GuideMessage['verticalAlign'];
}

function message(
  spec: MessageSpec,
  sentences: readonly string[],
  prepositions: readonly string[],
  unit: number,
): GuideMessage {
  const width = spec.edges.right - spec.edges.left;
  return {
    ...slot(spec.edges, spec.fontSize, unit),
    lines: wrapGuideMessage(sentences, width, spec.fontSize, prepositions),
    maxLines: spec.maxLines,
    lineHeight: spec.lineHeight * unit,
    align: spec.align,
    verticalAlign: spec.verticalAlign,
  };
}

/** Rámeček 8 px (zmenšený `fit`) vně popisku a voleb zvýrazněné řady, v jednotkách. */
function frameAround(row: SettingsRow, padding: number, lineWidth: number): GuideFrame {
  const { label } = row;
  const lefts = [label.x - label.width / 2, ...row.options.map((o) => o.x - o.width / 2)];
  const rights = [label.x + label.width / 2, ...row.options.map((o) => o.x + o.width / 2)];
  const tops = [label.y - label.height / 2, ...row.options.map((o) => o.y - o.height / 2)];
  const bottoms = [label.y + label.height / 2, ...row.options.map((o) => o.y + o.height / 2)];
  const left = Math.min(...lefts) - padding;
  const right = Math.max(...rights) + padding;
  const top = Math.min(...tops) - padding;
  const bottom = Math.max(...bottoms) + padding;
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: right - left,
    height: bottom - top,
    lineWidth,
  };
}

function frameOf(
  rows: readonly SettingsRow[],
  step: BusGuideStep,
  paddingUnits: number,
  lineWidthUnits: number,
): GuideFrame | null {
  const kind = rowOfStep(step);
  const row = rows.find((candidate) => candidate.kind === kind);
  return row === undefined ? null : frameAround(row, paddingUnits, lineWidthUnits);
}

/** Tlačítka v CSS px; Zpět na 1. kroku chybí. */
interface ButtonEdges {
  readonly back: CssEdges;
  readonly speaker: CssEdges;
  readonly indicator: CssEdges;
  readonly right: CssEdges;
}

function buttons(
  step: BusGuideStep,
  edges: ButtonEdges,
  fonts: { readonly button: number; readonly indicator: number },
  unit: number,
): Pick<BusGuideLayout, 'back' | 'speaker' | 'indicator' | 'right'> {
  return {
    back: step === 1 ? null : slot(edges.back, fonts.button, unit),
    speaker: slot(edges.speaker, 0, unit),
    indicator: slot(edges.indicator, fonts.indicator, unit),
    right: slot(edges.right, fonts.button, unit),
  };
}

// ---------------------------------------------------------------------------
// Rozložení podle zařízení
// ---------------------------------------------------------------------------

interface GuideInput {
  readonly area: GameArea;
  readonly step: BusGuideStep;
  readonly texts: BusTexts;
  readonly prepositions: readonly string[];
}

/** iPad a zmenšené zobrazení: řady na středu, pod nimi rada a řada tlačítek. */
function tabletGuide({ area, step, texts, prepositions }: GuideInput): BusGuideLayout {
  const below = {
    gap: TABLET.rowsToMessage,
    height:
      TABLET.messageLines * TABLET.messageLineHeight +
      TABLET.messageToButtons +
      TABLET.buttonHeight,
    width: TABLET.rowWidth,
  };
  const placed = layoutBusTabletRows(area, below, texts.rowLabels);
  const f = placed.fit;
  const unit = 1 / area.scale;
  const centerX = (area.width * area.scale) / 2;
  const messageTop = placed.belowTopCss;
  const messageBottom = messageTop + TABLET.messageLines * TABLET.messageLineHeight * f;
  const buttonTop = messageBottom + TABLET.messageToButtons * f;
  const buttonBottom = buttonTop + TABLET.buttonHeight * f;
  const left = centerX - (TABLET.rowWidth / 2) * f;
  const right = centerX + (TABLET.rowWidth / 2) * f;
  const backRight = left + TABLET.buttonWidth * f;
  const indicatorLeft = centerX - (TABLET.indicatorWidth / 2) * f;
  const speakerCenter = (backRight + indicatorLeft) / 2;
  const speakerHalf = (TABLET.speakerSize / 2) * f;
  const vertical = { top: buttonTop, bottom: buttonBottom };
  return {
    rows: placed.rows,
    optionLook: placed.optionLook,
    message: message(
      {
        edges: { left, right, top: messageTop, bottom: messageBottom },
        fontSize: TABLET.messageFontSize * f,
        lineHeight: TABLET.messageLineHeight * f,
        maxLines: TABLET.messageLines,
        align: 'center',
        verticalAlign: 'middle',
      },
      stepSentences(step, texts),
      prepositions,
      unit,
    ),
    ...buttons(
      step,
      {
        back: { left, right: backRight, ...vertical },
        speaker: {
          left: speakerCenter - speakerHalf,
          right: speakerCenter + speakerHalf,
          ...vertical,
        },
        indicator: {
          left: indicatorLeft,
          right: centerX + (TABLET.indicatorWidth / 2) * f,
          ...vertical,
        },
        right: { left: right - TABLET.buttonWidth * f, right, ...vertical },
      },
      { button: TABLET.buttonFontSize * f, indicator: TABLET.indicatorFontSize * f },
      unit,
    ),
    frame: frameOf(placed.rows, step, FRAME_PADDING * f * unit, TABLET.frameLineWidth * f * unit),
    borderScale: f,
  };
}

/** Strana čtverce v horních rozích telefonu (domeček, kolečko) v CSS px. */
function phoneCornerSize(): number {
  const { sizes, inset } = gearSizingFor(true);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Telefon na šířku: řady vlevo jako v nastavení, vpravo sloupec s radou a tlačítky. */
function phoneLandscapeGuide({ area, step, texts, prepositions }: GuideInput): BusGuideLayout {
  const settings = layoutBusSettings(area, texts.rowLabels);
  const unit = 1 / area.scale;
  const width = area.width * area.scale;
  const height = area.height * area.scale;
  const columnLeft = width - LANDSCAPE.columnLeftFromRight;
  const columnRight = width - LANDSCAPE.columnRightMargin;
  const columnCenter = (columnLeft + columnRight) / 2;
  const messageTop = Math.max(LANDSCAPE.messageTop, phoneCornerSize());
  const indicatorTop = height - LANDSCAPE.indicatorTopFromBottom;
  const buttonBottom = height - PHONE.bottomMargin;
  const buttonTop = buttonBottom - PHONE.buttonHeight;
  const backRight = columnLeft + PHONE.backWidth;
  const speakerLeft = backRight + PHONE.buttonGap;
  const vertical = { top: buttonTop, bottom: buttonBottom };
  return {
    rows: settings.rows,
    optionLook: settings.optionLook,
    message: message(
      {
        edges: {
          left: columnLeft,
          right: columnRight,
          top: messageTop,
          bottom: messageTop + PHONE.messageLines * PHONE.messageLineHeight,
        },
        fontSize: PHONE.messageFontSize,
        lineHeight: PHONE.messageLineHeight,
        maxLines: PHONE.messageLines,
        align: 'left',
        verticalAlign: 'top',
      },
      stepSentences(step, texts),
      prepositions,
      unit,
    ),
    ...buttons(
      step,
      {
        back: { left: columnLeft, right: backRight, ...vertical },
        speaker: { left: speakerLeft, right: speakerLeft + PHONE.speakerSize, ...vertical },
        indicator: {
          left: columnCenter - PHONE.indicatorWidth / 2,
          right: columnCenter + PHONE.indicatorWidth / 2,
          top: indicatorTop,
          bottom: indicatorTop + PHONE.indicatorHeight,
        },
        right: { left: columnRight - PHONE.rightWidth, right: columnRight, ...vertical },
      },
      { button: PHONE.buttonFontSize, indicator: PHONE.indicatorFontSize },
      unit,
    ),
    frame: frameOf(settings.rows, step, FRAME_PADDING * unit, PHONE.frameLineWidth * unit),
    borderScale: 1,
  };
}

/** Telefon na výšku: řady pod sebou jako v nastavení, pod nimi rada a dole tlačítka. */
function phonePortraitGuide({ area, step, texts, prepositions }: GuideInput): BusGuideLayout {
  const settings = layoutBusSettings(area, texts.rowLabels);
  const unit = 1 / area.scale;
  const width = area.width * area.scale;
  const height = area.height * area.scale;
  const centerX = width / 2;
  const messageTop = height - PORTRAIT.messageTopFromBottom;
  const buttonBottom = height - PHONE.bottomMargin;
  const buttonTop = buttonBottom - PHONE.buttonHeight;
  const buttonCenterY = (buttonTop + buttonBottom) / 2;
  const backLeft = centerX - PHONE_BUTTON_ROW_WIDTH / 2;
  const speakerLeft = backLeft + PHONE.backWidth + PHONE.buttonGap;
  const indicatorLeft = speakerLeft + PHONE.speakerSize + PHONE.buttonGap;
  const rightLeft = indicatorLeft + PHONE.indicatorWidth + PHONE.buttonGap;
  const vertical = { top: buttonTop, bottom: buttonBottom };
  return {
    rows: settings.rows,
    optionLook: settings.optionLook,
    message: message(
      {
        edges: {
          left: PORTRAIT.messageSideMargin,
          right: width - PORTRAIT.messageSideMargin,
          top: messageTop,
          bottom: messageTop + PHONE.messageLines * PHONE.messageLineHeight,
        },
        fontSize: PHONE.messageFontSize,
        lineHeight: PHONE.messageLineHeight,
        maxLines: PHONE.messageLines,
        align: 'center',
        verticalAlign: 'middle',
      },
      stepSentences(step, texts),
      prepositions,
      unit,
    ),
    ...buttons(
      step,
      {
        back: { left: backLeft, right: backLeft + PHONE.backWidth, ...vertical },
        speaker: { left: speakerLeft, right: speakerLeft + PHONE.speakerSize, ...vertical },
        indicator: {
          left: indicatorLeft,
          right: indicatorLeft + PHONE.indicatorWidth,
          top: buttonCenterY - PHONE.indicatorHeight / 2,
          bottom: buttonCenterY + PHONE.indicatorHeight / 2,
        },
        right: { left: rightLeft, right: rightLeft + PHONE.rightWidth, ...vertical },
      },
      { button: PHONE.buttonFontSize, indicator: PHONE.indicatorFontSize },
      unit,
    ),
    frame: frameOf(settings.rows, step, FRAME_PADDING * unit, PHONE.frameLineWidth * unit),
    borderScale: 1,
  };
}

/**
 * Rozložení kroku průvodce pro herní plochu `area`. Texty a předložky jsou
 * z aktuálního jazyka; test je dává pro každý jazyk zvlášť.
 */
export function layoutBusGuideStep(
  area: GameArea,
  step: BusGuideStep,
  texts: BusTexts = busTexts(),
  oneLetterPrepositions: readonly string[] = sharedTexts().oneLetterPrepositions,
): BusGuideLayout {
  const input: GuideInput = { area, step, texts, prepositions: oneLetterPrepositions };
  if (area.mode === 'phoneLandscape') {
    return phoneLandscapeGuide(input);
  }
  if (area.mode === 'phonePortrait') {
    return phonePortraitGuide(input);
  }
  return tabletGuide(input);
}
