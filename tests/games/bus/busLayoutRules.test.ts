import { afterEach, describe, expect, it } from 'vitest';

import { layoutBusScreen } from '../../../src/games/bus/logic/busLayout';
import { ANSWER_INPUT_OPTIONS, MAX_NUMBER_OPTIONS } from '../../../src/games/bus/logic/busSettings';
import type { BusSettings } from '../../../src/games/bus/logic/busSettings';
import type { BusScreenLayout, Rect, TextArea } from '../../../src/games/bus/logic/busLayout';
import { STREET_IMAGE, stopSignBox } from '../../../src/games/bus/logic/busStage';
import { MAX_CHANGE } from '../../../src/games/bus/logic/busStops';
import { changeLabel } from '../../../src/games/bus/logic/theme';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { settingsGearFor } from '../../../src/shared/logic/settingsGear';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import { LANGUAGES, selectLanguage } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { HOME_SCREEN_WINDOWS, LAYOUT_RULES } from '../../shared/layoutRules';
import type { LayoutItem, LayoutScene } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  NO_NOTCH,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  freeAreaOf,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';

/**
 * Testy k #202 AC7, #205, #209 a #210: rozložení Autobusu na iPadu, telefonu na šířku
 * i na výšku jako pravidla v cyklu přes zkušební okna a oba jazyky
 * (obrazovka hry texty nemá, „−3“, „+2“ a číslice jsou symboly, rozložení
 * musí v každém jazyce vyjít stejně). Společná pravidla: vejde se do okna
 * i mimo výřez, nic se nepřekrývá (ani s domečkem a rohem kolečka),
 * tlačítka číselníku aspoň 64 px (kromě výjimky z 2026-11-30 níž), mezi
 * nimi aspoň 8 px a aspoň 4 px od okraje. Příklad nikde není (#205 AC1); čísla zastávky „−N“ a „+N“
 * (u smíšené zastávky vedle sebe, #209) a štítek s počtem lidí (#210) jsou ve
 * scéně nad okny s cestujícími, mimo značku zastávky, navzájem se
 * nepřekrývají (jsou vidět zároveň) a jsou dost velké.
 *
 * #206: každé pravidlo platí pro každé nastavení: do 10 i do 20 (patrový
 * autobus s 20 místy, číselník 0 až 20) a s číselníkem i s okénky na psaní.
 */

/** Rozsah do 20 s číselníkem (#206 AC3). */
const BIG_KEYPAD: BusSettings = { maxNumber: 20, answerInput: 'keypad' };

/**
 * Výjimka z 64 px (rozhodnutí vlastníka 2026-11-30, #206): do 20
 * s číselníkem na nejmenších telefonech, kde by s 64px tlačítky okna
 * autobusu měla méně než 34 px. Tlačítka tam mají aspoň 48 px (jako tečky
 * z #54) a co nejvíc, aby okna měla aspoň 34 px a odznaky 22 px
 * (`busStage.test.ts`). Jinde mají tlačítka dál aspoň 64 px.
 */
const SMALL_KEYS_WINDOWS = [
  '744×296 nejmenší telefon',
  '800×300 Samsung s Chromem',
  '844×340 iPhone se Safari',
  '360×620 nejmenší telefon na výšku',
];
const MIN_EXCEPTION_KEY_CSS = 48;

function hasSmallKeys(window: TestWindow, settings: BusSettings): boolean {
  return (
    SMALL_KEYS_WINDOWS.includes(window.name) &&
    settings.maxNumber === 20 &&
    settings.answerInput === 'keypad'
  );
}

/** Telefony na výšku (i okna na hraně). */
const PHONE_PORTRAIT_SCREENS = [...PHONE_PORTRAIT_WINDOWS, ...PHONE_PORTRAIT_EDGE_WINDOWS];

/**
 * Nízké telefony na výšku do 20 s číselníkem 5 × 5 (#206), výjimka
 * přijata (#210): štítek s počtem lidí (#210, dřív zelená odpověď)
 * je ve stejném řádku jako čísla zastávky a jeho písmo je menší než
 * číslice číselníku (32–37 px), jinak by se zmenšil autobus. Nad okny je
 * tam jen 42 px. Na 390 × 664 a 375 × 667 mají tlačítka 64 px a víc (bez
 * výjimky), na 360 × 620 ani s tlačítky 48 px se štítek do vlastního
 * řádku nevejde bez oken pod 34 px. Štítek bez obrysu dal proti zelené
 * odpovědi 31,6 px místo 28,7 px. Skutečně naměřené písmo v CSS px, pod
 * které se nesmí zhoršit.
 */
