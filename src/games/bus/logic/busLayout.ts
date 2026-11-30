/**
 * Rozložení obrazovky Autobusu (#202 AC7, #205, #206) podle herní plochy
 * a nastavení. Nahoře řada hvězdiček mezi domečkem a rohem kolečka, pod ní
 * scéna s autobusem a zastávkou a číselník 0 až 10 (do 20: 0 až 20), nebo
 * podle nastavení dvě okénka na psaní se smazáním a ✓ (#206 AC4). Příklad
 * se neukazuje (#205 AC1), scéna dostane jeho místo:
 *
 * - iPad (a zmenšené zobrazení): scéna přes celou šířku a dole číselník
 *   v jedné řadě (do 20 ve dvou: 0–10 a 11–20), nebo smazání, okénka a ✓
 *   v řadě,
 * - telefon na šířku: vlevo scéna, vpravo číselník 4 × 3 pod rohem kolečka
 *   (do 20 po 6 nebo 7 v řadě podle výšky), nebo okénka a vedle nich
 *   smazání nad ✓,
 * - telefon na výšku: hvězdičky ve 2 řadách po 5, scéna s autobusem přes
 *   celou šířku a dole u palce číselník (3 sloupce, na nízkých telefonech 4,
 *   do 20 jako v Počítání 5 × 5), nebo okénka vedle sebe a pod nimi
 *   smazání vlevo a ✓ vpravo.
 *
 * Do 20 je autobus patrový (`busStage.ts`), čísla zastávky a počet lidí
 * jsou nad horním patrem.
 *
 * Nad autobusem je ve scéně místo pro čísla zastávky nad dveřmi („−3“,
 * „+2“, u smíšené zastávky obě vedle sebe, #209) a pro bílý štítek
 * s počtem lidí v autobuse (#210, nahrazuje zelenou odpověď z #205 AC5)
 * v řádku nad nimi a vlevo; čísla zastávky i počet jsou vidět zároveň,
 * nepřekrývají se a netvoří jeden příklad. Všechno je nad okny
 * s cestujícími, aby nezakrylo nikoho, koho dítě počítá.
 *
 * Míry se počítají z CSS px okna, aby tlačítka měla aspoň 64 px na každém
 * zařízení (výjimka z 2026-11-30: číselník 0–20 na nejmenších telefonech,
 * `smallerBigKeys`) a mezi ťukacími plochami bylo aspoň 8 px. Zmenšené zobrazení
 * (okno mimo telefon i iPad) má rozložení iPadu v ploše 1024 × 768
 * zmenšené celé, jako ostatní hry. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { DEFAULT_BUS_SETTINGS } from './busSettings';
import type { BusSettings } from './busSettings';
import { CALLOUT_STYLE } from './theme';
import { keepStopSignClear, layoutStage, stopSignBox } from './busStage';
import type { Point, Rect, StageLayout, WaitingPlace } from './busStage';

export type { Point, Rect } from './busStage';

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const BUS_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
export const MIN_TOUCH_CSS = 64;

/**
 * Jak je číselník rozložený: řady na středu (iPad), nebo mřížka (telefon);
 * při psaní prstem číselník není.
 */
export type KeypadShape = 'row' | 'grid' | 'none';

/** Kde je ovládání: pod scénou, nebo vpravo vedle ní. */
export type ControlsPlace = 'below' | 'beside';

/**
 * Psaní prstem (#206 AC4): okénko desítek (vlevo) a jednotek (vpravo),
 * smazání a ✓ jako v Počítání.
 */
export interface WritingLayout {
  readonly boxes: readonly [Rect, Rect];
  readonly clear: Rect;
  readonly confirm: Rect;
}

export interface KeyLayout {
  readonly value: number;
  readonly rect: Rect;
}

export interface BusScreenLayout {
  readonly keypadShape: KeypadShape;
  /** Číselník nebo okénka pod scénou (iPad, telefon na výšku), nebo vpravo vedle ní. */
  readonly controlsPlace: ControlsPlace;
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Scéna s ulicí, zastávkou a autobusem. */
  readonly stage: StageLayout;
  /** Kde jsou nad dveřmi čísla zastávky „−N“ a „+N“ (#209). */
  readonly change: ChangeSlots;
  /**
   * Bílý štítek s počtem lidí v autobuse (#210): při zastavení počet, se
   * kterým autobus přijel, po správné odpovědi nový počet (odtud letí
   * hvězdička). `box` je celý štítek.
   */
  readonly count: TextArea;
  /** Tlačítka 0 až 10 (do 20: 0 až 20); při psaní prázdné. */
  readonly keys: readonly KeyLayout[];
  /** Okénka na psaní se smazáním a ✓; s číselníkem `null`. */
  readonly writing: WritingLayout | null;
  readonly keyFontSize: number;
  readonly keyCornerRadius: number;
  /** Herní jednotky na 1 CSS px: tloušťka čar, konfety, zatřesení. */
  readonly unitsPerCssPx: number;
}

/** Mezera mezi rohovým tlačítkem a hrou v CSS px. */
const CORNER_GAP_CSS = 4;
const STARS_PER_ROW_LANDSCAPE = 10;
const STARS_PER_ROW_PORTRAIT = 5;
const STAR_SLOT_FILL = 0.78;
const MAX_STAR_CSS = 48;

/** Plocha s jedním krátkým textem (symbol nebo číslo) a jeho písmem. */
export interface TextArea {
  readonly box: Rect;
  readonly fontSize: number;
}

