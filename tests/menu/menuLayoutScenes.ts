import { describe, expect, it } from 'vitest';

import { GAMES } from '../../src/gameList';
import { letterKeys } from '../../src/menu/logic/letterGrid';
import type { LetterKey, LetterLayer } from '../../src/menu/logic/letterGrid';
import { ALL_CATEGORY, visibleCategories } from '../../src/menu/logic/menuCategories';
import { menuLayoutFor } from '../../src/menu/logic/menuLayout';
import type {
  MenuBox,
  MenuCategoryPicker,
  MenuLanguagePanel,
  MenuLayout,
} from '../../src/menu/logic/menuLayout';
import { menuText } from '../../src/menu/logic/menuTexts';
import {
  colorStepLayoutFor,
  deleteConfirmLayoutFor,
  nicknameStepLayoutFor,
  profilePickerLayoutFor,
} from '../../src/menu/logic/profileLayout';
import type { ColorStepLayout, NicknameStepLayout } from '../../src/menu/logic/profileLayout';
import { GAME_CATEGORIES } from '../../src/shared/logic/gameRegistry';
import { chooseLayoutMode } from '../../src/shared/logic/viewportLayout';
import { LANGUAGES } from '../../src/shared/texts/languages';
import type { Language } from '../../src/shared/texts/languages';
import { sharedTexts } from '../../src/shared/texts/sharedTexts';
import { HOME_SCREEN_WINDOWS, LAYOUT_RULES, textFitViolations } from '../shared/layoutRules';
import type { LayoutItem, LayoutRule, LayoutScene, LayoutText } from '../shared/layoutRules';
import { freeAreaOf, isInside, viewportOf } from '../shared/viewportFixtures';
import type { TestWindow } from '../shared/viewportFixtures';
import {
  FEW_GAME_COUNTS,
  MANY_GAMES,
  MANY_GAMES_COUNT,
  MANY_LANGUAGE_CODES,
  MANY_LANGUAGE_NAMES,
  MANY_MENU_CATEGORY_TITLES,
  MANY_TEXTS_CS,
  MENU_WINDOWS,
  fewGamesLayout,
  manyGamesLayout,
} from './manyGamesFixtures';

/**
 * Obrazovky menu pro společná pravidla rozložení (#82): mřížka her
 * a kategorie, posouvání, nabídka jazyků, výběr profilu, formulář profilu
 * a potvrzení smazání ve všech zkušebních oknech menu a stavech (počet her,
 * profilů, jazyků, vrstva písmen, posunutí). Každý případ je `LayoutScene`
 * z `tests/shared/layoutRules.ts` s prvky v CSS px okna a s popisem
 * „obrazovka, okno, stav“ pro zprávu při selhání.
 *
 * Posouvané plochy (mřížka, kategorie, seznam jazyků) mají v případu
 * viditelnou část každého prvku tak, jak ji kreslí scéna: oříznutou
 * ořezem kamery (`clip`, `MenuScene.ts`). Zkouší se posuny z dřívějších
 * testů a k nim posuny, po kterých je každý prvek celý vidět. Prvek, který
 * při posunu vidět není, je v případu skrytý (`hidden`): 64 px a text se
 * měří na celém prvku (`whole`) vždy, ostatní pravidla ho přeskočí.
 *
 * Výjimka k rozhodnutí vlastníka (#82): ořez kamery mřížky a kategorií
 * dnes na telefonu na šířku sahá až k liště (0 px; iPad 16 px a telefon na
 * výšku 12 px by 8 px splnily), na telefonu na výšku jsou kategorie od
 * mřížky jen 4 px a ve všech oknech sahá ořez mřížky až ke spodnímu okraji
 * volné plochy (0 px). Mezi posouvaným obsahem a lištou nebo druhou
 * posouvanou plochou proto pravidlo mezery hlídá jen 0 px (`minGap`: nic
 * se nepřekrývá, nic nezajede pod lištu) a viditelná část posouvaného
 * prvku smí být u okraje volné plochy (`minEdge` 0 px, do plochy se vejít
 * musí). O 8 px a 4 px rozhodne vlastník. Jinak menu výjimky z pravidel
 * nemá.
 *
 * Na telefonu na výšku je místo řady kategorií tlačítko výběru kategorie
 * (#95, nahrazuje posouvanou řadu z #88). Tlačítko je na místě dřívější
 * řady a vůči posouvané mřížce má stejnou výjimku jako dřív řada (0 px:
 * nic se nepřekrývá). Otevřený seznam kategorií je karta jako nabídka
 * jazyků a jeho řádky se posouvají jako seznam jazyků.
 *
 * Karta (nabídka jazyků, rámeček potvrzení) leží nad obrazovkou a nese
 * svůj obsah: obsah smí ležet na kartě, jen když je na ní celý.
 *
 * Šířka textu se odhaduje jako v #65 (znaky × 0,6 × písmo) s rezervou
 * 8 px z obou stran, široké písmeno „W“ v přezdívce a v kolečku jako
 * 1,0 × písmo (#72 AC4). Přezdívka pod kolečkem má nejvýš dva řádky po
 * 20 px, dohromady 40 px, a měří se bez rezervy jako v #72 AC4.
 */

/** Všechna pravidla menu podle názvu: společná z #81 a „text se vejde“ (#82). */
export const MENU_LAYOUT_RULES: Readonly<Record<string, LayoutRule>> = {
  ...LAYOUT_RULES,
  'text se vejde do své plochy': textFitViolations,
};

export const MENU_RULE_NAMES: readonly string[] = Object.keys(MENU_LAYOUT_RULES);

/** Nejširší přezdívka: 12 písmen „W“ (#72 AC4). */
export const WIDEST_NICKNAME = 'WWWWWWWWWWWW';
/** Písmeno „W“ a přezdívka se počítají jako 1,0 × písmo na písmeno (#72 AC4). */
const WIDE_LETTER = 1;
/** Řádek přezdívky pod kolečkem: 16 px písma na 20 px, dva řádky mají 40 px (#72). */
const NICKNAME_LINE_HEIGHT = 20;

const NICKNAME_TITLE_KEY = 'profiles.nicknameTitle';
const COLOR_TITLE_KEY = 'profiles.colorTitle';
const QUESTION_KEY = 'profiles.deleteQuestion';
const CONFIRM_KEY = 'profiles.deleteConfirm';
const CANCEL_KEY = 'profiles.deleteCancel';

/** Vlastní názvy dnešních jazyků v pořadí nabídky. */
export const TODAY_LANGUAGE_NAMES: readonly string[] = LANGUAGES.map(
  (language) => sharedTexts(language).languageName,
);