const COUNT_SMALL_PHONE_EXCEPTION: Readonly<Record<string, number>> = {
  'cs, 390×664 iPhone v Safari s lištou, do 20, keypad': 31.6,
  'en, 390×664 iPhone v Safari s lištou, do 20, keypad': 31.6,
  'cs, 375×667 iPhone SE, do 20, keypad': 31.6,
  'en, 375×667 iPhone SE, do 20, keypad': 31.6,
  'cs, 360×620 nejmenší telefon na výšku, do 20, keypad': 31.6,
  'en, 360×620 nejmenší telefon na výšku, do 20, keypad': 31.6,
};

/** Kolik tlačítek je v každé řadě číselníku shora dolů. */
function rowLengthsOf(layout: BusScreenLayout): number[] {
  const rows = new Map<number, number>();
  for (const key of layout.keys) {
    const top = Math.round(key.rect.top);
    rows.set(top, (rows.get(top) ?? 0) + 1);
  }
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, count]) => count);
}

/** Všechna nastavení: rozsah × způsob odpovědi (#206). */
const ALL_SETTINGS: readonly BusSettings[] = MAX_NUMBER_OPTIONS.flatMap((maxNumber) =>
  ANSWER_INPUT_OPTIONS.map((answerInput) => ({ maxNumber, answerInput })),
);

/** Okno mimo telefon i iPad: zmenšené zobrazení celé plochy 1024 × 768. */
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
  ...HOME_SCREEN_WINDOWS,
];

/** Ve zmenšeném zobrazení se jen kontroluje, že se všechno vejde a nepřekrývá. */
const SCALED_RULES = ['vejde se do okna i mimo výřez', 'nic se nepřekrývá'];

/** Číslice a symboly jsou tučné a široké asi 0,6 písma. */
const DIGIT_WIDTH = 0.6;

/** Nejmenší písmo „−N“ a „+N“ v CSS px: na iPadu 48 px (#209 AC5), na telefonu 28 px. */
const MIN_CHANGE_FONT_TABLET_CSS = 48;
const MIN_CHANGE_FONT_PHONE_CSS = 28;

afterEach(() => {
  selectLanguage('cs');
});

interface Screen {
  readonly label: string;
  readonly window: TestWindow;
  readonly area: GameArea;
  readonly settings: BusSettings;
  readonly layout: BusScreenLayout;
}

function screensOf(
  windows: readonly TestWindow[],
  settingsList: readonly BusSettings[] = ALL_SETTINGS,
): Screen[] {
  return windows.flatMap((window) =>
    LANGUAGES.flatMap((language: Language) =>
      settingsList.map((settings) => {
        selectLanguage(language);
        const area = gameAreaFor(viewportOf(window), 'fullWindow');
        return {
          label: `${language}, ${window.name}, do ${settings.maxNumber}, ${settings.answerInput}`,
          window,
          area,
          settings,
          layout: layoutBusScreen(area, settings),
        };
      }),
    ),
  );
}

/** Ovládání pod scénou nebo vedle ní: tlačítka číselníku, nebo okénka, smazání a ✓. */
function controlsOf(layout: BusScreenLayout): Array<{ name: string; rect: Rect }> {
  const writing = layout.writing;
  if (writing === null) {
    return layout.keys.map((key) => ({ name: `tlačítko ${key.value}`, rect: key.rect }));
  }
  return [
    { name: 'okénko desítek', rect: writing.boxes[0] },
    { name: 'okénko jednotek', rect: writing.boxes[1] },
    { name: 'smazat', rect: writing.clear },
    { name: '✓', rect: writing.confirm },
  ];
}

function cssOf(rect: Rect, area: GameArea): Box {
  return {
    left: area.offsetX + rect.left * area.scale,
    right: area.offsetX + (rect.left + rect.width) * area.scale,
    top: area.offsetY + rect.top * area.scale,
    bottom: area.offsetY + (rect.top + rect.height) * area.scale,
  };
}

