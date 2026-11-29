/**
 * Rozložení obrazovky Autobusu (#202 AC7, #205) podle herní plochy. Nahoře
 * řada hvězdiček mezi domečkem a rohem kolečka, pod ní scéna s autobusem
 * a zastávkou a číselník 0 až 10. Příklad se neukazuje (#205 AC1), scéna
 * dostane jeho místo:
 *
 * - iPad (a zmenšené zobrazení): scéna přes celou šířku a dole číselník
 *   v jedné řadě,
 * - telefon na šířku: vlevo scéna, vpravo číselník 4 × 3 pod rohem kolečka,
 * - telefon na výšku: hvězdičky ve 2 řadách po 5, scéna s autobusem přes
 *   celou šířku a dole u palce číselník (3 sloupce, na nízkých telefonech 4).
 *
 * Nad autobusem je ve scéně místo pro čísla zastávky nad dveřmi („−3“,
 * „+2“, u smíšené zastávky obě vedle sebe, #209) a pro velké zelené číslo
 * správné odpovědi (#205 AC5) v řádku nad nimi a vlevo; čísla zastávky
 * i odpověď jsou vidět zároveň, nepřekrývají se a netvoří jeden příklad. Všechno je nad okny s cestujícími, aby
 * nezakrylo nikoho, koho dítě počítá.
 *
 * Míry se počítají z CSS px okna, aby tlačítka měla aspoň 64 px na každém
 * zařízení a mezi ťukacími plochami bylo aspoň 8 px. Zmenšené zobrazení
 * (okno mimo telefon i iPad) má rozložení iPadu v ploše 1024 × 768
 * zmenšené celé, jako ostatní hry. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { BUS_SEATS } from './busStops';
import { CALLOUT_STYLE } from './theme';
import { keepStopSignClear, layoutStage } from './busStage';
import type { Point, Rect, StageLayout } from './busStage';

export type { Point, Rect } from './busStage';

/** Scéna přes celou volnou plochu okna, i na iPadu. */
export const BUS_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
export const MIN_TOUCH_CSS = 64;

/** Jak je číselník rozložený: jedna řada (iPad), nebo mřížka 4 nebo 3 sloupců (telefon). */
export type KeypadShape = 'row' | 'grid';

export interface KeyLayout {
  readonly value: number;
  readonly rect: Rect;
}

export interface BusScreenLayout {
  readonly keypadShape: KeypadShape;
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Scéna s ulicí, zastávkou a autobusem. */
  readonly stage: StageLayout;
  /** Kde jsou nad dveřmi čísla zastávky „−N“ a „+N“ (#209). */
  readonly change: ChangeSlots;
  /** Velké zelené číslo správné odpovědi nad autobusem (odtud letí hvězdička). */
  readonly answer: TextArea;
  /** Tlačítka 0 až 10. */
  readonly keys: readonly KeyLayout[];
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
/** Nejdelší číslo nad autobusem má 2 znaky („−5“, „+5“, „10“). */
const CALLOUT_CHARACTERS = 2;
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
/** Nejmenší mezera mezi čísly zastávky a zeleným číslem odpovědi v CSS px. */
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
  /** Aspoň takové písmo mají „−N“ a „+N“, když je odpověď v řádku nad nimi (CSS px). */
  readonly minChangeFont: number;
  /** Nejvýš takové písmo má zelené číslo odpovědi (CSS px). */
  readonly maxAnswerFont: number;
}

const TABLET: Sizes = {
  margin: 24,
  maxKey: 96,
  keyGap: 12,
  gap: 16,
  maxChangeFont: 80,
  minChangeFont: 48,
  maxAnswerFont: 120,
};
const PHONE_LANDSCAPE: Sizes = {
  margin: 8,
  maxKey: 72,
  keyGap: 8,
  gap: 8,
  maxChangeFont: 56,
  minChangeFont: 28,
  maxAnswerFont: 88,
};
const PHONE_PORTRAIT: Sizes = {
  margin: 8,
  maxKey: 88,
  keyGap: 12,
  gap: 12,
  maxChangeFont: 64,
  minChangeFont: 28,
  maxAnswerFont: 96,
};