/** Vlastní názvy 12 zkušebních jazyků (#70 AC2) v pořadí nabídky. */
export const MANY_LANGUAGE_LIST: readonly string[] = MANY_LANGUAGE_CODES.map(
  (code) => MANY_LANGUAGE_NAMES[code] ?? code,
);

// ---------------------------------------------------------------------------
// Pomůcky
// ---------------------------------------------------------------------------

export function shiftY(box: MenuBox, offset: number): MenuBox {
  return { ...box, top: box.top - offset, bottom: box.bottom - offset };
}

export function shiftX(box: MenuBox, offset: number): MenuBox {
  return { ...box, left: box.left - offset, right: box.right - offset };
}

/** Posun kategorie podle směru: řada vodorovně, sloupec svisle. */
export function shiftCategory(layout: MenuLayout, box: MenuBox, offset: number): MenuBox {
  return layout.categoryDirection === 'row' ? shiftX(box, offset) : shiftY(box, offset);
}

/** Část obdélníku, která je vidět ve viditelné ploše, nebo `undefined`. */
export function visiblePart(box: MenuBox, viewport: MenuBox): MenuBox | undefined {
  const part = {
    left: Math.max(box.left, viewport.left),
    right: Math.min(box.right, viewport.right),
    top: Math.max(box.top, viewport.top),
    bottom: Math.min(box.bottom, viewport.bottom),
  };
  return part.left < part.right && part.top < part.bottom ? part : undefined;
}

/** Ťukací prvek posouvané plochy: jen jeho viditelná část, nebo nic. */
function scrolledItem(
  name: string,
  whole: MenuBox,
  viewport: MenuBox,
  texts: readonly LayoutText[],
): LayoutItem[] {
  const part = visiblePart(whole, viewport);
  if (part === undefined) {
    return [{ name, box: whole, whole, hidden: true, tappable: true, texts }];
  }
  // Ořez kamery smí sahat až k okraji volné plochy (viz začátek souboru).
  return [{ name, box: part, whole, tappable: true, texts, minEdge: 0 }];
}

/** Obsah smí ležet na kartě `cardName`, jen když je na ní celý. */
function onCard(cardName: string): (first: LayoutItem, second: LayoutItem) => boolean {
  return (first, second) => {
    if (first.name === cardName) {
      return isInside(second.box, first.box);
    }
    if (second.name === cardName) {
      return isInside(first.box, second.box);
    }
    return false;
  };
}

/** Zkratky jazyků na tlačítku jazyka, jak je tlačítko ukáže. */
function codeTexts(codes: readonly string[], fontSize: number): LayoutText[] {
  return codes.map((code) => ({ text: code.toUpperCase(), fontSize }));
}

/** Popis posunu pro zprávu: začátek, část cesty, konec. */
interface Offset {
  readonly name: string;
  readonly value: number;
}

/**
 * Posuny, které dostanou každý prvek celý do viditelné plochy (#82):
 * pro každý prvek nejmenší posun, po kterém je vidět jeho konec. Posun,
 * který už v seznamu je, se nepřidá.
 */
function reachOffsets(
  maxOffset: number,
  wholes: ReadonlyArray<{ readonly name: string; readonly end: number }>,
  viewportEnd: number,
  known: readonly Offset[],
): Offset[] {
  const result: Offset[] = [...known];
  for (const { name, end } of wholes) {
    const value = Math.min(maxOffset, Math.max(0, end - viewportEnd));
    if (!result.some((offset) => Math.abs(offset.value - value) < 0.01)) {
      result.push({ name: `u prvku ${name}`, value });
    }
  }
  return result.slice(known.length);
}

/** Zkoušené posuny bez opakování (bez posouvání jen začátek). */
function offsetsOf(maxOffset: number, fractions: readonly number[]): Offset[] {
  const names: Readonly<Record<number, string>> = {
    0: 'na začátku',
    [1 / 3]: 'na třetině',
    [1 / 2]: 'v půlce',
    1: 'na konci',
  };
  if (maxOffset === 0) {
    return [{ name: 'bez posouvání', value: 0 }];
  }
  return fractions.map((fraction) => ({
    name: names[fraction] ?? String(fraction),
    value: maxOffset * fraction,
  }));
}

/** Posuny mřížky, které zkoušely dřívější testy (#69 AC1). */
export const GRID_OFFSET_FRACTIONS: readonly number[] = [0, 1 / 3, 1 / 2, 1];
/** Posuny kategorií a seznamu jazyků, které zkoušely dřívější testy (#69 AC4, #70 AC2). */
export const LIST_OFFSET_FRACTIONS: readonly number[] = [0, 1 / 2, 1];

// ---------------------------------------------------------------------------
// Lišta menu (profil, jazyk, vyhrazené místo)
// ---------------------------------------------------------------------------

// #157: zástupná tlačítka „…“ jsou schovaná. Jejich místo zůstává v liště
// vyhrazené (`reservedSlots`): nic se tam nekreslí ani neťuká, ale nic
// jiného ho nesmí překrýt (pravidlo „nic se nepřekrývá“).
// #192: na vyhrazeném místě vedle jazyka je tlačítko přehledu pro rodiče.
const BAR_NAMES: readonly string[] = [
  'místo pro profil',
  'tlačítko jazyka',
  'tlačítko přehledu',
  'vyhrazené místo',
];

function barItems(layout: MenuLayout, codes: readonly string[]): LayoutItem[] {
  return [
    { name: 'místo pro profil', box: layout.profileSlot, tappable: true },
    {
      name: 'tlačítko jazyka',
      box: layout.languageSlot,
      tappable: true,
      texts: codeTexts(codes, layout.languageButtonFontSize),
    },
    { name: 'tlačítko přehledu', box: layout.overviewButton, tappable: true },
    ...layout.reservedSlots.map((box, index) => ({
      name: `vyhrazené místo ${index + 1}`,
      box,
      reserved: true,
    })),
  ];
}

/** Karta nabídky jazyků a viditelné části řádků při posunu `offset`. */
function languagePanelItems(
  panel: MenuLanguagePanel,
  names: readonly string[],
  offset: number,
): LayoutItem[] {
  const rows = panel.rows.flatMap((row, index) =>
    scrolledItem(`jazyk ${names[index] ?? index + 1}`, shiftY(row, offset), panel.list.clip, [
      {
        text: names[index] ?? '',
        fontSize: panel.fontSize,
        padding: panel.textInset,
        reserve: panel.checkWidth,
      },
    ]),
  );
  return [{ name: LANGUAGE_CARD, box: panel.panel }, ...rows];
}

const LANGUAGE_CARD = 'nabídka jazyků';
const DELETE_CARD = 'rámeček potvrzení';

// ---------------------------------------------------------------------------
// Výběr kategorie na telefonu na výšku (#95)
// ---------------------------------------------------------------------------