/** Domeček a roh kolečka: vyhrazená místa, na která hra nic nekreslí. */
function corners(window: TestWindow): LayoutItem[] {
  const home = homeButtonFor(viewportOf(window));
  const gear = settingsGearFor(viewportOf(window));
  return [
    {
      name: 'domeček',
      reserved: true,
      box: {
        left: home.left,
        right: home.left + home.hitSize,
        top: home.top,
        bottom: home.top + home.hitSize,
      },
    },
    {
      name: 'roh kolečka',
      reserved: true,
      box: {
        left: window.width - gear.right - gear.hitSize,
        right: window.width - gear.right,
        top: gear.top,
        bottom: gear.top + gear.hitSize,
      },
    },
  ];
}

function sceneOf(screen: Screen): LayoutScene {
  const { layout, area, window } = screen;
  const size = layout.stars.starSize;
  const stars: LayoutItem[] = layout.stars.stars.map((star, index) => ({
    name: `hvězdička ${index + 1}`,
    box: cssOf(
      { left: star.x - size / 2, top: star.y - size / 2, width: size, height: size },
      area,
    ),
  }));
  return {
    label: screen.label,
    free:
      window === SCALED_WINDOW
        ? cssOf({ left: 0, top: 0, width: area.width, height: area.height }, area)
        : freeAreaOf(window),
    items: [
      ...corners(window),
      ...stars,
      { name: 'scéna s autobusem', box: cssOf(layout.stage.scene, area) },
      ...controlsOf(layout).map((control): LayoutItem => ({
        name: control.name,
        box: cssOf(control.rect, area),
        tappable: true,
        ...(hasSmallKeys(window, screen.settings) ? { minSide: MIN_EXCEPTION_KEY_CSS } : {}),
      })),
    ],
  };
}

const DEVICE_SCENES = screensOf(DEVICE_WINDOWS).map(sceneOf);
const SCALED_SCENES = screensOf([SCALED_WINDOW]).map(sceneOf);

describe('#202 AC7: rozložení dodrží společná pravidla v každém okně a jazyce', () => {
  for (const [name, rule] of Object.entries(LAYOUT_RULES)) {
    it(name, () => {
      for (const scene of DEVICE_SCENES) {
        expect(rule(scene), scene.label).toEqual([]);
      }
    });
  }

  it('ve zmenšeném zobrazení se všechno vejde a nic se nepřekrývá', () => {
    for (const name of SCALED_RULES) {
      const rule = LAYOUT_RULES[name];
      for (const scene of SCALED_SCENES) {
        expect(rule?.(scene), `${name}: ${scene.label}`).toEqual([]);
      }
    }
  });

  it('zkouší se iPad, telefon na šířku i na výšku a oba jazyky', () => {
    const modes = new Set(screensOf(DEVICE_WINDOWS).map((screen) => screen.area.mode));
    expect([...modes].sort()).toEqual(['phoneLandscape', 'phonePortrait', 'tablet']);
    expect(LANGUAGES).toEqual(expect.arrayContaining(['cs', 'en']));
  });
});

/** Kde jsou okna s cestujícími zaparkovaného autobusu (herní jednotky). */
function seatWindowsOf(layout: BusScreenLayout): Rect[] {
  const { bus, windows } = layout.stage;
  return windows.map((window) => ({
    ...window,
    left: bus.left + window.left,
    top: bus.top + window.top,
  }));
}

function inside(inner: Box, outer: Box): boolean {
  return (
    inner.left >= outer.left - 0.01 &&
    inner.right <= outer.right + 0.01 &&
    inner.top >= outer.top - 0.01 &&
    inner.bottom <= outer.bottom + 0.01
  );
}

function overlapsBox(first: Box, second: Box): boolean {
  return (
    first.left < second.right - 0.01 &&
    second.left < first.right - 0.01 &&
    first.top < second.bottom - 0.01 &&
    second.top < first.bottom - 0.01
  );
}