/**
 * Místa pro čísla zastávky nad dveřmi (#209): jedno číslo, když lidé jen
 * vystupují nebo jen nastupují, a dvě vedle sebe u smíšené zastávky
 * („−2  +3“, vlevo vystoupili, vpravo nastoupili). Všechna mají stejné písmo.
 */
export interface ChangeSlots {
  readonly single: Rect;
  readonly pair: readonly [Rect, Rect];
  readonly fontSize: number;
}

/** Šířka znaku jako díl písma (odhad z #65). */
const CHARACTER_EM = 0.6;
/** Nejdelší číslo nad autobusem má 2 znaky („−5“, „+5“, „10“, „20“). */
const CALLOUT_CHARACTERS = 2;
/**
 * Štítek s počtem lidí (#210): tmavé číslice v bílém štítku nepotřebují
 * obrys, štítek je vysoký 1,2 písma a široký jako dva znaky a okraj
 * 0,15 písma z každé strany.
 */
const COUNT_LINE = 1.2;
const COUNT_PADDING_EM = 0.3;
const COUNT_WIDTH_EM = CHARACTER_EM * CALLOUT_CHARACTERS + COUNT_PADDING_EM;
/**
 * Výška řádku jako násobek písma: řádek 1,2 a bílý obrys (díl písma
 * `CALLOUT_STYLE.outlineShare` z obou stran), aby symbol i s obrysem
 * zůstal ve své ploše.
 */
const CALLOUT_LINE = 1.2 + CALLOUT_STYLE.outlineShare;
/** Mezera mezi „−N“ a „+N“ u smíšené zastávky jako počet znaků. */
const PAIR_GAP_CHARACTERS = 1;
/** Nejmenší odstup čísel od okraje scény v CSS px. */
const CALLOUT_INSET_CSS = 4;
/** Nejmenší mezera mezi čísly zastávky a štítkem s počtem lidí v CSS px. */
const CALLOUT_GAP_CSS = 8;
/** Číslo v tlačítku jako díl výšky tlačítka. */
const KEY_LABEL_SHARE = 0.56;
const KEY_CORNER_SHARE = 0.22;
const GRID_COLUMNS = 4;

/** Míry v CSS px podle zařízení. */
interface Sizes {
  readonly margin: number;
  readonly maxKey: number;
  readonly keyGap: number;
  /** Mezera mezi scénou a číselníkem. */
  readonly gap: number;
  /** Nejvýš takové písmo mají „−N“ a „+N“ (CSS px). */
  readonly maxChangeFont: number;
  /** Aspoň takové písmo mají „−N“ a „+N“, když je počet lidí v řádku nad nimi (CSS px). */
  readonly minChangeFont: number;
  /** Nejvýš takové písmo má počet lidí ve štítku (CSS px). */
  readonly maxCountFont: number;
}

const TABLET: Sizes = {
  margin: 24,
  maxKey: 96,
  keyGap: 12,
  gap: 16,
  maxChangeFont: 80,
  minChangeFont: 48,
  // Štítek s počtem nejvýš jako „−N +N“, aby nepřebíjel scénu (#210).
  maxCountFont: 80,
};
const PHONE_LANDSCAPE: Sizes = {
  margin: 8,
  maxKey: 72,
  keyGap: 8,
  gap: 8,
  maxChangeFont: 56,
  minChangeFont: 28,
  maxCountFont: 88,
};
const PHONE_PORTRAIT: Sizes = {
  margin: 8,
  maxKey: 88,
  keyGap: 12,
  gap: 12,
  maxChangeFont: 64,
  minChangeFont: 28,
  maxCountFont: 96,
};

/** Scéna na výšku nejvýš takhle vysoká proti šířce; zbytek místa se rozdělí kolem. */
const PORTRAIT_STAGE_MAX_ASPECT = 0.75;
/** Číselník na výšku má 3 sloupce, jen když zbude scéna aspoň takhle vysoká proti šířce. */
const PORTRAIT_STAGE_MIN_ASPECT = 0.55;
const PORTRAIT_ROOMY_COLUMNS = 3;
/** Do 20 má číselník na výšku 5 sloupců jako v Počítání (5 × 5, #56). */
const PORTRAIT_BIG_COLUMNS = 5;
/** Nejmenší mezera mezi tlačítky (CSS px). */
const MIN_KEY_GAP_CSS = 8;
/** Číselník 0–20 vpravo vedle scény na nízkém iPadu (#206): tlačítka nejvýš 70 px. */
const BIG_BESIDE_MAX_KEY_CSS = 70;