export const PICKER_BUTTON = 'výběr kategorie';
export const CATEGORY_CARD = 'seznam kategorií';

/**
 * Název kategorie na tlačítku výběru: vedle něj se musí vejít symbol
 * v rámečku a šipka ▾ (odhad šířky z #65, AC1).
 */
export function pickerButtonText(picker: MenuCategoryPicker, title: string): LayoutText {
  return {
    text: title,
    fontSize: picker.fontSize,
    padding: picker.textInset,
    reserve: picker.symbolWidth + picker.arrowWidth,
  };
}

/** Název kategorie v řádku seznamu: vedle něj symbol a ✓ (AC2). */
export function pickerRowText(picker: MenuCategoryPicker, title: string): LayoutText {
  return {
    text: title,
    fontSize: picker.fontSize,
    padding: picker.textInset,
    reserve: picker.symbolWidth + picker.checkWidth,
  };
}

/**
 * Tlačítko výběru kategorie (jen telefon na výšku). Na tlačítku může být
 * kterákoli kategorie, proto nese názvy všech a pravidlo „text se vejde“
 * změří i nejdelší.
 */
function pickerButtonItems(layout: MenuLayout, titles: readonly string[]): LayoutItem[] {
  const picker = layout.categoryPicker;
  if (picker === null || picker === undefined) {
    return [];
  }
  return [
    {
      name: PICKER_BUTTON,
      box: picker.button,
      tappable: true,
      texts: titles.map((title) => pickerButtonText(picker, title)),
    },
  ];
}

/** Karta seznamu kategorií a viditelné části řádků při posunu `offset`. */
function pickerListItems(
  picker: MenuCategoryPicker,
  titles: readonly string[],
  offset: number,
): LayoutItem[] {
  const rows = picker.rows.flatMap((row, index) =>
    scrolledItem(`kategorie ${titles[index] ?? index + 1}`, shiftY(row, offset), picker.list.clip, [
      pickerRowText(picker, titles[index] ?? ''),
    ]),
  );
  return [{ name: CATEGORY_CARD, box: picker.panel }, ...rows];
}

/**
 * Seznamy kategorií pro výběr (#95 AC1, AC4, AC6): dnešní kategorie,
 * jen „Vše“ a jedna kategorie a zkušební seznam 13 kategorií (jen
 * v testech).
 */
export function categoryPickerCases(language: Language): ReadonlyArray<{
  readonly name: string;
  readonly titles: readonly string[];
  readonly tileCount: number;
}> {
  const today = todayCategoryTitles(language);
  return [
    { name: 'dnešní kategorie', titles: today, tileCount: GAMES.length },
    { name: '„Vše“ a jedna kategorie', titles: today.slice(0, 2), tileCount: 1 },
    { name: '13 kategorií', titles: MANY_MENU_CATEGORY_TITLES, tileCount: MANY_GAMES_COUNT },
  ];
}

export function categoryPickerLayout(
  window: TestWindow,
  titles: readonly string[],
  tileCount: number,
): MenuLayout {
  return menuLayoutFor(viewportOf(window), {
    categoryTitles: titles,
    tileCount,
    allTileCount: tileCount,
    languageNames: TODAY_LANGUAGE_NAMES,
  });
}

/** Dlaždice na začátku mřížky, oříznuté ořezem mřížky. */
function startTiles(layout: MenuLayout): LayoutItem[] {
  return layout.tiles.flatMap((tile, index) =>
    scrolledItem(`dlaždice ${index + 1}`, tile, layout.gridScroll.clip, []),
  );
}

/**
 * Výběr kategorie ve všech oknech, jazycích a seznamech: zavřený (lišta,
 * tlačítko a mřížka) a otevřený při každém zkoušeném posunu seznamu
 * (lišta, tlačítko, karta a řádky). Okno bez výběru (sloupec kategorií)
 * má jeden případ se sloupcem, aby bylo vidět, že tam výběr není.
 */