/** Plochy čísel zastávky nad dveřmi: jediné číslo a dvojice vedle sebe. */
function changeAreasOf(layout: BusScreenLayout): Array<{ name: string; area: TextArea }> {
  const { single, pair, fontSize } = layout.change;
  return [
    { name: 'jediné číslo zastávky', area: { box: single, fontSize } },
    { name: '„−N“ u smíšené zastávky', area: { box: pair[0], fontSize } },
    { name: '„+N“ u smíšené zastávky', area: { box: pair[1], fontSize } },
  ];
}

/** Plochy nad autobusem: čísla zastávky i štítek s počtem lidí. */
function calloutsOf(layout: BusScreenLayout): Array<{ name: string; area: TextArea }> {
  return [...changeAreasOf(layout), { name: 'štítek s počtem lidí', area: layout.count }];
}

describe('#205, #209, #210: čísla zastávky a počet lidí nad autobusem', () => {
  it('jsou celé ve scéně s autobusem', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      for (const { name, area } of calloutsOf(screen.layout)) {
        expect(inside(cssOf(area.box, screen.area), scene), `${screen.label}: ${name}`).toBe(true);
      }
    }
  });

  it('nezakryjí žádné okno s počítanými cestujícími (#209 AC5, #210 AC4)', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      for (const { name, area } of calloutsOf(screen.layout)) {
        const box = cssOf(area.box, screen.area);
        for (const [index, window] of seatWindowsOf(screen.layout).entries()) {
          expect(
            overlapsBox(box, cssOf(window, screen.area)),
            `${screen.label}: ${name} a okno ${index + 1}`,
          ).toBe(false);
        }
      }
    }
  });

  it('neleží přes značku zastávky v ulici (modré kolečko s autobusem, #209 AC5, #210 AC4)', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const sign = cssOf(stopSignBox(screen.layout.stage.background), screen.area);
      for (const { name, area } of calloutsOf(screen.layout)) {
        expect(
          overlapsBox(cssOf(area.box, screen.area), sign),
          `${screen.label}: ${name} a značka`,
        ).toBe(false);
      }
    }
  });

  it('i po posunutí ulice kvůli značce pokryje ulice celou scénu', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const { scene, background } = screen.layout.stage;
      const imageRight = background.x + STREET_IMAGE.width * background.scale;
      expect(background.x, screen.label).toBeLessThanOrEqual(scene.left + 0.01);
      expect(imageRight, screen.label).toBeGreaterThanOrEqual(scene.left + scene.width - 0.01);
      expect(background.crop.left * background.scale + background.x, screen.label).toBeCloseTo(
        scene.left,
      );
    }
  });

  it('jediné číslo stojí nad dveřmi a dvojice „−N  +N“ je nad dveřmi vedle sebe', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const { bus, door } = screen.layout.stage;
      const { single, pair } = screen.layout.change;
      const doorLeft = bus.left + door.left;
      const doorBottom = bus.top + door.top + door.height;
      for (const { name, area } of changeAreasOf(screen.layout)) {
        expect(area.box.top + area.box.height, `${screen.label}: ${name}`).toBeLessThanOrEqual(
          doorBottom,
        );
      }
      expect(single.left, screen.label).toBeLessThan(doorLeft + door.width);
      expect(single.left + single.width, screen.label).toBeGreaterThan(doorLeft);
      expect(pair[0].left, screen.label).toBeLessThan(doorLeft + door.width);
      expect(pair[1].left + pair[1].width, screen.label).toBeGreaterThan(doorLeft);
      expect(pair[0].top, `${screen.label}: v jedné řadě`).toBeCloseTo(pair[1].top);
    }
  });

  it('u smíšené zastávky je „−N“ vlevo a „+N“ vpravo a nepřekrývají se (#209 AC2)', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const [left, boarded] = screen.layout.change.pair;
      expect(left.left + left.width, screen.label).toBeLessThan(boarded.left);
      expect(overlapsBox(cssOf(left, screen.area), cssOf(boarded, screen.area)), screen.label).toBe(
        false,
      );
    }
  });

  it('štítek s počtem lidí nepřekryje čísla zastávky, protože jsou vidět zároveň (#210 AC4)', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const badge = cssOf(screen.layout.count.box, screen.area);
      for (const { name, area } of changeAreasOf(screen.layout)) {
        expect(
          overlapsBox(badge, cssOf(area.box, screen.area)),
          `${screen.label}: štítek a ${name}`,
        ).toBe(false);
      }
    }
  });

  it('počet lidí po správné odpovědi netvoří s „−N +N“ špatný příklad: je v jiném řádku, nebo dál než šířka dvou svých znaků (#210 AC2)', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const badge = cssOf(screen.layout.count.box, screen.area);
      const twoCharacters = 2 * DIGIT_WIDTH * screen.layout.count.fontSize * screen.area.scale;
      for (const { name, area } of changeAreasOf(screen.layout)) {
        const change = cssOf(area.box, screen.area);
        const otherRow = badge.bottom <= change.top + 0.01 || change.bottom <= badge.top + 0.01;
        const horizontalGap = Math.max(change.left - badge.right, badge.left - change.right);
        expect(
          otherRow || horizontalGap >= twoCharacters - 0.01,
          `${screen.label}: štítek a ${name} (mezera ${horizontalGap.toFixed(1)} px)`,
        ).toBe(true);
      }
    }
  });

  it('na iPadu a telefonu na výšku je štítek s počtem lidí v řádku nad čísly zastávky (do 20 na iPadu)', () => {
    const roomy = [
      ...IPAD_WINDOWS,
      ...PHONE_PORTRAIT_WINDOWS,
      ...PHONE_PORTRAIT_EDGE_WINDOWS,
      ...HOME_SCREEN_WINDOWS.filter((window) => window.height > 500),
    ];
    // Patrový autobus do 20 (#206) dává na telefonu přednost větším
    // cestujícím: v nízké scéně je štítek ve stejném řádku, ale daleko.
    const bigBusOnIpad = screensOf([...IPAD_WINDOWS, ...HOME_SCREEN_WINDOWS]).filter(
      (screen) => screen.area.mode === 'tablet' && screen.settings.maxNumber === 20,
    );
    const small = ALL_SETTINGS.filter((settings) => settings.maxNumber === 10);
    for (const screen of [...screensOf(roomy, small), ...bigBusOnIpad]) {
      if (screen.area.mode === 'phoneLandscape') {
        continue;
      }
      const badge = screen.layout.count.box;
      expect(badge.top + badge.height, screen.label).toBeLessThanOrEqual(
        screen.layout.change.single.top + 0.01,
      );
    }
  });

  it('čísla zastávky mají na iPadu písmo aspoň 48 px, na telefonu aspoň 28 px, a i „−5“ a „+5“ se vejdou (#209 AC5)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const font = screen.layout.change.fontSize * screen.area.scale;
      const min =
        screen.area.mode === 'tablet' ? MIN_CHANGE_FONT_TABLET_CSS : MIN_CHANGE_FONT_PHONE_CSS;
      expect(font, screen.label).toBeGreaterThanOrEqual(min);
      for (const { name, area } of changeAreasOf(screen.layout)) {
        const box = cssOf(area.box, screen.area);
        for (const label of [changeLabel('left', MAX_CHANGE), changeLabel('boarded', MAX_CHANGE)]) {
          expect(box.right - box.left, `${screen.label}: ${name} ${label}`).toBeGreaterThanOrEqual(
            [...label].length * DIGIT_WIDTH * font - 0.01,
          );
        }
        expect(box.bottom - box.top, `${screen.label}: ${name}`).toBeGreaterThanOrEqual(font);
      }
    }
  });

  it('počet lidí je velký: aspoň jako čísla zastávky, na iPadu aspoň 48 px a větší než čísla v číselníku, i „20“ se do štítku vejde (#210 AC4)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const { count, change, keyFontSize } = screen.layout;
      expect(count.fontSize, screen.label).toBeGreaterThanOrEqual(change.fontSize - 0.01);
      if (screen.area.mode === 'tablet') {
        expect(count.fontSize * screen.area.scale, screen.label).toBeGreaterThanOrEqual(
          MIN_CHANGE_FONT_TABLET_CSS,
        );
        expect(count.fontSize, screen.label).toBeGreaterThan(keyFontSize);
      }
      // Štítek je širší než dvě číslice, aby kolem nich zbyl bílý okraj.
      expect(count.box.width, screen.label).toBeGreaterThan(
        2 * DIGIT_WIDTH * count.fontSize + 0.01,
      );
      expect(count.box.height, screen.label).toBeGreaterThan(count.fontSize);
    }
  });
});

