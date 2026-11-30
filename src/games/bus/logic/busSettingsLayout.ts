/**
 * Rozložení nastavení hry Autobus pro rodiče (#206): řada „Do kolika“
 * (10, 20) a řada „Odpověď“ (číselník „123“, psaní s tužkou), stejné jako
 * ve Znaménkách a v Počítání podle obrázků S (2026-11-04): na iPadu řady
 * na středu s popisky nad nimi a ✓ pod nimi, na telefonu na šířku řady
 * vlevo s popisky před nimi a ✓ vpravo, na výšku řady pod sebou a ✓ dole
 * u palce. Řady a jejich volby jsou z `BUS_SETTINGS_ROWS`, takže je stejně
 * projde i budoucí průvodce nastavením (#207).
 * Míry jsou v CSS px a na konci se převedou na herní jednotky plochy.
 * Čistý TypeScript.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea } from '../../../shared/logic/viewportLayout';
import { busTexts } from '../texts/busTexts';
import type { BusTexts } from '../texts/busTexts';
import { BUS_SETTINGS_ROWS, isAnswerInput } from './busSettings';
import type { AnswerInput, BusSettingsRowKind, MaxNumber } from './busSettings';

export type SettingsRowKind = BusSettingsRowKind;

/** Hodnota volby: rozsah, nebo způsob odpovědi. */
export type SettingsOptionValue = MaxNumber | AnswerInput;

/**
 * Volby řady „Odpověď“ se stejnými symboly jako v Počítání: číselník
 * „123“, psaní kreslená tužka (žádný symbol). Symboly nejsou texty jazyka.
 */
const ANSWER_INPUT_SYMBOLS: Readonly<Record<AnswerInput, readonly string[]>> = {
  keypad: ['123'],
  writing: [],
};

/** Výška řádku symbolů jako násobek písma (víc řádků pod sebou). */
const SYMBOL_LINE_HEIGHT = 1.15;
/** Symboly zaberou nejvýš tuto část šířky a výšky volby. */
const SYMBOLS_FILL = 0.85;
/** Odhad šířky symbolu jako díl velikosti písma. */
const SYMBOL_WIDTH_EM = 0.62;

export type SettingsRowLabels = BusTexts['rowLabels'];

/** Jedna volba; `x` a `y` je její střed. */
export interface SettingsOptionSlot {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly value: SettingsOptionValue;
  /** Symboly ve volbě po řádcích (číslo, „123“, „+ −“…); u psaní prázdné (tužka). */
  readonly symbols: readonly string[];
  /** Písmo symbolů ve volbě, v jedné řadě stejné. */
  readonly fontSize: number;
  /** Strana čtverce kreslené tužky ve volbě psaní. */
  readonly pencilSize: number;
}

/** Popisek řady; `x` a `y` je střed jeho pruhu. */
export interface SettingsRowLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly fontSize: number;
  /** Na středu nad řadou, nebo zarovnaný vpravo před řadou (telefon na šířku). */
  readonly align: 'center' | 'right';
}

export interface SettingsRow {
  readonly kind: SettingsRowKind;
  /** Svislý střed řady. */
  readonly y: number;
  readonly label: SettingsRowLabel;
  readonly options: readonly SettingsOptionSlot[];
}

export interface BusSettingsLayout {
  /** Řady shora dolů: „Do kolika“ a „Odpověď“. */
  readonly rows: readonly SettingsRow[];
  readonly confirm: { readonly x: number; readonly y: number; readonly size: number };
  /** Zaoblení a okraj voleb v herních jednotkách. */
  readonly optionLook: { readonly cornerRadius: number; readonly borderWidth: number };
}

/** Rozměry jednoho rozložení v CSS px. */
interface Sizes {
  readonly optionWidth: number;
  readonly optionHeight: number;
  readonly optionGap: number;
  readonly optionFontSize: number;
  readonly labelFontSize: number;
  readonly labelHeight: number;
  readonly confirmSize: number;
}

/** iPad: řady na středu, popisek nad řadou, ✓ pod řadami. */
const TABLET: Sizes & {
  readonly labelToRow: number;
  readonly rowToLabel: number;
  readonly confirmGap: number;
} = {
  optionWidth: 160,
  optionHeight: 100,
  optionGap: 24,
  optionFontSize: 48,
  labelFontSize: 24,
  labelHeight: 30,
  confirmSize: 120,
  labelToRow: 8,
  rowToLabel: 24,
  confirmGap: 32,
};