export function categoryPickerScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return LANGUAGES.flatMap((language) =>
    windows.flatMap((window): LayoutScene[] =>
      categoryPickerCases(language).flatMap(({ name, titles, tileCount }): LayoutScene[] => {
        const layout = categoryPickerLayout(window, titles, tileCount);
        const picker = layout.categoryPicker;
        const prefix = `výběr kategorie, ${window.name}, ${name}, ${language}`;
        if (picker === null || picker === undefined) {
          return [
            {
              label: `${prefix}, sloupec bez výběru`,
              free: freeAreaOf(window),
              items: [...barItems(layout, LANGUAGES), ...todayCategoryItems(layout, titles, 0)],
            },
          ];
        }
        const closed: LayoutScene = {
          label: `${prefix}, zavřený`,
          free: freeAreaOf(window),
          items: [
            ...barItems(layout, LANGUAGES),
            ...pickerButtonItems(layout, titles),
            ...startTiles(layout),
          ],
          minGap: scrolledGap,
        };
        const fractions = offsetsOf(picker.list.maxOffset, LIST_OFFSET_FRACTIONS);
        const reach = reachOffsets(
          picker.list.maxOffset,
          picker.rows.map((row, index) => ({
            name: `kategorie ${titles[index] ?? index + 1}`,
            end: row.bottom,
          })),
          picker.list.viewport.bottom,
          fractions,
        );
        const open = [...fractions, ...reach].map((offset): LayoutScene => ({
          label: `${prefix}, otevřený, seznam ${offset.name}`,
          free: freeAreaOf(window),
          items: [
            ...barItems(layout, LANGUAGES),
            ...pickerButtonItems(layout, titles),
            ...pickerListItems(picker, titles, offset.value),
          ],
          mayOverlap: onCard(CATEGORY_CARD),
        }));
        return [closed, ...open];
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Mřížka her a kategorie (dnešní obsah, #67)
// ---------------------------------------------------------------------------

/** Názvy kategorií, které dnes menu ukáže, v jazyce. */
export function todayCategoryTitles(language: Language = 'cs'): string[] {
  const all = [ALL_CATEGORY, ...GAME_CATEGORIES];
  return visibleCategories(GAMES, GAME_CATEGORIES).map((id) => {
    const category = all.find((candidate) => candidate.id === id);
    return menuText(category?.titleKey ?? '', language) ?? '';
  });
}

/** Začátek kategorií pod lištou v CSS px: telefon na šířku, jinak iPad (obrázek B, #67). */
const PHONE_LANDSCAPE_CATEGORY_TOP = 80;
const TABLET_CATEGORY_TOP = 104;
const CATEGORY_HIT = 64;
const CATEGORY_GAP = 8;
const CATEGORY_EDGE = 4;

/**
 * Vejdou se dnešní kategorie do sloupce vlevo bez posouvání (#178)?
 * Počítá se nezávisle na rozložení menu: od začátku kategorií 64 px na
 * kategorii a 8 px mezi nimi, nejvýš 4 px nad spodní okraj volné plochy.
 * Na telefonu na výšku sloupec není (#95). `count` je počet kategorií
 * i s „Vše“ (bez zadání dnešní).
 */
export function todayColumnFits(
  window: TestWindow,
  count: number = todayCategoryTitles().length,
): boolean {
  const mode = chooseLayoutMode(viewportOf(window));
  if (mode === 'phonePortrait') {
    return false;
  }
  const top = mode === 'phoneLandscape' ? PHONE_LANDSCAPE_CATEGORY_TOP : TABLET_CATEGORY_TOP;
  const free = freeAreaOf(window);
  const columnBottom = free.top + top + count * CATEGORY_HIT + (count - 1) * CATEGORY_GAP;
  return columnBottom <= free.bottom - CATEGORY_EDGE;
}

/**
 * Ukazuje dnešní menu výběr kategorie (#95)? Na telefonu na výšku vždy,
 * jinde jen když se kategorie nevejdou do sloupce (#178).
 */
export function todayUsesPicker(window: TestWindow): boolean {
  return !todayColumnFits(window);
}

/** Menu s dnešními hrami a kategoriemi. */
export function todayLayout(window: TestWindow, language: Language = 'cs'): MenuLayout {
  return menuLayoutFor(viewportOf(window), {
    categoryTitles: todayCategoryTitles(language),
    tileCount: GAMES.length,
  });
}

/**
 * Kategorie dnešního menu při posunu řady `offset`. Když se kategorie
 * vejdou (`maxOffset` 0), jsou to celé plochy a platí pro ně všechna
 * pravidla bez výjimky. Když se nevejdou (telefon na výšku od 3. kategorie,
 * rozhodnutí vlastníka k #88), řada se posouvá a měří se viditelná část
 * v ořezu řady stejně jako u posouvání (#82): smí být u okraje volné
 * plochy (`minEdge` 0 px), do plochy se vejít musí. Mezery 8 px od lišty
 * a mřížky se hlídají dál bez výjimky (dnešní rozložení je splní).
 */
function todayCategoryItems(
  layout: MenuLayout,
  titles: readonly string[],
  offset: number,
): LayoutItem[] {
  const scrolls = layout.categoryScroll.maxOffset > 0;
  return layout.categories.flatMap((category, index): LayoutItem[] => {
    const name = `kategorie ${titles[index] ?? index + 1}`;
    const pill = shiftCategory(layout, category.pill, offset);
    const texts: LayoutText[] = [
      { text: titles[index] ?? '', fontSize: layout.categoryFontSize, box: pill },
    ];
    if (!scrolls) {
      return [{ name, box: category.hit, tappable: true, texts }];
    }
    return scrolledItem(
      name,
      shiftCategory(layout, category.hit, offset),
      layout.categoryScroll.clip,
      texts,
    );
  });
}

/**
 * Zkoušené posuny dnešní řady kategorií: bez posouvání jen začátek, jinak
 * začátek, půlka, konec a posuny, po kterých je každá kategorie celá vidět.
 */
function todayCategoryOffsets(layout: MenuLayout, titles: readonly string[]): Offset[] {
  const { maxOffset } = layout.categoryScroll;
  const listed = offsetsOf(maxOffset, LIST_OFFSET_FRACTIONS);
  if (maxOffset === 0) {
    return listed;
  }
  const reach = reachOffsets(
    maxOffset,
    layout.categories.map((category, index) => ({
      name: `kategorie ${titles[index] ?? index + 1}`,
      end: categoryEnd(layout, category.hit),
    })),
    categoryEnd(layout, layout.categoryScroll.viewport),
    listed,
  );
  return [...listed, ...reach];
}

/**
 * Dnešní menu se skutečným seznamem her. Když se dlaždice vejdou, jsou to
 * celé plochy a platí pro ně všechna pravidla bez výjimky. Když se
 * nevejdou (s přibývajícími hrami na nízkých telefonech, #213), mřížka se
 * posouvá (#69, #156 AC2) a měří se viditelná část v ořezu mřížky stejně
 * jako u pár her (`fewGamesScene`, #82): při zkoušených posunech mřížky
 * a při posunech, po kterých je každá dlaždice celá vidět.
 */
export function gridScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return LANGUAGES.flatMap((language) =>
    windows.flatMap((window): LayoutScene[] => {
      const layout = todayLayout(window, language);
      const titles = todayCategoryTitles(language);
      const categoriesScroll = layout.categoryScroll.maxOffset > 0;
      const gridScrolls = layout.gridScroll.maxOffset > 0;
      const tilesAt = (gridOffset: number): LayoutItem[] =>
        layout.tiles.flatMap((tile, index): LayoutItem[] => {
          const game = GAMES[index];
          const name = `dlaždice ${game?.id ?? index + 1}`;
          const texts: LayoutText[] = [
            {
              text: menuText(game?.titleKey ?? '', language) ?? '',
              fontSize: layout.tileTitleFontSize,
            },
          ];
          if (!gridScrolls) {
            return [{ name, box: tile, tappable: true, texts }];
          }
          return scrolledItem(name, shiftY(tile, gridOffset), layout.gridScroll.clip, texts);
        });
      const scene = (gridOffset: Offset, categoryOffset: Offset): LayoutScene => ({
        label:
          `mřížka her a kategorie, ${window.name}, ${language}` +
          (categoriesScroll ? `, kategorie ${categoryOffset.name}` : '') +
          (gridScrolls ? `, mřížka ${gridOffset.name}` : ''),
        free: freeAreaOf(window),
        items: [
          ...barItems(layout, LANGUAGES),
          ...pickerButtonItems(layout, titles),
          ...todayCategoryItems(layout, titles, categoryOffset.value),
          ...tilesAt(gridOffset.value),
        ],
        ...(gridScrolls ? { minGap: scrolledGap } : {}),
      });
      const gridOffsets = offsetsOf(layout.gridScroll.maxOffset, GRID_OFFSET_FRACTIONS);
      const gridStart = gridOffsets[0] as Offset;
      const tileReach = reachOffsets(
        layout.gridScroll.maxOffset,
        layout.tiles.map((tile, index) => ({
          name: `dlaždice ${GAMES[index]?.id ?? index + 1}`,
          end: tile.bottom,
        })),
        layout.gridScroll.viewport.bottom,
        gridOffsets,
      );
      return [
        ...todayCategoryOffsets(layout, titles).map((categoryOffset) =>
          scene(gridStart, categoryOffset),
        ),
        ...[...gridOffsets.slice(1), ...tileReach].map((gridOffset) =>
          scene(gridOffset, { name: 'na začátku', value: 0 }),
        ),
      ];
    }),
  );
}

// ---------------------------------------------------------------------------
// Posouvání (40 her a 13 kategorií, #69)
// ---------------------------------------------------------------------------

/** Počty her vybrané kategorie ve zkušebním menu se 40 hrami. */
export const SCROLL_CONTENTS: ReadonlyArray<{ readonly name: string; readonly count: number }> = [
  { name: `${MANY_GAMES_COUNT} her ve „Vše“`, count: MANY_GAMES_COUNT },
  { name: '4 hry v kategorii', count: 4 },
  { name: '1 hra v kategorii', count: 1 },
];

function scrollScene(
  window: TestWindow,
  contentName: string,
  layout: MenuLayout,
  gridOffset: Offset,
  categoryOffset: Offset,
): LayoutScene {
  const categories = layout.categories.flatMap((category, index) => {
    const title = MANY_MENU_CATEGORY_TITLES[index] ?? '';
    return scrolledItem(
      `kategorie ${title}`,
      shiftCategory(layout, category.hit, categoryOffset.value),
      layout.categoryScroll.clip,
      [
        {
          text: title,
          fontSize: layout.categoryFontSize,
          box: shiftCategory(layout, category.pill, categoryOffset.value),
        },
      ],
    );
  });
  const tiles = layout.tiles.flatMap((tile, index) => {
    const game = MANY_GAMES[index];
    return scrolledItem(
      `dlaždice ${index + 1}`,
      shiftY(tile, gridOffset.value),
      layout.gridScroll.clip,
      [{ text: MANY_TEXTS_CS[game?.titleKey ?? ''] ?? '', fontSize: layout.tileTitleFontSize }],
    );
  });
  return {
    label:
      `posouvání, ${window.name}, ${contentName}, ` +
      `mřížka ${gridOffset.name}, kategorie ${categoryOffset.name}`,
    free: freeAreaOf(window),
    items: [
      ...barItems(layout, LANGUAGES),
      ...pickerButtonItems(layout, MANY_MENU_CATEGORY_TITLES),
      ...categories,
      ...tiles,
    ],
    minGap: scrolledGap,
  };
}

/** Konec kategorie ve směru posouvání (řada vpravo, sloupec dole). */
function categoryEnd(layout: MenuLayout, box: MenuBox): number {
  return layout.categoryDirection === 'row' ? box.right : box.bottom;
}

/** Lišta, kategorie, nebo mřížka: do které části menu prvek patří. */
function partOf(item: LayoutItem): 'lišta' | 'kategorie' | 'mřížka' | 'jiné' {
  if (BAR_NAMES.some((name) => item.name.startsWith(name))) {
    return 'lišta';
  }
  // Tlačítko výběru kategorie je na místě dřívější řady kategorií (#95).
  if (item.name === PICKER_BUTTON) {
    return 'kategorie';
  }
  if (item.whole === undefined) {
    return 'jiné';
  }
  return item.name.startsWith('kategorie') ? 'kategorie' : 'mřížka';
}

/**
 * Mezi posouvaným obsahem a lištou nebo druhou posouvanou plochou se
 * hlídá jen 0 px (nic se nepřekrývá, nic nezajede pod lištu), o 8 px
 * rozhodne vlastník (viz začátek souboru). Uvnitř jedné posouvané plochy
 * platí 8 px.
 */
function scrolledGap(first: LayoutItem, second: LayoutItem): number | undefined {
  const parts = [partOf(first), partOf(second)];
  const scrolled = parts.filter((part) => part === 'kategorie' || part === 'mřížka');
  if (scrolled.length === 0 || parts[0] === parts[1]) {
    return undefined;
  }
  return parts.includes('jiné') ? undefined : 0;
}

export function scrollScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return SCROLL_CONTENTS.flatMap(({ name, count }) =>
    windows.flatMap((window) => {
      const layout = manyGamesLayout(window, count);
      const gridOffsets = offsetsOf(layout.gridScroll.maxOffset, GRID_OFFSET_FRACTIONS);
      const categoryOffsets = offsetsOf(layout.categoryScroll.maxOffset, LIST_OFFSET_FRACTIONS);
      const [gridStart, categoryStart] = [gridOffsets[0], categoryOffsets[0]] as [Offset, Offset];
      const crossed = gridOffsets.flatMap((gridOffset) =>
        categoryOffsets.map((categoryOffset) =>
          scrollScene(window, name, layout, gridOffset, categoryOffset),
        ),
      );
      // Posuny, po kterých je každá dlaždice a kategorie celá vidět.
      const tileReach = reachOffsets(
        layout.gridScroll.maxOffset,
        layout.tiles.map((tile, index) => ({ name: `dlaždice ${index + 1}`, end: tile.bottom })),
        layout.gridScroll.viewport.bottom,
        gridOffsets,
      ).map((gridOffset) => scrollScene(window, name, layout, gridOffset, categoryStart));
      const categoryReach = reachOffsets(
        layout.categoryScroll.maxOffset,
        layout.categories.map((category, index) => ({
          name: `kategorie ${MANY_MENU_CATEGORY_TITLES[index] ?? index + 1}`,
          end: categoryEnd(layout, category.hit),
        })),
        categoryEnd(layout, layout.categoryScroll.viewport),
        categoryOffsets,
      ).map((categoryOffset) => scrollScene(window, name, layout, gridStart, categoryOffset));
      return [...crossed, ...tileReach, ...categoryReach];
    }),
  );
}

// ---------------------------------------------------------------------------
// Pár her: 1 až 12 her, větší dlaždice uprostřed (#156 AC4)
// ---------------------------------------------------------------------------

/** Okna, ve kterých #156 zkouší pravidla: okna menu a okna z plochy (#78). */
export const FEW_GAMES_WINDOWS: readonly TestWindow[] = [...MENU_WINDOWS, ...HOME_SCREEN_WINDOWS];

/** Obsah menu s pár hrami: „Vše“ se všemi hrami a vybraná kategorie s jednou hrou. */
export function fewGamesContents(
  gameCount: number,
): ReadonlyArray<{ readonly name: string; readonly selectedCount: number }> {
  return [
    { name: `${gameCount} her ve „Vše“`, selectedCount: gameCount },
    { name: `${gameCount} her, vybraná kategorie s 1 hrou`, selectedCount: 1 },
  ];
}

/**
 * Jeden případ menu s pár hrami (#156). Když se mřížka neposouvá, jsou
 * dlaždice celé plochy a platí pro ně pravidla bez výjimky (8 px od lišty,
 * kategorií i výběru kategorie). Když se posouvá (AC2, jako dnes), měří se
 * viditelná část v ořezu mřížky s výjimkou z #82 (0 px od lišty
 * a kategorií). Kategorie jako u dnešního menu (`todayCategoryItems`).
 */
function fewGamesScene(
  window: TestWindow,
  contentName: string,
  layout: MenuLayout,
  gridOffset: Offset,
  categoryOffset: Offset,
): LayoutScene {
  const titles = MANY_MENU_CATEGORY_TITLES.slice(0, layout.categories.length);
  const pickerTitles = MANY_MENU_CATEGORY_TITLES.slice(0, layout.categoryPicker?.rows.length ?? 0);
  const scrolls = layout.gridScroll.maxOffset > 0;
  const tiles = layout.tiles.flatMap((tile, index): LayoutItem[] => {
    const name = `dlaždice ${index + 1}`;
    const texts: LayoutText[] = [
      {
        text: MANY_TEXTS_CS[MANY_GAMES[index]?.titleKey ?? ''] ?? '',
        fontSize: layout.tileTitleFontSize,
      },
    ];
    if (!scrolls) {
      return [{ name, box: tile, tappable: true, texts }];
    }
    return scrolledItem(name, shiftY(tile, gridOffset.value), layout.gridScroll.clip, texts);
  });
  return {
    label:
      `pár her (#156), ${window.name}, ${contentName}, ` +
      `mřížka ${gridOffset.name}, kategorie ${categoryOffset.name}`,
    free: freeAreaOf(window),
    items: [
      ...barItems(layout, LANGUAGES),
      ...pickerButtonItems(layout, pickerTitles),
      ...todayCategoryItems(layout, titles, categoryOffset.value),
      ...tiles,
    ],
    minGap: scrolledGap,
  };
}

/**
 * Menu s 1 až 12 hrami ve všech oknech (#156 AC4): „Vše“ i vybraná
 * kategorie, při zkoušených posunech mřížky a kategorií a při posunech,
 * po kterých je každá dlaždice a kategorie celá vidět.
 */
export function fewGamesScenes(windows: readonly TestWindow[] = FEW_GAMES_WINDOWS): LayoutScene[] {
  return windows.flatMap((window) =>
    FEW_GAME_COUNTS.flatMap((gameCount) =>
      fewGamesContents(gameCount).flatMap(({ name, selectedCount }) => {
        const layout = fewGamesLayout(window, gameCount, selectedCount);
        const titles = MANY_MENU_CATEGORY_TITLES.slice(0, layout.categories.length);
        const gridOffsets = offsetsOf(layout.gridScroll.maxOffset, GRID_OFFSET_FRACTIONS);
        const categoryOffsets = offsetsOf(layout.categoryScroll.maxOffset, LIST_OFFSET_FRACTIONS);
        const [gridStart, categoryStart] = [gridOffsets[0], categoryOffsets[0]] as [Offset, Offset];
        const scene = (gridOffset: Offset, categoryOffset: Offset): LayoutScene =>
          fewGamesScene(window, name, layout, gridOffset, categoryOffset);
        const crossed = gridOffsets.flatMap((gridOffset) =>
          categoryOffsets.map((categoryOffset) => scene(gridOffset, categoryOffset)),
        );
        const tileReach = reachOffsets(
          layout.gridScroll.maxOffset,
          layout.tiles.map((tile, index) => ({ name: `dlaždice ${index + 1}`, end: tile.bottom })),
          layout.gridScroll.viewport.bottom,
          gridOffsets,
        ).map((gridOffset) => scene(gridOffset, categoryStart));
        const categoryReach = reachOffsets(
          layout.categoryScroll.maxOffset,
          layout.categories.map((category, index) => ({
            name: `kategorie ${titles[index] ?? index + 1}`,
            end: categoryEnd(layout, category.hit),
          })),
          categoryEnd(layout, layout.categoryScroll.viewport),
          categoryOffsets,
        ).map((categoryOffset) => scene(gridStart, categoryOffset));
        return [...crossed, ...tileReach, ...categoryReach];
      }),
    ),
  );
}

// ---------------------------------------------------------------------------
// Nabídka jazyků (#70)
// ---------------------------------------------------------------------------

export const LANGUAGE_CASES: ReadonlyArray<{
  readonly name: string;
  readonly names: readonly string[];
  readonly codes: readonly string[];
}> = [
  { name: 'dnešní jazyky', names: TODAY_LANGUAGE_NAMES, codes: LANGUAGES },
  { name: '12 jazyků', names: MANY_LANGUAGE_LIST, codes: MANY_LANGUAGE_CODES },
];

export function languageLayout(window: TestWindow, names: readonly string[]): MenuLayout {
  return manyGamesLayout(window, MANY_GAMES_COUNT, names);
}

export function languageScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return LANGUAGE_CASES.flatMap(({ name, names, codes }) =>
    windows.flatMap((window) => {
      const layout = languageLayout(window, names);
      const panel = layout.languagePanel;
      const fractions = offsetsOf(panel.list.maxOffset, LIST_OFFSET_FRACTIONS);
      const reach = reachOffsets(
        panel.list.maxOffset,
        panel.rows.map((row, index) => ({
          name: `jazyk ${names[index] ?? index + 1}`,
          end: row.bottom,
        })),
        panel.list.viewport.bottom,
        fractions,
      );
      return [...fractions, ...reach].map((offset): LayoutScene => ({
        label: `nabídka jazyků, ${window.name}, ${name}, seznam ${offset.name}`,
        free: freeAreaOf(window),
        items: [...barItems(layout, codes), ...languagePanelItems(panel, names, offset.value)],
        mayOverlap: onCard(LANGUAGE_CARD),
      }));
    }),
  );
}

// ---------------------------------------------------------------------------
// Výběr profilu (#72 AC1, AC4)
// ---------------------------------------------------------------------------

export const PICKER_CASES: ReadonlyArray<{
  readonly name: string;
  readonly count: number;
  readonly add: boolean;
}> = [
  { name: '6 profilů bez „+“', count: 6, add: false },
  { name: '5 profilů a „+“', count: 5, add: true },
  { name: '2 profily a „+“', count: 2, add: true },
];

export function pickerLayout(window: TestWindow, profileCount: number, showAdd: boolean) {
  return profilePickerLayoutFor(viewportOf(window), {
    profileCount,
    showAdd,
    languageNames: TODAY_LANGUAGE_NAMES,
  });
}

export function pickerScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return PICKER_CASES.flatMap(({ name, count, add }) =>
    windows.flatMap((window): LayoutScene[] => {
      const layout = pickerLayout(window, count, add);
      const free = freeAreaOf(window);
      const symbol = (): LayoutText[] => [
        { text: 'W', fontSize: layout.symbolFontSize, charWidth: WIDE_LETTER },
      ];
      const languageButton: LayoutItem = {
        name: 'tlačítko jazyka',
        box: layout.languageSlot,
        tappable: true,
        texts: codeTexts(LANGUAGES, layout.languageButtonFontSize),
      };
      const profiles = layout.profiles.flatMap((slot, index): LayoutItem[] => [
        {
          name: `kolečko ${index + 1}`,
          box: slot.circle,
          tappable: true,
          texts: symbol(),
        },
        {
          name: `přezdívka ${index + 1}`,
          box: slot.nickname,
          texts: [
            {
              text: WIDEST_NICKNAME,
              fontSize: layout.nicknameFontSize,
              charWidth: WIDE_LETTER,
              maxLines: layout.nicknameMaxLines,
              lineHeight: NICKNAME_LINE_HEIGHT,
              // Přezdívka pod kolečkem se měří bez rezervy, přesně podle #72 AC4.
              padding: 0,
            },
          ],
        },
      ]);
      const addButton: LayoutItem[] =
        layout.add === null
          ? []
          : [{ name: '„+“', box: layout.add, tappable: true, texts: symbol() }];
      return [
        {
          label: `výběr profilu, ${window.name}, ${name}`,
          free,
          items: [languageButton, ...profiles, ...addButton],
        },
        {
          label: `výběr profilu, ${window.name}, ${name}, otevřená nabídka jazyků`,
          free,
          items: [
            languageButton,
            ...languagePanelItems(layout.languagePanel, TODAY_LANGUAGE_NAMES, 0),
          ],
          mayOverlap: onCard(LANGUAGE_CARD),
        },
      ];
    }),
  );
}

// ---------------------------------------------------------------------------
// Formulář profilu (#72 AC2–AC4, koš z #73 AC2)
// ---------------------------------------------------------------------------

export type FormStep = 'základní vrstva' | 'diakritika' | 'barva' | 'barva s košem';
export const FORM_STEPS: readonly FormStep[] = [
  'základní vrstva',
  'diakritika',
  'barva',
  'barva s košem',
];

export function nicknameLayout(window: TestWindow, layer: LetterLayer): NicknameStepLayout {
  return nicknameStepLayoutFor(viewportOf(window), { layer });
}

export function colorLayout(window: TestWindow, withTrash = false): ColorStepLayout {
  return colorStepLayoutFor(viewportOf(window), { withTrash });
}

function keyName(key: LetterKey): string {
  if (key.kind === 'letter') {
    return `klávesa ${key.letter}`;
  }
  return key.kind === 'switch' ? 'přepínač vrstvy' : '⌫';
}

/** Nadpis a počítadlo kroku, kde na ně je místo. */
function headingItems(
  layout: NicknameStepLayout | ColorStepLayout,
  titleKey: string,
  language: Language,
): LayoutItem[] {
  const items: LayoutItem[] = [];
  if (layout.title !== null) {
    items.push({
      name: 'nadpis',
      box: layout.title,
      texts: [{ text: menuText(titleKey, language) ?? '', fontSize: layout.titleFontSize }],
    });
  }
  if (layout.stepCounter !== null) {
    items.push({ name: 'počítadlo kroků', box: layout.stepCounter });
  }
  return items;
}

function nicknameStepItems(window: TestWindow, layer: LetterLayer, language: Language) {
  const layout = nicknameLayout(window, layer);
  const keys = letterKeys(layer);
  const keyItems = layout.keys.map((box, index): LayoutItem => ({
    name: keyName(keys[index] ?? { kind: 'backspace' }),
    box,
    tappable: true,
    texts: [
      { text: 'W', fontSize: layout.keyFontSize, charWidth: WIDE_LETTER },
      { text: 'ÁČ', fontSize: layout.keyFontSize },
    ],
  }));
  return [
    ...keyItems,
    {
      name: 'pole přezdívky',
      box: layout.field,
      texts: [{ text: WIDEST_NICKNAME, fontSize: layout.fieldFontSize, charWidth: WIDE_LETTER }],
    },
    { name: 'zpět', box: layout.back, tappable: true },
    { name: '→', box: layout.next, tappable: true },
    // Kolečko upravovaného profilu (#161) je jen obrázek, ťukací plocha to není.
    {
      name: 'kolečko profilu',
      box: layout.badge,
      texts: [{ text: 'W', fontSize: layout.badgeSymbolFontSize, charWidth: WIDE_LETTER }],
    },
    ...headingItems(layout, NICKNAME_TITLE_KEY, language),
  ];
}

function colorStepItems(window: TestWindow, withTrash: boolean, language: Language) {
  const layout = colorLayout(window, withTrash);
  const trash: LayoutItem[] =
    layout.trash === null ? [] : [{ name: 'koš', box: layout.trash, tappable: true }];
  return [
    {
      name: 'náhled kolečka',
      box: layout.preview,
      texts: [{ text: 'W', fontSize: layout.previewSymbolFontSize, charWidth: WIDE_LETTER }],
    },
    {
      name: 'přezdívka',
      box: layout.nickname,
      texts: [{ text: WIDEST_NICKNAME, fontSize: layout.nicknameFontSize, charWidth: WIDE_LETTER }],
    },
    ...layout.swatches.map((box, index): LayoutItem => ({
      name: `barva ${index + 1}`,
      box,
      tappable: true,
    })),
    { name: 'zpět', box: layout.back, tappable: true },
    { name: '✓', box: layout.save, tappable: true },
    ...trash,
    ...headingItems(layout, COLOR_TITLE_KEY, language),
  ];
}

export function formStepItems(
  window: TestWindow,
  step: FormStep,
  language: Language,
): LayoutItem[] {
  switch (step) {
    case 'základní vrstva':
      return nicknameStepItems(window, 'base', language);
    case 'diakritika':
      return nicknameStepItems(window, 'accents', language);
    case 'barva':
      return colorStepItems(window, false, language);
    case 'barva s košem':
      return colorStepItems(window, true, language);
  }
}

export function formScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return LANGUAGES.flatMap((language) =>
    FORM_STEPS.flatMap((step) =>
      windows.map((window): LayoutScene => ({
        label: `formulář profilu, ${window.name}, ${step}, ${language}`,
        free: freeAreaOf(window),
        items: formStepItems(window, step, language),
      })),
    ),
  );
}