describe('#202 AC7: hierarchie obrazovky', () => {
  it('příklad nemá místo: scéna s autobusem sahá až k číselníku nebo okénkům (#205 AC1)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      const keysTop = Math.min(
        ...controlsOf(screen.layout).map((control) => cssOf(control.rect, screen.area).top),
      );
      const gap = screen.area.mode === 'tablet' ? 16 : 12;
      if (screen.layout.controlsPlace === 'beside') {
        // Číselník vedle scény (telefon na šířku, nízký iPad do 20): scéna sahá
        // ke spodnímu okraji a končí před ovládáním.
        const free = freeAreaOf(screen.window);
        const controlsLeft = Math.min(
          ...controlsOf(screen.layout).map((control) => cssOf(control.rect, screen.area).left),
        );
        expect(free.bottom - scene.bottom, screen.label).toBeLessThanOrEqual(24 + 0.01);
        expect(scene.right, screen.label).toBeLessThanOrEqual(controlsLeft);
      } else if (screen.area.mode === 'tablet') {
        expect(keysTop - scene.bottom, screen.label).toBeLessThanOrEqual(gap + 0.01);
      } else {
        expect(scene.bottom, screen.label).toBeLessThanOrEqual(keysTop);
      }
    }
  });

  it('číselník má tlačítka 0 až 10, do 20 tlačítka 0 až 20 (#206 AC3), na telefonu na výšku je dole pod scénou', () => {
    const keypads = ALL_SETTINGS.filter((settings) => settings.answerInput === 'keypad');
    for (const screen of screensOf(DEVICE_WINDOWS, keypads)) {
      expect(
        screen.layout.keys.map((key) => key.value),
        screen.label,
      ).toEqual(Array.from({ length: screen.settings.maxNumber + 1 }, (_, value) => value));
      expect(screen.layout.writing, screen.label).toBeNull();
      if (screen.area.mode === 'phonePortrait') {
        const scene = cssOf(screen.layout.stage.scene, screen.area);
        for (const key of screen.layout.keys) {
          expect(cssOf(key.rect, screen.area).top, screen.label).toBeGreaterThan(scene.bottom);
        }
      }
    }
  });

  it('do 20 je číselník na iPadu ve dvou řadách 0–10 a 11–20 (na nízkém iPadu vedle scény po 5) a na telefonu na výšku v řadách po 5 (#206 AC3)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS, [BIG_KEYPAD])) {
      const lengths = rowLengthsOf(screen.layout);
      if (screen.area.mode === 'tablet') {
        const expected = screen.layout.controlsPlace === 'below' ? [11, 10] : [5, 5, 5, 5, 1];
        expect(lengths, screen.label).toEqual(expected);
      } else if (screen.area.mode === 'phonePortrait') {
        expect(lengths, screen.label).toEqual([5, 5, 5, 5, 1]);
      }
    }
  });

  it('na iPadu 1180 px je číselník do 20 pod scénou, na nízkém iPadu 932 × 500 vedle ní, aby byl autobus větší', () => {
    for (const screen of screensOf([...IPAD_WINDOWS, JUST_ABOVE_LIMIT], [BIG_KEYPAD])) {
      const expected = screen.window === JUST_ABOVE_LIMIT ? 'beside' : 'below';
      expect(screen.layout.controlsPlace, screen.label).toBe(expected);
    }
  });

  it('do 20 má číselník na telefonu na šířku tlačítka 64 px (ve výjimce 48 až 63 px) s mezerou 8 px a co nejméně sloupců (další řada se pod roh nevejde)', () => {
    for (const screen of screensOf(PHONE_WINDOWS, [BIG_KEYPAD])) {
      const keys = screen.layout.keys.map((key) => cssOf(key.rect, screen.area));
      const size = (keys[0]?.right ?? 0) - (keys[0]?.left ?? 0);
      if (hasSmallKeys(screen.window, screen.settings)) {
        expect(size, screen.label).toBeGreaterThanOrEqual(MIN_EXCEPTION_KEY_CSS - 0.01);
        expect(size, screen.label).toBeLessThan(64);
      } else {
        expect(size, screen.label).toBeCloseTo(64, 1);
      }
      for (const key of keys) {
        expect(key.right - key.left, screen.label).toBeCloseTo(size, 1);
      }
      const pitch = size + 8;
      const lefts = [...new Set(keys.map((key) => Math.round(key.left)))].sort((a, b) => a - b);
      const tops = [...new Set(keys.map((key) => Math.round(key.top)))].sort((a, b) => a - b);
      expect((lefts[1] ?? 0) - (lefts[0] ?? 0), screen.label).toBeCloseTo(pitch, 0);
      expect((tops[1] ?? 0) - (tops[0] ?? 0), screen.label).toBeCloseTo(pitch, 0);
      const gear = settingsGearFor(viewportOf(screen.window));
      const cornerBottom = gear.top + gear.hitSize;
      expect((tops[0] ?? 0) - pitch, `${screen.label}: další řada`).toBeLessThan(cornerBottom);
    }
  });

  it('tlačítka číselníku mají aspoň 64 px, menší (aspoň 48 px) jen ve výjimce z 2026-11-30 na nejmenších telefonech do 20', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const smallKeys = hasSmallKeys(screen.window, screen.settings);
      const sizes = screen.layout.keys.map((key) => key.rect.width * screen.area.scale);
      const smallest = Math.min(...sizes);
      if (sizes.length === 0) {
        expect(smallKeys, screen.label).toBe(false);
        continue;
      }
      if (smallKeys) {
        expect(smallest, screen.label).toBeGreaterThanOrEqual(MIN_EXCEPTION_KEY_CSS - 0.01);
        expect(smallest, `${screen.label}: výjimka je potřeba`).toBeLessThan(64);
      } else {
        expect(smallest, screen.label).toBeGreaterThanOrEqual(64 - 0.01);
      }
    }
  });

  it('do 20 je na telefonu na výšku počet lidí aspoň tak velký jako číslice číselníku (kromě přijaté výjimky z #210)', () => {
    for (const screen of screensOf(PHONE_PORTRAIT_SCREENS, [BIG_KEYPAD])) {
      const floorCss =
        COUNT_SMALL_PHONE_EXCEPTION[screen.label] ?? screen.layout.keyFontSize * screen.area.scale;
      expect(screen.layout.count.fontSize * screen.area.scale, screen.label).toBeGreaterThanOrEqual(
        floorCss - 0.01,
      );
    }
  });
});