/** Scéna na výšku nejvýš takhle vysoká proti šířce; zbytek místa se rozdělí kolem. */
const PORTRAIT_STAGE_MAX_ASPECT = 0.75;
/** Číselník na výšku má 3 sloupce, jen když zbude scéna aspoň takhle vysoká proti šířce. */
const PORTRAIT_STAGE_MIN_ASPECT = 0.55;
const PORTRAIT_ROOMY_COLUMNS = 3;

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

/** Strana tlačítka: chtěná, v malé ploše menší, nikdy pod 64 px; nahoru na celé jednotky. */
function keySize(wanted: number, fits: number, unit: number): number {
  return Math.ceil(Math.max(MIN_TOUCH_CSS * unit, Math.min(wanted, fits)));
}

/** Tlačítka 0 až 10 v jedné řadě na středu `centerX`, horní hranou v `top`. */
function keyRow(size: number, gap: number, centerX: number, top: number): KeyLayout[] {
  const count = BUS_SEATS + 1;
  const left = centerX - (count * size + (count - 1) * gap) / 2;
  return Array.from({ length: count }, (_, value) => ({
    value,
    rect: { left: left + value * (size + gap), top, width: size, height: size },
  }));
}

/** Tlačítka 0 až 10 v mřížce 4 sloupců zleva shora; poslední neúplná řada na středu. */
function keyGrid(
  size: number,
  gap: number,
  left: number,
  top: number,
  columns = GRID_COLUMNS,
): KeyLayout[] {
  const count = BUS_SEATS + 1;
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

function gridHeight(size: number, gap: number, columns = GRID_COLUMNS): number {
  const rows = Math.ceil((BUS_SEATS + 1) / columns);
  return rows * size + (rows - 1) * gap;
}

interface Common {
  readonly width: number;
  readonly height: number;
  readonly unit: number;
  readonly corner: number;
  readonly sizes: Sizes;
}

/** iPad: scéna přes šířku a dole číselník v jedné řadě. */
function tabletLayout({ width, height, unit, corner, sizes }: Common) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const count = BUS_SEATS + 1;
  const key = keySize(
    sizes.maxKey * unit,
    (width - 2 * margin - (count - 1) * keyGap) / count,
    unit,
  );
  const keysTop = height - margin - key;
  const scene = {
    left: margin,
    top: corner,
    width: width - 2 * margin,
    height: keysTop - gap - corner,
  };
  return {
    keypadShape: 'row' as const,
    scene,
    keys: keyRow(key, keyGap, width / 2, keysTop),
    key,
  };
}

/** Telefon na šířku: vlevo scéna, vpravo pod rohem kolečka číselník 4 × 3. */
function phoneLandscapeLayout({ width, height, unit, corner, sizes }: Common) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const rows = Math.ceil((BUS_SEATS + 1) / GRID_COLUMNS);
  const key = keySize(
    sizes.maxKey * unit,
    (height - corner - margin - (rows - 1) * keyGap) / rows,
    unit,
  );
  const keysWidth = gridWidth(key, keyGap);
  const keysLeft = width - margin - keysWidth;
  const keysTop = Math.max(corner, height - margin - gridHeight(key, keyGap));
  const scene = {
    left: margin,
    top: corner,
    width: keysLeft - 2 * gap - margin,
    height: height - margin - corner,
  };
  return {
    keypadShape: 'grid' as const,
    scene,
    keys: keyGrid(key, keyGap, keysLeft, keysTop),
    key,
  };
}