// ---------------------------------------------------------------------------
// Potvrzení smazání (#73 AC2)
// ---------------------------------------------------------------------------

export function deleteScenes(windows: readonly TestWindow[] = MENU_WINDOWS): LayoutScene[] {
  return LANGUAGES.flatMap((language) =>
    windows.map((window): LayoutScene => {
      const layout = deleteConfirmLayoutFor(viewportOf(window));
      const text = (key: string, fontSize: number): LayoutText[] => [
        { text: menuText(key, language) ?? '', fontSize },
      ];
      return {
        label: `smazání profilu, ${window.name}, ${language}`,
        free: freeAreaOf(window),
        items: [
          { name: DELETE_CARD, box: layout.panel },
          {
            name: 'náhled kolečka',
            box: layout.preview,
            texts: [{ text: 'W', fontSize: layout.previewSymbolFontSize, charWidth: WIDE_LETTER }],
          },
          {
            name: 'přezdívka',
            box: layout.nickname,
            texts: [
              { text: WIDEST_NICKNAME, fontSize: layout.nicknameFontSize, charWidth: WIDE_LETTER },
            ],
          },
          {
            name: 'otázka',
            box: layout.question,
            texts: text(QUESTION_KEY, layout.questionFontSize),
          },
          {
            name: '„Smazat“',
            box: layout.confirm,
            tappable: true,
            texts: text(CONFIRM_KEY, layout.buttonFontSize),
          },
          {
            name: '„Zpět“',
            box: layout.cancel,
            tappable: true,
            texts: text(CANCEL_KEY, layout.buttonFontSize),
          },
        ],
        mayOverlap: onCard(DELETE_CARD),
      };
    }),
  );
}