describe('#206 AC4: psaní prstem do dvou okének jako v Počítání', () => {
  const writingSettings = ALL_SETTINGS.filter((settings) => settings.answerInput === 'writing');

  it('místo číselníku jsou dvě stejná okénka vedle sebe (desítky vlevo), smazání a ✓', () => {
    for (const screen of screensOf(DEVICE_WINDOWS, writingSettings)) {
      const writing = screen.layout.writing;
      expect(writing, screen.label).not.toBeNull();
      expect(screen.layout.keys, screen.label).toEqual([]);
      if (writing === null) {
        continue;
      }
      const [tens, ones] = writing.boxes;
      expect(tens.left + tens.width, screen.label).toBeLessThan(ones.left);
      expect(tens.top, screen.label).toBeCloseTo(ones.top);
      expect(tens.width, screen.label).toBeCloseTo(ones.width);
    }
  });

  it('okénko na psaní má aspoň 150 px jako v Počítání', () => {
    for (const screen of screensOf(DEVICE_WINDOWS, writingSettings)) {
      for (const box of screen.layout.writing?.boxes ?? []) {
        const css = cssOf(box, screen.area);
        expect(css.right - css.left, screen.label).toBeGreaterThanOrEqual(150 - 0.01);
        expect(css.bottom - css.top, screen.label).toBeGreaterThanOrEqual(150 - 0.01);
      }
    }
  });

  it('okénka nezakryjí scénu s autobusem, ani čísla nad ním', () => {
    for (const screen of screensOf(DEVICE_WINDOWS, writingSettings)) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      for (const control of controlsOf(screen.layout)) {
        expect(
          overlapsBox(cssOf(control.rect, screen.area), scene),
          `${screen.label}: ${control.name}`,
        ).toBe(false);
      }
    }
  });
});