/** Telefon na šířku (S-sirka-nast): popisky vlevo, řady za nimi, ✓ vpravo. */
const PHONE_LANDSCAPE: Sizes & {
  readonly labelLeft: number;
  readonly labelWidth: number;
  readonly labelToOptions: number;
  readonly rowStep: number;
  readonly confirmRightMargin: number;
} = {
  // Řady se vejdou pod rohy i na nejnižší telefon: volby 64 px, mezi řadami 8 px.
  optionWidth: 96,
  optionHeight: 64,
  optionGap: 8,
  optionFontSize: 28,
  labelFontSize: 16,
  labelHeight: 20,
  confirmSize: 96,
  labelLeft: 12,
  labelWidth: 88,
  labelToOptions: 12,
  rowStep: 72,
  confirmRightMargin: 24,
};

/** Telefon na výšku (S-vyska-nast): řady pod sebou na středu, ✓ dole u palce. */
const PHONE_PORTRAIT: Sizes & {
  readonly firstRowTop: number;
  readonly rowStep: number;
  readonly labelToRow: number;
  readonly confirmBottomMargin: number;
} = {
  optionWidth: 104,
  optionHeight: 80,
  optionGap: 8,
  optionFontSize: 32,
  labelFontSize: 16,
  labelHeight: 20,
  confirmSize: 104,
  firstRowTop: 114,
  rowStep: 130,
  labelToRow: 6,
  confirmBottomMargin: 16,
};

const OPTION_CORNER_SHARE = 0.18;
const OPTION_BORDER_CSS = 2;
/** Odstup od kraje plochy, když se iPadové rozložení musí zmenšit (CSS px). */
const FIT_MARGIN_CSS = 8;
const CORNER_GAP_CSS = 4;

/** Tužka zabere tuto část výšky volby, nejvýš jako v Počítání (72 px). */
const PENCIL_HEIGHT_SHARE = 0.72;
const MAX_PENCIL_CSS = 72;

const ROW_VALUES = Object.fromEntries(
  BUS_SETTINGS_ROWS.map((row) => [row.kind, row.values]),
) as Readonly<Record<SettingsRowKind, readonly SettingsOptionValue[]>>;
const ROW_ORDER: readonly SettingsRowKind[] = BUS_SETTINGS_ROWS.map((row) => row.kind);

/** Symboly volby po řádcích. */
function symbolsOf(value: SettingsOptionValue): readonly string[] {
  if (isAnswerInput(value)) {
    return ANSWER_INPUT_SYMBOLS[value];
  }
  return [String(value)];
}

/**
 * Písmo symbolů řady: jako v Počítání, ale menší, kde by se nejdelší
 * řádek nebo všechny řádky do volby nevešly; v řadě pro všechny volby stejné.
 */
function rowFontSize(sizes: Sizes, values: readonly SettingsOptionValue[]): number {
  const fits = values.map((value) => {
    const lines = symbolsOf(value);
    if (lines.length === 0) {
      return sizes.optionFontSize;
    }
    const longest = Math.max(...lines.map((line) => line.length));
    return Math.min(
      (sizes.optionWidth * SYMBOLS_FILL) / (longest * SYMBOL_WIDTH_EM),
      (sizes.optionHeight * SYMBOLS_FILL) / (lines.length * SYMBOL_LINE_HEIGHT),
    );
  });
  return Math.min(sizes.optionFontSize, ...fits);
}

/** Plocha v CSS px. */
interface CssArea {
  readonly width: number;
  readonly height: number;
}

function rowWidth(sizes: Sizes, kind: SettingsRowKind): number {
  const count = ROW_VALUES[kind].length;
  return count * sizes.optionWidth + (count - 1) * sizes.optionGap;
}

/** Řada v CSS px: volby od `left` se středem `centerY` a popisek. */
function buildRow(
  kind: SettingsRowKind,
  sizes: Sizes,
  left: number,
  centerY: number,
  label: Omit<SettingsRowLabel, 'fontSize' | 'height'>,
): SettingsRow {
  const values = ROW_VALUES[kind];
  const fontSize = rowFontSize(sizes, values);
  const options = values.map((value, index) => ({
    x: left + index * (sizes.optionWidth + sizes.optionGap) + sizes.optionWidth / 2,
    y: centerY,
    width: sizes.optionWidth,
    height: sizes.optionHeight,
    value,
    symbols: symbolsOf(value),
    fontSize,
    pencilSize: Math.min(MAX_PENCIL_CSS, sizes.optionHeight * PENCIL_HEIGHT_SHARE),
  }));
  return {
    kind,
    y: centerY,
    options,
    label: { ...label, fontSize: sizes.labelFontSize, height: sizes.labelHeight },
  };
}