// ---------------------------------------------------------------------------
// Testy pravidel a počtu kombinací (AC1, AC4)
// ---------------------------------------------------------------------------

/**
 * Všechny obrazovky menu v zadaných oknech (#78 AC3), podle názvu obrazovky.
 */
export function menuScenesIn(
  windows: readonly TestWindow[],
): Readonly<Record<string, () => LayoutScene[]>> {
  return {
    'mřížka her a kategorie': () => gridScenes(windows),
    'posouvání mřížky a kategorií': () => scrollScenes(windows),
    'nabídka jazyků': () => languageScenes(windows),
    'výběr profilu': () => pickerScenes(windows),
    'formulář profilu': () => formScenes(windows),
    'potvrzení smazání profilu': () => deleteScenes(windows),
    'výběr kategorie': () => categoryPickerScenes(windows),
  };
}

/**
 * Projde posouvané prvky `names` v případech jednoho okna a stavu (#82):
 * každý prvek musí být v každém případu (viditelný nebo skrytý, aby ho
 * pravidla 64 px a text změřila) a aspoň v jednom případu celý vidět.
 * Vrátí seznam problémů jako věty, prázdný znamená, že je všechno v pořádku.
 */
export function unseenElements(scenes: readonly LayoutScene[], names: readonly string[]): string[] {
  const isWhole = (item: LayoutItem): boolean =>
    !item.hidden && item.whole !== undefined && isInside(item.whole, item.box);
  return names.flatMap((name) => {
    const problems: string[] = [];
    const missing = scenes.find((scene) => !scene.items.some((item) => item.name === name));
    if (missing !== undefined) {
      problems.push(`${missing.label}: chybí ${name}`);
    }
    const seen = scenes.some((scene) =>
      scene.items.some((item) => item.name === name && isWhole(item)),
    );
    if (!seen) {
      problems.push(`${name} není celý vidět v žádném případu`);
    }
    return problems;
  });
}