/** Strana čtverce v horních rozích (domeček, kolečko) i s mezerou, v CSS px. */
function cornerSizeCss(phone: boolean): number {
  const { sizes, inset } = gearSizingFor(phone);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řada hvězdiček mezi rohy; na výšku 2 řady po 5. */
function starRow(width: number, unit: number, corner: number, portrait: boolean) {
  const available = width - 2 * corner;
  const perRow = portrait ? STARS_PER_ROW_PORTRAIT : STARS_PER_ROW_LANDSCAPE;
  const rows = portrait ? 2 : 1;
  const slot = available / perRow;
  const rowHeight = corner / rows;
  const starSize = Math.min(slot * STAR_SLOT_FILL, rowHeight * STAR_SLOT_FILL, MAX_STAR_CSS * unit);
  const stars: Point[] = [];
  for (let index = 0; index < STARS_PER_ROW_LANDSCAPE; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    stars.push({ x: corner + (column + 0.5) * slot, y: (row + 0.5) * rowHeight });
  }
  return { stars, starSize, detailScale: unit };
}

/**
 * Strana tlačítka: chtěná, v malé ploše menší, nikdy pod `minCss` (64 px,
 * jen u výjimky z 2026-11-30 méně); nahoru na celé jednotky.
 */
function keySize(wanted: number, fits: number, unit: number, minCss = MIN_TOUCH_CSS): number {
  return Math.ceil(Math.max(minCss * unit, Math.min(wanted, fits)));
}

/** Kolik je v řadě na iPadu: 0 až 10 v jedné řadě, do 20 navíc 11 až 20 pod nimi. */
const TABLET_ROW_LENGTH = 11;

/**
 * Tlačítka 0 až `count − 1` v řadách po 11 na středu `centerX`, horní
 * hranou v `top`.
 */
function keyRows(
  count: number,
  size: number,
  gap: number,
  centerX: number,
  top: number,
): KeyLayout[] {
  return Array.from({ length: count }, (_, value) => {
    const row = Math.floor(value / TABLET_ROW_LENGTH);
    const column = value % TABLET_ROW_LENGTH;
    const inRow = Math.min(TABLET_ROW_LENGTH, count - row * TABLET_ROW_LENGTH);
    const left = centerX - (inRow * size + (inRow - 1) * gap) / 2;
    return {
      value,
      rect: {
        left: left + column * (size + gap),
        top: top + row * (size + gap),
        width: size,
        height: size,
      },
    };
  });
}

/**
 * Tlačítka 0 až `count − 1` v mřížce `columns` sloupců zleva shora;
 * poslední neúplná řada na středu.
 */
function keyGrid(
  count: number,
  size: number,
  gap: number,
  left: number,
  top: number,
  columns = GRID_COLUMNS,
): KeyLayout[] {
  const fullWidth = columns * size + (columns - 1) * gap;
  return Array.from({ length: count }, (_, value) => {
    const row = Math.floor(value / columns);
    const column = value % columns;
    const inRow = Math.min(columns, count - row * columns);
    const rowWidth = inRow * size + (inRow - 1) * gap;
    const rowLeft = left + (fullWidth - rowWidth) / 2;
    return {
      value,
      rect: {
        left: rowLeft + column * (size + gap),
        top: top + row * (size + gap),
        width: size,
        height: size,
      },
    };
  });
}

function gridWidth(size: number, gap: number, columns = GRID_COLUMNS): number {
  return columns * size + (columns - 1) * gap;
}

function gridHeight(count: number, size: number, gap: number, columns = GRID_COLUMNS): number {
  const rows = Math.ceil(count / columns);
  return rows * size + (rows - 1) * gap;
}

interface Common {
  readonly width: number;
  readonly height: number;
  readonly unit: number;
  readonly corner: number;
  readonly sizes: Sizes;
  /** Kolik je tlačítek číselníku (0 až rozsah). */
  readonly keyCount: number;
  readonly writing: boolean;
}

/** Rozložení ovládání: kde je scéna a číselník, nebo okénka na psaní. */
interface Controls {
  readonly keypadShape: KeypadShape;
  /** Ovládání pod scénou, nebo vedle ní vpravo. */
  readonly controlsPlace: ControlsPlace;
  readonly scene: Rect;
  readonly keys: KeyLayout[];
  readonly writing: WritingLayout | null;
  /** Strana tlačítka číselníku (písmo a zaoblení). */
  readonly key: number;
}

/** Okénko na psaní na iPadu a telefonu nejvýš a nejméně (CSS px); v Počítání 280 a 150. */
const TABLET_WRITING_BOX_CSS = 200;
const PHONE_WRITING_BOX_CSS = 180;
const MIN_WRITING_BOX_CSS = 150;
/** Na telefonu na šířku zůstane scéně s okénky na psaní aspoň tato část šířky. */
const LANDSCAPE_SCENE_SHARE = 0.45;
/** Okénko na iPadu zabere nejvýš tuto část výšky okna. */
const TABLET_WRITING_BOX_HEIGHT_SHARE = 0.24;
/** Mezera mezi okénky a mezi okénky a tlačítky (CSS px). */
const WRITING_GAP_CSS = 12;
/** Smazání a ✓ u okének (CSS px): na iPadu jako tlačítka číselníku, na telefonu na výšku 72, na šířku 64. */
const PHONE_WRITING_BUTTON_CSS = 72;

function square(left: number, top: number, size: number): Rect {
  return { left, top, width: size, height: size };
}

/** Okénka vedle sebe a vedle nich vlevo smazání a vpravo ✓, vše na středu `centerX`. */
function writingInRow(
  box: number,
  button: number,
  gap: number,
  centerX: number,
  top: number,
): WritingLayout {
  const width = 2 * box + 2 * button + 3 * gap;
  const left = centerX - width / 2;
  const buttonTop = top + (box - button) / 2;
  const boxesLeft = left + button + gap;
  return {
    boxes: [square(boxesLeft, top, box), square(boxesLeft + box + gap, top, box)],
    clear: square(left, buttonTop, button),
    confirm: square(boxesLeft + 2 * box + 2 * gap, buttonTop, button),
  };
}

/** iPad: scéna přes šířku a dole číselník v řadách po 11, nebo okénka na psaní v řadě. */
function tabletLayout({ width, height, unit, corner, sizes, keyCount, writing }: Common): Controls {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const inRow = Math.min(keyCount, TABLET_ROW_LENGTH);
  const rows = Math.ceil(keyCount / TABLET_ROW_LENGTH);
  const key = keySize(
    sizes.maxKey * unit,
    (width - 2 * margin - (inRow - 1) * keyGap) / inRow,
    unit,
  );
  if (writing) {
    // V nízkém okně menší okénka (nejméně 150 px), aby zbylo místo na scénu.
    const box =
      Math.min(
        TABLET_WRITING_BOX_CSS,
        Math.max(MIN_WRITING_BOX_CSS, (height / unit) * TABLET_WRITING_BOX_HEIGHT_SHARE),
      ) * unit;
    const top = height - margin - box;
    return {
      keypadShape: 'none',
      controlsPlace: 'below',
      scene: { left: margin, top: corner, width: width - 2 * margin, height: top - gap - corner },
      keys: [],
      writing: writingInRow(box, key, WRITING_GAP_CSS * unit, width / 2, top),
      key,
    };
  }
  const keysTop = height - margin - (rows * key + (rows - 1) * keyGap);
  const scene = {
    left: margin,
    top: corner,
    width: width - 2 * margin,
    height: keysTop - gap - corner,
  };
  return {
    keypadShape: 'row',
    controlsPlace: 'below',
    scene,
    keys: keyRows(keyCount, key, keyGap, width / 2, keysTop),
    writing: null,
    key,
  };
}

/**
 * Kolik sloupců má číselník vpravo vedle scény: do 10 čtyři, do 20 co
 * nejméně, aby byl číselník co nejužší (a autobus co největší) a řady
 * 64px tlačítek se vešly pod roh kolečka.
 */
function besideColumns(
  keyCount: number,
  room: number,
  unit: number,
  keyGap: number,
  keyCss: number,
): number {
  if (keyCount <= 11) {
    return GRID_COLUMNS;
  }
  const rowsThatFit = Math.max(1, Math.floor((room + keyGap) / (keyCss * unit + keyGap)));
  return Math.ceil(keyCount / rowsThatFit);
}

/**
 * Telefon na šířku (a nízký iPad do 20, #206): vlevo scéna, vpravo pod
 * rohem kolečka číselník (4 × 3, do 20 v co nejméně sloupcích), nebo okénka
 * na psaní a vedle nich smazání nad ✓. Do 20 mají tlačítka na telefonu
 * přesně 64 px s mezerou 8 px (ve výjimce z 2026-11-30 `bigKeyCss`), na
 * nízkém iPadu nejvýš `BIG_BESIDE_MAX_KEY_CSS`.
 */
function phoneLandscapeLayout(common: Common, bigKeyCss = MIN_TOUCH_CSS): Controls {
  const { width, height, unit, corner, sizes, keyCount } = common;
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const big = keyCount > 11;
  const phone = sizes === PHONE_LANDSCAPE;
  const keyGap = (big && phone ? MIN_KEY_GAP_CSS : sizes.keyGap) * unit;
  const room = height - corner - margin;
  if (common.writing) {
    return phoneLandscapeWriting(common);
  }
  const minKey = big && phone ? bigKeyCss : MIN_TOUCH_CSS;
  const columns = besideColumns(keyCount, room, unit, keyGap, minKey);
  const rows = Math.ceil(keyCount / columns);
  const maxKey = big ? (phone ? minKey : BIG_BESIDE_MAX_KEY_CSS) : sizes.maxKey;
  const key = keySize(maxKey * unit, (room - (rows - 1) * keyGap) / rows, unit, minKey);
  const keysWidth = gridWidth(key, keyGap, columns);
  const keysLeft = width - margin - keysWidth;
  const keysTop = Math.max(corner, height - margin - gridHeight(keyCount, key, keyGap, columns));
  // Ve výjimce z 2026-11-30 stačí mezi scénou a číselníkem 8 px, aby
  // tlačítka zůstala co největší.
  const sceneGap = minKey < MIN_TOUCH_CSS ? gap : 2 * gap;
  const scene = {
    left: margin,
    top: corner,
    width: keysLeft - sceneGap - margin,
    height: height - margin - corner,
  };
  return {
    keypadShape: 'grid',
    controlsPlace: 'beside',
    scene,
    keys: keyGrid(keyCount, key, keyGap, keysLeft, keysTop, columns),
    writing: null,
    key,
  };
}

/** Telefon na šířku s psaním: okénka vpravo dole, vedle nich vpravo smazání nahoře a ✓ dole. */
function phoneLandscapeWriting({ width, height, unit, corner, sizes }: Common): Controls {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const writingGap = WRITING_GAP_CSS * unit;
  const button = MIN_TOUCH_CSS * unit;
  const room = height - corner - margin;
  // Okénka zaberou nejvýš asi polovinu šířky, aby autobus zůstal dost velký.
  const besideScene =
    (width * (1 - LANDSCAPE_SCENE_SHARE) - 2 * margin - gap - button - 2 * writingGap) / 2;
  const box = Math.max(
    MIN_WRITING_BOX_CSS * unit,
    Math.min(PHONE_WRITING_BOX_CSS * unit, room, besideScene),
  );
  const top = height - margin - box;
  const buttonsLeft = width - margin - button;
  const boxesLeft = buttonsLeft - writingGap - (2 * box + writingGap);
  return {
    keypadShape: 'none',
    controlsPlace: 'beside',
    scene: {
      left: margin,
      top: corner,
      width: boxesLeft - gap - margin,
      height: height - margin - corner,
    },
    keys: [],
    writing: {
      boxes: [square(boxesLeft, top, box), square(boxesLeft + box + writingGap, top, box)],
      clear: square(buttonsLeft, top, button),
      confirm: square(buttonsLeft, top + box - button, button),
    },
    key: button,
  };
}

/**
 * Telefon na výšku: scéna a dole u palce číselník. Na
 * vyšších telefonech má číselník 3 sloupce s většími tlačítky, když nad ním
 * zbude místo na scénu aspoň `PORTRAIT_STAGE_MIN_ASPECT` šířky; jinak 4
 * sloupce.
 */
function phonePortraitLayout(common: Common): Controls {
  if (common.writing) {
    return phonePortraitWriting(common);
  }
  if (common.keyCount > 11) {
    return phonePortraitWithColumns(common, PORTRAIT_BIG_COLUMNS);
  }
  const roomy = phonePortraitWithColumns(common, PORTRAIT_ROOMY_COLUMNS);
  const columnWidth = common.width - 2 * common.sizes.margin * common.unit;
  return roomy.scene.height >= columnWidth * PORTRAIT_STAGE_MIN_ASPECT
    ? roomy
    : phonePortraitWithColumns(common, GRID_COLUMNS);
}

/**
 * Scéna nad ovládáním od `controlsTop` dolů: na středu volného místa,
 * nejvýš 3 : 4. Patrový autobus do 20 (#206) dostane celé volné místo, aby
 * nad ním byl počet lidí velký aspoň jako číslice v číselníku.
 */
function portraitScene(
  { width, unit, corner, sizes, keyCount }: Common,
  controlsTop: number,
): Rect {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const columnWidth = width - 2 * margin;
  const stageRoom = controlsTop - gap - corner;
  const maxHeight = keyCount > 11 ? stageRoom : columnWidth * PORTRAIT_STAGE_MAX_ASPECT;
  const stageHeight = Math.min(stageRoom, maxHeight);
  return {
    left: margin,
    top: corner + (stageRoom - stageHeight) / 2,
    width: columnWidth,
    height: stageHeight,
  };
}

function phonePortraitWithColumns(
  common: Common,
  columns: number,
  maxKeyCss: number = common.sizes.maxKey,
  minKeyCss: number = MIN_TOUCH_CSS,
): Controls {
  const { width, height, unit, sizes, keyCount } = common;
  const margin = sizes.margin * unit;
  // Do 20 je v řadě 5 tlačítek, mezi nimi stačí 8 px.
  const keyGap = (keyCount > 11 ? MIN_KEY_GAP_CSS : sizes.keyGap) * unit;
  const columnWidth = width - 2 * margin;
  const key = keySize(
    maxKeyCss * unit,
    (columnWidth - (columns - 1) * keyGap) / columns,
    unit,
    minKeyCss,
  );
  const keysTop = height - margin - gridHeight(keyCount, key, keyGap, columns);
  return {
    keypadShape: 'grid',
    controlsPlace: 'below',
    scene: portraitScene(common, keysTop),
    keys: keyGrid(
      keyCount,
      key,
      keyGap,
      (width - gridWidth(key, keyGap, columns)) / 2,
      keysTop,
      columns,
    ),
    writing: null,
    key,
  };
}

/** Telefon na výšku s psaním: okénka vedle sebe a pod nimi smazání vlevo a ✓ vpravo. */
function phonePortraitWriting(common: Common): Controls {
  const { width, height, unit, sizes } = common;
  const margin = sizes.margin * unit;
  const writingGap = WRITING_GAP_CSS * unit;
  const button = PHONE_WRITING_BUTTON_CSS * unit;
  const box = Math.min(PHONE_WRITING_BOX_CSS * unit, (width - 2 * margin - writingGap) / 2);
  const left = (width - (2 * box + writingGap)) / 2;
  const buttonsTop = height - margin - button;
  const top = buttonsTop - writingGap - box;
  return {
    keypadShape: 'none',
    controlsPlace: 'below',
    scene: portraitScene(common, top),
    keys: [],
    writing: {
      boxes: [square(left, top, box), square(left + box + writingGap, top, box)],
      clear: square(left, buttonsTop, button),
      confirm: square(left + 2 * box + writingGap - button, buttonsTop, button),
    },
    key: button,
  };
}

/**
 * Herní jednotky na CSS px: na telefonu a iPadu přes celé okno podle
 * plochy, ve zmenšeném zobrazení 1 (rozložení iPadu v ploše 1024 × 768).
 */
function unitsPerCss(area: GameArea): number {
  return area.mode === 'scaled' ? 1 : 1 / area.scale;
}

/** Rozložení obrazovky pro herní plochu `area` a nastavení `settings` (#206). */
export function layoutBusScreen(
  area: GameArea,
  settings: BusSettings = DEFAULT_BUS_SETTINGS,
): BusScreenLayout {
  const unit = unitsPerCss(area);
  const phone = isPhoneMode(area.mode);
  const portrait = area.mode === 'phonePortrait';
  const sizes = portrait ? PHONE_PORTRAIT : phone ? PHONE_LANDSCAPE : TABLET;
  // Domeček a kolečko jsou stránky, v CSS px okna i ve zmenšeném zobrazení.
  const corner = cornerSizeCss(phone) / area.scale;
  const common: Common = {
    width: area.width,
    height: area.height,
    unit,
    corner,
    sizes,
    keyCount: settings.maxNumber + 1,
    writing: settings.answerInput === 'writing',
  };
  const decks = settings.maxNumber > 10 ? 2 : 1;
  const bigKeypad = decks === 2 && !common.writing;
  if (portrait) {
    const layout = finishLayout(area, common, phonePortraitLayout(common), decks);
    if (!bigKeypad) {
      return layout;
    }
    return smallerBigKeys(area, common, layout, (key) =>
      phonePortraitWithColumns(common, PORTRAIT_BIG_COLUMNS, key, Math.min(key, MIN_TOUCH_CSS)),
    );
  }
  if (phone) {
    const layout = finishLayout(area, common, phoneLandscapeLayout(common), decks);
    return bigKeypad
      ? smallerBigKeys(area, common, layout, (key) => phoneLandscapeLayout(common, key))
      : layout;
  }
  const below = finishLayout(area, common, tabletLayout(common), decks);
  if (decks === 1) {
    return below;
  }
  if (windowHeightCss(below, area) >= MIN_TABLET_WINDOW_CSS) {
    return below;
  }
  // Patrový autobus na nízkém iPadu (#206): okna by byla menší než na iPadu
  // obvykle, proto ovládání vpravo vedle scény jako na telefonu na šířku,
  // když je tak autobus větší.
  const beside = finishLayout(area, common, phoneLandscapeLayout(common), decks);
  return beside.stage.bus.width > below.stage.bus.width ? beside : below;
}

/**
 * Nejmenší tlačítko číselníku 0–20 na nejmenších telefonech (CSS px),
 * výjimka z 64 px z rozhodnutí 2026-11-30 (#206), jako 48 px u teček (#54).
 */
export const MIN_BIG_KEY_EXCEPTION_CSS = 48;

/** Nejmenší odznak nápovědy (CSS px), jako v `busStage.ts`. */
const MIN_BADGE_CSS = 22;

/**
 * Patrový autobus s číselníkem 0–20 na telefonu (#206): když jsou okna
 * s cestujícími menší než 34 px nebo odznaky menší než 22 px, tlačítka se
 * zmenšují po 1 px (na výšku nejdřív k 64 px), dokud míry nesplní; pod 64 px
 * jen podle výjimky z 2026-11-30 a nejméně na `MIN_BIG_KEY_EXCEPTION_CSS`.
 * Zůstanou co největší, jinde mají tlačítka dál aspoň 64 px.
 */
function smallerBigKeys(
  area: GameArea,
  common: Common,
  layout: BusScreenLayout,
  controlsFor: (keyCss: number) => Controls,
): BusScreenLayout {
  const unit = unitsPerCss(area);
  let best = layout;
  for (
    let key = Math.floor((layout.keys[0]?.rect.width ?? 0) / unit) - 1;
    key >= MIN_BIG_KEY_EXCEPTION_CSS && !passengersBigEnough(best, area);
    key -= 1
  ) {
    best = finishLayout(area, common, controlsFor(key), 2);
  }
  return best;
}

/** Jsou okna s cestujícími aspoň 34 px a odznaky nápovědy aspoň 22 px? */
function passengersBigEnough(layout: BusScreenLayout, area: GameArea): boolean {
  const badgeCss = layout.stage.badgeSize / unitsPerCss(area);
  return windowHeightCss(layout, area) >= MIN_PHONE_WINDOW_CSS && badgeCss >= MIN_BADGE_CSS - 0.01;
}

/** Nejmenší výška okna s cestujícími na telefonu (CSS px), jako u malého autobusu. */
const MIN_PHONE_WINDOW_CSS = 34;

/** Nejmenší výška okna s cestujícími na iPadu (CSS px), jako u malého autobusu. */
const MIN_TABLET_WINDOW_CSS = 40;

/** Výška okna s cestujícími v CSS px. */
function windowHeightCss(layout: BusScreenLayout, area: GameArea): number {
  return (layout.stage.windows[0]?.height ?? 0) / unitsPerCss(area);
}

/** Dokončí rozložení: scéna s autobusem, čísla nad ním a hvězdičky. */
function finishLayout(
  area: GameArea,
  common: Common,
  screen: Controls,
  decks: 1 | 2,
): BusScreenLayout {
  const { unit, sizes, corner } = common;
  const portrait = area.mode === 'phonePortrait';
  const beside = screen.controlsPlace === 'beside';
  const keyFontCss = (screen.key / unit) * KEY_LABEL_SHARE;
  // Počet lidí je aspoň tak velký jako číslice v číselníku (na iPadu
  // větší, do 20 i na telefonu na výšku).
  const countOverKeys =
    area.mode === 'tablet' ||
    area.mode === 'scaled' ||
    (portrait && decks === 2 && screen.keys.length > 0);
  const minCountFont =
    (countOverKeys ? Math.max(sizes.minChangeFont, keyFontCss + 1) : sizes.minChangeFont) * unit;
  const plainStage = stageWithHeadroom(
    screen.scene,
    beside ? 'inFront' : isPhoneMode(area.mode) ? 'inFront' : 'beside',
    beside,
    sizes,
    unit,
    decks,
    minCountFont,
  );
  const callouts = calloutsAbove(plainStage, sizes, unit, minCountFont);
  // Značka zastávky v ulici nesmí být pod čísly zastávky ani pod počtem lidí.
  const stage = keepStopSignClear(
    plainStage,
    [callouts.change.single, ...callouts.change.pair, callouts.count.box],
    unit,
  );
  return {
    keypadShape: screen.keypadShape,
    controlsPlace: screen.controlsPlace,
    stars: starRow(area.width, unit, corner, portrait),
    stage,
    change: callouts.change,
    count: countClearOfSign(stage, callouts.count, unit),
    keys: screen.keys,
    writing: screen.writing,
    keyFontSize: screen.key * KEY_LABEL_SHARE,
    keyCornerRadius: screen.key * KEY_CORNER_SHARE,
    unitsPerCssPx: unit,
  };
}

/** Rezerva proti zaokrouhlení, aby se nejmenší písmo opravdu vešlo (CSS px). */
const HEADROOM_SLACK_CSS = 1;
/**
 * Na iPadu a telefonu na výšku má patrový autobus místo na dva řádky čísel
 * nad sebou, jen když se tím nezmenší víc než na tento díl; jinak (nízké
 * okno, číselník 5 × 5) je počet lidí ve stejném řádku jako čísla zastávky,
 * aby cestující zůstali co největší.
 */
const MIN_TWO_ROW_BUS_SHARE = 0.75;

/**
 * Scéna s autobusem. Patrový autobus (#206) je vysoký, proto se nad ním
 * nechá místo na čísla: s ovládáním pod scénou dva řádky (čísla zastávky
 * a nad nimi počet lidí), s ovládáním vedle scény jeden řádek.
 */
function stageWithHeadroom(
  scene: Rect,
  waitingPlace: WaitingPlace,
  oneRowOnly: boolean,
  sizes: Sizes,
  unit: number,
  decks: 1 | 2,
  minCountFont: number,
): StageLayout {
  if (decks === 1) {
    return layoutStage(scene, unit, waitingPlace);
  }
  const changeRow = sizes.minChangeFont * unit * CALLOUT_LINE;
  const base = (CALLOUT_INSET_CSS + HEADROOM_SLACK_CSS) * unit;
  const oneRow = layoutStage(scene, unit, waitingPlace, decks, base + changeRow);
  if (oneRowOnly) {
    return oneRow;
  }
  const twoRows = layoutStage(
    scene,
    unit,
    waitingPlace,
    decks,
    base + changeRow + CALLOUT_GAP_CSS * unit + minCountFont * COUNT_LINE,
  );
  const keepsSize = twoRows.bus.height >= oneRow.bus.height * MIN_TWO_ROW_BUS_SHARE;
  return keepsSize ? twoRows : oneRow;
}

/** Vodorovně na střed `centerX`, ale celé uvnitř scény. */
function centeredIn(scene: Rect, centerX: number, width: number, inset: number): number {
  const min = scene.left + inset;
  const max = scene.left + scene.width - inset - width;
  return Math.min(max, Math.max(min, centerX - width / 2));
}

/**
 * Místo nad autobusem pro čísla zastávky (nad dveřmi) a pro štítek
 * s počtem lidí (#210): od horního okraje scény po horní okraj oken
 * s cestujícími, takže nikoho z počítaných nezakryjí. Čísla zastávky a počet
 * jsou vidět zároveň, a aby se po správné odpovědi nečetly jako jeden
 * (špatný) příklad („6 −2 +3“), stojí štítek vlevo od nich v řádku nad
 * nimi. Kde se dva řádky nevejdou (nízké telefony), je štítek ve stejném
 * řádku, ale od čísel zastávky dál než šířka dvou znaků.
 */
function calloutsAbove(stage: StageLayout, sizes: Sizes, unit: number, minCountFont: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  const gap = CALLOUT_GAP_CSS * unit;
  const room = windowsTopOf(stage) - stage.scene.top - inset;
  const fullChange = Math.min(sizes.maxChangeFont * unit, room / CALLOUT_LINE);
  const countAbove = (room - fullChange * CALLOUT_LINE - gap) / COUNT_LINE;
  if (countAbove >= fullChange) {
    return countInOwnRow(stage, sizes, unit, fullChange);
  }
  const minChange = sizes.minChangeFont * unit;
  const sharedFont = Math.min(sizes.maxChangeFont * unit, (room - gap) / (2 * CALLOUT_LINE));
  if (sharedFont >= minChange) {
    // Štítek s počtem dostane aspoň svoje nejmenší písmo, čísla zastávky zbytek.
    const besideCount = (room - gap - minCountFont * COUNT_LINE) / CALLOUT_LINE;
    return countInOwnRow(
      stage,
      sizes,
      unit,
      Math.max(minChange, Math.min(sharedFont, besideCount)),
    );
  }
  return countFarInSameRow(stage, sizes, unit, fullChange);
}

/** Čísla zastávky v řádku nad okny, počet lidí v řádku nad nimi a vlevo od nich. */
function countInOwnRow(stage: StageLayout, sizes: Sizes, unit: number, changeFont: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  const gap = CALLOUT_GAP_CSS * unit;
  const change = changeSlots(stage, changeFont, inset);
  const rowTop = change.single.top;
  const room = rowTop - gap - stage.scene.top - inset;
  const leftOf = countLeftOf(stage, change, sizes.maxCountFont * unit, room, gap, unit);
  // V úzké scéně (patrový autobus na telefonu, #206) se vlevo nevejde: štítek
  // je v řádku nad čísly na středu autobusu, jiný řádek stačí.
  const count =
    leftOf.fontSize >= changeFont
      ? leftOf
      : countCentered(stage, Math.min(sizes.maxCountFont * unit, room / COUNT_LINE), unit);
  return {
    change,
    count: { ...count, box: { ...count.box, top: rowTop - gap - count.box.height } },
  };
}

/**
 * Nízké okno: počet lidí ve stejném řádku jako čísla zastávky, ale vlevo od
 * nich s mezerou aspoň dvou znaků, aby netvořil s „−N +N“ příklad.
 */
function countFarInSameRow(stage: StageLayout, sizes: Sizes, unit: number, fullFont: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  // Vlevo od „−N +N“ nad dveřmi musí zbýt místo na štítek s písmem stejně velkým
  // jako čísla zastávky i s mezerou dvou znaků; jinak se čísla zmenší.
  const doorCenterX = stage.bus.left + stage.door.left + stage.door.width / 2;
  const leftRoom = doorCenterX - stage.scene.left - inset;
  // Štítek s mezerou dvou znaků a levá půlka dvojice „−N +N“ (2 + ½ + 2 znaky / 2).
  const countAndGapEm = COUNT_WIDTH_EM + CHARACTER_EM * CALLOUT_CHARACTERS;
  const halfPairEm = (CHARACTER_EM * (2 * CALLOUT_CHARACTERS + PAIR_GAP_CHARACTERS)) / 2;
  const fitsBeside = leftRoom / (countAndGapEm + halfPairEm);
  const changeFont = Math.min(fullFont, Math.max(sizes.minChangeFont * unit, fitsBeside));
  const change = changeSlots(stage, changeFont, inset);
  const room = windowsTopOf(stage) - stage.scene.top - inset;
  const count = countLeftOf(stage, change, sizes.maxCountFont * unit, room, 0, unit, true);
  return {
    change,
    count: { ...count, box: { ...count.box, top: windowsTopOf(stage) - count.box.height } },
  };
}

/**
 * Štítek s počtem lidí vlevo od čísel zastávky: písmo podle výšky `room`
 * a místa vlevo, na středu autobusu, kde to jde. S `farApart` je mezera od
 * čísel zastávky aspoň šířka dvou znaků jeho písma, jinak `gap`.
 */
function countLeftOf(
  stage: StageLayout,
  change: ChangeSlots,
  maxFont: number,
  room: number,
  gap: number,
  unit: number,
  farApart = false,
): TextArea {
  const { scene, bus } = stage;
  const inset = CALLOUT_INSET_CSS * unit;
  const changeLeft = Math.min(change.single.left, change.pair[0].left);
  const roomLeft = scene.left + inset;
  const charactersOfGap = farApart ? CALLOUT_CHARACTERS : 0;
  const font = Math.min(
    maxFont,
    room / COUNT_LINE,
    (changeLeft - gap - roomLeft) / (COUNT_WIDTH_EM + CHARACTER_EM * charactersOfGap),
  );
  const width = font * COUNT_WIDTH_EM;
  const rightLimit = changeLeft - gap - font * CHARACTER_EM * charactersOfGap;
  const left = Math.min(
    rightLimit - width,
    centeredIn(scene, bus.left + bus.width / 2, width, inset),
  );
  return { box: { left, top: 0, width, height: font * COUNT_LINE }, fontSize: font };
}

/**
 * Když ulici nejde posunout tak, aby značka zastávky nebyla pod štítkem
 * s počtem lidí (nízké okno s okénky na psaní, #206), štítek se posune vlevo
 * od značky, od čísel zastávky ještě dál.
 */
function countClearOfSign(stage: StageLayout, count: TextArea, unit: number): TextArea {
  const sign = stopSignBox(stage.background);
  const gap = CALLOUT_GAP_CSS * unit;
  const box = count.box;
  const overlaps =
    box.left < sign.left + sign.width + gap &&
    sign.left - gap < box.left + box.width &&
    box.top < sign.top + sign.height + gap &&
    sign.top - gap < box.top + box.height;
  const left = sign.left - gap - box.width;
  if (!overlaps || left < stage.scene.left + CALLOUT_INSET_CSS * unit) {
    return count;
  }
  return { ...count, box: { ...box, left } };
}

/** Štítek s počtem lidí písmem nejvýš `maxFont` na středu autobusu, celý ve scéně. */
function countCentered(stage: StageLayout, maxFont: number, unit: number): TextArea {
  const { scene, bus } = stage;
  const inset = CALLOUT_INSET_CSS * unit;
  const font = Math.min(maxFont, (scene.width - 2 * inset) / COUNT_WIDTH_EM);
  const width = font * COUNT_WIDTH_EM;
  return {
    box: {
      left: centeredIn(scene, bus.left + bus.width / 2, width, inset),
      top: 0,
      width,
      height: font * COUNT_LINE,
    },
    fontSize: font,
  };
}

/** Jedno číslo na středu nad dveřmi a dvojice vedle sebe na středu nad dveřmi. */
function changeSlots(stage: StageLayout, fontSize: number, inset: number): ChangeSlots {
  const { scene, bus, door } = stage;
  const windowsTop = windowsTopOf(stage);
  const width = fontSize * CHARACTER_EM * CALLOUT_CHARACTERS;
  const height = fontSize * CALLOUT_LINE;
  const top = windowsTop - height;
  const pairGap = fontSize * CHARACTER_EM * PAIR_GAP_CHARACTERS;
  const doorCenterX = bus.left + door.left + door.width / 2;
  const pairLeft = centeredIn(scene, doorCenterX, 2 * width + pairGap, inset);
  return {
    single: { left: centeredIn(scene, doorCenterX, width, inset), top, width, height },
    pair: [
      { left: pairLeft, top, width, height },
      { left: pairLeft + width + pairGap, top, width, height },
    ],
    fontSize,
  };
}

/** Horní okraj oken s cestujícími ve scéně. */
function windowsTopOf(stage: StageLayout): number {
  return stage.bus.top + Math.min(...stage.windows.map((window) => window.top));
}