/**
 * Telefon na výšku: scéna a dole u palce číselník. Na
 * vyšších telefonech má číselník 3 sloupce s většími tlačítky, když nad ním
 * zbude místo na scénu aspoň `PORTRAIT_STAGE_MIN_ASPECT` šířky; jinak 4
 * sloupce.
 */
function phonePortraitLayout(common: Common) {
  const roomy = phonePortraitWithColumns(common, PORTRAIT_ROOMY_COLUMNS);
  const columnWidth = common.width - 2 * common.sizes.margin * common.unit;
  return roomy.scene.height >= columnWidth * PORTRAIT_STAGE_MIN_ASPECT
    ? roomy
    : phonePortraitWithColumns(common, GRID_COLUMNS);
}

function phonePortraitWithColumns({ width, height, unit, corner, sizes }: Common, columns: number) {
  const margin = sizes.margin * unit;
  const gap = sizes.gap * unit;
  const keyGap = sizes.keyGap * unit;
  const columnWidth = width - 2 * margin;
  const key = keySize(sizes.maxKey * unit, (columnWidth - (columns - 1) * keyGap) / columns, unit);
  const keysHeight = gridHeight(key, keyGap, columns);
  const keysTop = height - margin - keysHeight;
  const stageRoom = keysTop - gap - corner;
  const stageHeight = Math.min(stageRoom, columnWidth * PORTRAIT_STAGE_MAX_ASPECT);
  // Scéna je na středu volného místa nad číselníkem.
  const stageTop = corner + (stageRoom - stageHeight) / 2;
  return {
    keypadShape: 'grid' as const,
    scene: { left: margin, top: stageTop, width: columnWidth, height: stageHeight },
    keys: keyGrid(key, keyGap, (width - gridWidth(key, keyGap, columns)) / 2, keysTop, columns),
    key,
  };
}

/**
 * Herní jednotky na CSS px: na telefonu a iPadu přes celé okno podle
 * plochy, ve zmenšeném zobrazení 1 (rozložení iPadu v ploše 1024 × 768).
 */
function unitsPerCss(area: GameArea): number {
  return area.mode === 'scaled' ? 1 : 1 / area.scale;
}

/** Rozložení obrazovky pro herní plochu `area`. */
export function layoutBusScreen(area: GameArea): BusScreenLayout {
  const unit = unitsPerCss(area);
  const phone = isPhoneMode(area.mode);
  const portrait = area.mode === 'phonePortrait';
  const sizes = portrait ? PHONE_PORTRAIT : phone ? PHONE_LANDSCAPE : TABLET;
  // Domeček a kolečko jsou stránky, v CSS px okna i ve zmenšeném zobrazení.
  const corner = cornerSizeCss(phone) / area.scale;
  const common: Common = { width: area.width, height: area.height, unit, corner, sizes };
  const screen = portrait
    ? phonePortraitLayout(common)
    : phone
      ? phoneLandscapeLayout(common)
      : tabletLayout(common);
  const plainStage = layoutStage(screen.scene, unit, phone ? 'inFront' : 'beside');
  const callouts = calloutsAbove(plainStage, sizes, unit);
  // Značka zastávky v ulici nesmí být pod čísly zastávky ani zeleným číslem.
  const stage = keepStopSignClear(
    plainStage,
    [callouts.change.single, ...callouts.change.pair, callouts.answer.box],
    unit,
  );
  return {
    keypadShape: screen.keypadShape,
    stars: starRow(area.width, unit, corner, portrait),
    stage,
    ...callouts,
    keys: screen.keys,
    keyFontSize: screen.key * KEY_LABEL_SHARE,
    keyCornerRadius: screen.key * KEY_CORNER_SHARE,
    unitsPerCssPx: unit,
  };
}

/** Vodorovně na střed `centerX`, ale celé uvnitř scény. */
function centeredIn(scene: Rect, centerX: number, width: number, inset: number): number {
  const min = scene.left + inset;
  const max = scene.left + scene.width - inset - width;
  return Math.min(max, Math.max(min, centerX - width / 2));
}