const shown = (scene: LayoutScene): LayoutItem[] => scene.items.filter((item) => !item.hidden);
const drawn = (scene: LayoutScene): LayoutItem[] => shown(scene).filter((item) => !item.reserved);
const taps = (scene: LayoutScene): LayoutItem[] =>
  scene.items.filter((item) => item.tappable === true && !item.reserved);

/**
 * Použije se pravidlo na případ doopravdy? Případ se do počtu kombinací
 * (AC4) počítá, jen když má pravidlo co měřit: vidět aspoň jeden prvek
 * (vejde se, 4 px), aspoň dva prvky (překryv), aspoň jednu ťukací plochu
 * (64 px), aspoň dvě viditelné ťukací plochy (8 px) a aspoň jeden text.
 */
const RULE_APPLIES: Readonly<Record<string, (scene: LayoutScene) => boolean>> = {
  'vejde se do okna i mimo výřez': (scene) => drawn(scene).length > 0,
  'nic se nepřekrývá': (scene) => shown(scene).length > 1,
  'ťukací plocha aspoň 64 px': (scene) => taps(scene).length > 0,
  'mezera mezi plochami aspoň 8 px': (scene) =>
    taps(scene).filter((item) => !item.hidden).length > 1,
  'aspoň 4 px od okraje': (scene) => drawn(scene).length > 0,
  'text se vejde do své plochy': (scene) =>
    scene.items.some((item) => (item.texts ?? []).length > 0),
};