/** Strana čtverce v horních rozích (domeček, kolečko) v CSS px. */
function cornerSize(area: GameArea): number {
  const { sizes, inset } = gearSizingFor(isPhoneMode(area.mode));
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řady na iPadu bez zmenšení: popisky a volby od 0 shora, na středu kolem x = 0. */
function tabletRows(labels: SettingsRowLabels): SettingsRow[] {
  const sizes = TABLET;
  const rowBlock = sizes.labelHeight + sizes.labelToRow + sizes.optionHeight;
  return ROW_ORDER.map((kind, index) => {
    const blockTop = index * (rowBlock + sizes.rowToLabel);
    const width = rowWidth(sizes, kind);
    return buildRow(kind, sizes, -width / 2, blockTop + rowBlock - sizes.optionHeight / 2, {
      text: labels[kind],
      x: 0,
      y: blockTop + sizes.labelHeight / 2,
      width,
      align: 'center',
    });
  });
}

/** Výška řad na iPadu bez zmenšení (od horní hrany prvního popisku po spodek poslední řady). */
const TABLET_ROWS_HEIGHT =
  ROW_ORDER.length * (TABLET.labelHeight + TABLET.labelToRow + TABLET.optionHeight) +
  (ROW_ORDER.length - 1) * TABLET.rowToLabel;

/** Co je na iPadu pod řadami: mezera a výška v CSS px bez zmenšení, nejmenší šířka obsahu. */
interface TabletBelowRows {
  readonly gap: number;
  readonly height: number;
  readonly width: number;
}

/** Zmenšení a horní hrana obsahu na iPadu, aby se řady a obsah pod nimi vešly na střed. */
function tabletFit(
  css: CssArea,
  below: TabletBelowRows,
): { readonly fit: number; readonly top: number; readonly contentHeight: number } {
  const contentHeight = TABLET_ROWS_HEIGHT + below.gap + below.height;
  const contentWidth = Math.max(below.width, ...ROW_ORDER.map((kind) => rowWidth(TABLET, kind)));
  const fit = Math.min(
    1,
    (css.height - 2 * FIT_MARGIN_CSS) / contentHeight,
    (css.width - 2 * FIT_MARGIN_CSS) / contentWidth,
  );
  return { fit, top: (css.height - contentHeight * fit) / 2, contentHeight };
}

/**
 * iPad a zmenšené zobrazení: obsah na středu plochy. Když se nevejde
 * (malé okno), celý se zmenší, aby zůstal na obrazovce.
 */
function tabletLayout(css: CssArea, labels: SettingsRowLabels): Layout {
  const sizes = TABLET;
  const { fit, top, contentHeight } = tabletFit(css, {
    gap: sizes.confirmGap,
    height: sizes.confirmSize,
    width: 0,
  });
  const confirmY = contentHeight - sizes.confirmSize / 2;
  return scaled(
    {
      rows: tabletRows(labels),
      confirm: { x: 0, y: confirmY, size: sizes.confirmSize },
      cornerRadius: corner(sizes),
    },
    fit,
    css.width / 2,
    top,
  );
}

/** Řady na iPadu s jiným obsahem pod nimi (průvodce nastavením #207). */
export interface TabletRowsLayout {
  /** Řady v herních jednotkách. */
  readonly rows: readonly SettingsRow[];
  readonly optionLook: BusSettingsLayout['optionLook'];
  /** Zmenšení obsahu proti iPadu (1 = beze změny). */
  readonly fit: number;
  /** Horní hrana obsahu pod řadami v CSS px plochy (už i s mezerou). */
  readonly belowTopCss: number;
}

/**
 * Řady na iPadu (a ve zmenšeném zobrazení) stejné jako v nastavení, jen
 * místo ✓ je pod nimi obsah s mezerou `gap`, výškou `height` a šířkou
 * aspoň `width` (CSS px bez zmenšení). Celek je na středu plochy
 * a zmenší se, když se nevejde.
 */
export function layoutBusTabletRows(
  area: GameArea,
  below: TabletBelowRows,
  labels: SettingsRowLabels = busTexts().rowLabels,
): TabletRowsLayout {
  const css: CssArea = { width: area.width * area.scale, height: area.height * area.scale };
  const { fit, top } = tabletFit(css, below);
  const layout = scaled(
    {
      rows: tabletRows(labels),
      confirm: { x: 0, y: 0, size: 0 },
      cornerRadius: corner(TABLET),
    },
    fit,
    css.width / 2,
    top,
  );
  const inUnits = scaled(layout, 1 / area.scale, 0, 0);
  return {
    rows: inUnits.rows,
    optionLook: {
      cornerRadius: inUnits.cornerRadius,
      borderWidth: OPTION_BORDER_CSS / area.scale,
    },
    fit,
    belowTopCss: top + (TABLET_ROWS_HEIGHT + below.gap) * fit,
  };
}

/** Telefon na šířku: řady svisle na středu pod rohy, ✓ vpravo na středu. */
function phoneLandscapeLayout(css: CssArea, labels: SettingsRowLabels, corners: number): Layout {
  const sizes = PHONE_LANDSCAPE;
  const rowsHeight = (ROW_ORDER.length - 1) * sizes.rowStep + sizes.optionHeight;
  const top = Math.max((css.height - rowsHeight) / 2, Math.min(corners, css.height - rowsHeight));
  const optionsLeft = sizes.labelLeft + sizes.labelWidth + sizes.labelToOptions;
  const rows = ROW_ORDER.map((kind, index) => {
    const centerY = top + index * sizes.rowStep + sizes.optionHeight / 2;
    return buildRow(kind, sizes, optionsLeft, centerY, {
      text: labels[kind],
      x: sizes.labelLeft + sizes.labelWidth / 2,
      y: centerY,
      width: sizes.labelWidth,
      align: 'right',
    });
  });
  const confirm = {
    x: css.width - sizes.confirmRightMargin - sizes.confirmSize / 2,
    y: css.height / 2,
    size: sizes.confirmSize,
  };
  return { rows, confirm, cornerRadius: corner(sizes) };
}

/** Telefon na výšku: řady pod sebou na středu, popisek nad řadou, ✓ dole na středu. */
function phonePortraitLayout(css: CssArea, labels: SettingsRowLabels): Layout {
  const sizes = PHONE_PORTRAIT;
  const centerX = css.width / 2;
  const rows = ROW_ORDER.map((kind, index) => {
    const rowTop = sizes.firstRowTop + index * sizes.rowStep;
    const width = rowWidth(sizes, kind);
    return buildRow(kind, sizes, centerX - width / 2, rowTop + sizes.optionHeight / 2, {
      text: labels[kind],
      x: centerX,
      y: rowTop - sizes.labelToRow - sizes.labelHeight / 2,
      width,
      align: 'center',
    });
  });
  const confirm = {
    x: centerX,
    y: css.height - sizes.confirmBottomMargin - sizes.confirmSize / 2,
    size: sizes.confirmSize,
  };
  return { rows, confirm, cornerRadius: corner(sizes) };
}

/** Rozložení v CSS px, než se převede na herní jednotky. */
interface Layout {
  readonly rows: readonly SettingsRow[];
  readonly confirm: BusSettingsLayout['confirm'];
  readonly cornerRadius: number;
}

function corner(sizes: Sizes): number {
  return sizes.optionHeight * OPTION_CORNER_SHARE;
}

/** Zvětší rozložení `factor`krát a posune ho o `dx`, `dy` (všechno v CSS px). */
function scaled(layout: Layout, factor: number, dx: number, dy: number): Layout {
  const x = (value: number): number => dx + value * factor;
  const y = (value: number): number => dy + value * factor;
  return {
    rows: layout.rows.map((row) => ({
      kind: row.kind,
      y: y(row.y),
      label: {
        ...row.label,
        x: x(row.label.x),
        y: y(row.label.y),
        width: row.label.width * factor,
        height: row.label.height * factor,
        fontSize: row.label.fontSize * factor,
      },
      options: row.options.map((option) => ({
        ...option,
        x: x(option.x),
        y: y(option.y),
        width: option.width * factor,
        height: option.height * factor,
        fontSize: option.fontSize * factor,
        pencilSize: option.pencilSize * factor,
      })),
    })),
    confirm: { x: x(layout.confirm.x), y: y(layout.confirm.y), size: layout.confirm.size * factor },
    cornerRadius: layout.cornerRadius * factor,
  };
}

/**
 * Nastavení pro herní plochu `area`. Popisky řad jsou z textů aktuálního
 * jazyka; test je dává pro každý jazyk zvlášť.
 */
export function layoutBusSettings(
  area: GameArea,
  labels: SettingsRowLabels = busTexts().rowLabels,
): BusSettingsLayout {
  const unit = 1 / area.scale;
  const css: CssArea = { width: area.width * area.scale, height: area.height * area.scale };
  let layout: Layout;
  if (area.mode === 'phoneLandscape') {
    layout = phoneLandscapeLayout(css, labels, cornerSize(area));
  } else if (area.mode === 'phonePortrait') {
    layout = phonePortraitLayout(css, labels);
  } else {
    layout = tabletLayout(css, labels);
  }
  const inUnits = scaled(layout, unit, 0, 0);
  return {
    rows: inUnits.rows,
    confirm: inUnits.confirm,
    optionLook: { cornerRadius: inUnits.cornerRadius, borderWidth: OPTION_BORDER_CSS * unit },
  };
}