/**
 * Místo nad autobusem pro čísla zastávky (nad dveřmi) a pro zelené číslo
 * odpovědi: od horního okraje scény po horní okraj oken s cestujícími,
 * takže nikoho z počítaných nezakryjí. Čísla zastávky a odpověď jsou vidět
 * zároveň (#209), a aby se nečetly jako jeden příklad („6 −2 +3“), stojí
 * odpověď vlevo od nich v řádku nad nimi. Kde se dva řádky nevejdou (nízké
 * telefony na šířku), je odpověď ve stejném řádku, ale od čísel zastávky
 * dál než šířka dvou svých znaků.
 */
function calloutsAbove(stage: StageLayout, sizes: Sizes, unit: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  const gap = CALLOUT_GAP_CSS * unit;
  const room = windowsTopOf(stage) - stage.scene.top - inset;
  const fullChange = Math.min(sizes.maxChangeFont * unit, room / CALLOUT_LINE);
  const answerAbove = (room - fullChange * CALLOUT_LINE - gap) / CALLOUT_LINE;
  if (answerAbove >= fullChange) {
    return answerInOwnRow(stage, sizes, unit, fullChange);
  }
  const sharedFont = Math.min(sizes.maxChangeFont * unit, (room - gap) / (2 * CALLOUT_LINE));
  if (sharedFont >= sizes.minChangeFont * unit) {
    return answerInOwnRow(stage, sizes, unit, sharedFont);
  }
  return answerFarInSameRow(stage, sizes, unit, fullChange);
}

/** Čísla zastávky v řádku nad okny, odpověď v řádku nad nimi a vlevo od nich. */
function answerInOwnRow(stage: StageLayout, sizes: Sizes, unit: number, changeFont: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  const gap = CALLOUT_GAP_CSS * unit;
  const change = changeSlots(stage, changeFont, inset);
  const rowTop = change.single.top;
  const room = rowTop - gap - stage.scene.top - inset;
  const answer = answerLeftOf(stage, change, sizes.maxAnswerFont * unit, room, gap, unit);
  return {
    change,
    answer: { ...answer, box: { ...answer.box, top: rowTop - gap - answer.box.height } },
  };
}

/**
 * Nízké okno: odpověď ve stejném řádku jako čísla zastávky, ale vlevo od
 * nich s mezerou aspoň dvou svých znaků, aby netvořila s „−N +N“ příklad.
 */
function answerFarInSameRow(stage: StageLayout, sizes: Sizes, unit: number, changeFont: number) {
  const inset = CALLOUT_INSET_CSS * unit;
  const change = changeSlots(stage, changeFont, inset);
  const room = windowsTopOf(stage) - stage.scene.top - inset;
  const answer = answerLeftOf(stage, change, sizes.maxAnswerFont * unit, room, 0, unit, true);
  return {
    change,
    answer: { ...answer, box: { ...answer.box, top: windowsTopOf(stage) - answer.box.height } },
  };
}

/**
 * Zelené číslo vlevo od čísel zastávky: písmo podle výšky `room` a místa
 * vlevo, na středu autobusu, kde to jde. S `farApart` je mezera od čísel
 * zastávky aspoň šířka dvou znaků odpovědi, jinak `gap`.
 */
function answerLeftOf(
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
    room / CALLOUT_LINE,
    (changeLeft - gap - roomLeft) / (CHARACTER_EM * (CALLOUT_CHARACTERS + charactersOfGap)),
  );
  const width = font * CHARACTER_EM * CALLOUT_CHARACTERS;
  const rightLimit = changeLeft - gap - font * CHARACTER_EM * charactersOfGap;
  const left = Math.min(
    rightLimit - width,
    centeredIn(scene, bus.left + bus.width / 2, width, inset),
  );
  return { box: { left, top: 0, width, height: font * CALLOUT_LINE }, fontSize: font };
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