/**
 * Pro obrazovku přidá jeden test na každé pravidlo (AC1): v cyklu projde
 * všechny případy a zpráva při selhání řekne obrazovku, okno, stav
 * a prvek. Druhý blok porovná počet různých případů, na které se pravidlo
 * opravdu použije, s počtem kombinací
 * (obrazovka × okno × stav), které pravidlo hlídalo před #82 (AC4).
 */
export function describeLayoutRules(
  screenTitle: string,
  buildScenes: () => LayoutScene[],
  todayCombinations: Readonly<Record<string, number>>,
): void {
  let cached: LayoutScene[] | undefined;
  const scenes = (): LayoutScene[] => {
    cached ??= buildScenes();
    return cached;
  };

  describe(`#82 AC1: ${screenTitle} dodrží společná pravidla v každém okně a stavu`, () => {
    for (const [ruleName, rule] of Object.entries(MENU_LAYOUT_RULES)) {
      it(`${ruleName}`, () => {
        for (const scene of scenes()) {
          expect(rule(scene), scene.label).toEqual([]);
        }
      });
    }
  });

  describe(`#82 AC4: ${screenTitle} projde aspoň tolik kombinací jako testy před #82`, () => {
    for (const ruleName of MENU_RULE_NAMES) {
      it(`${ruleName}: aspoň ${todayCombinations[ruleName] ?? '?'} různých kombinací, na které se pravidlo použije`, () => {
        const today = todayCombinations[ruleName];
        const applies = RULE_APPLIES[ruleName];
        expect(today, ruleName).toBeDefined();
        expect(applies, ruleName).toBeDefined();
        const labels = scenes()
          .filter((scene) => applies?.(scene) ?? false)
          .map((scene) => scene.label);
        expect(new Set(labels).size, 'každý případ je jiná kombinace').toBe(labels.length);
        expect(labels.length).toBeGreaterThanOrEqual(today ?? Infinity);
      });
    }
  });
}
