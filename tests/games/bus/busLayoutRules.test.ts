import { afterEach, describe, expect, it } from 'vitest';

import { layoutBusScreen } from '../../../src/games/bus/logic/busLayout';
import type { BusScreenLayout, Rect, TextArea } from '../../../src/games/bus/logic/busLayout';
import { STREET_IMAGE, stopSignBox } from '../../../src/games/bus/logic/busStage';
import { CALLOUT_STYLE } from '../../../src/games/bus/logic/theme';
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
 * Testy k #202 AC7 a #205: rozložení Autobusu na iPadu, telefonu na šířku
 * i na výšku jako pravidla v cyklu přes zkušební okna a oba jazyky
 * (obrazovka hry texty nemá, „−1“, „+1“ a číslice jsou symboly, rozložení
 * musí v každém jazyce vyjít stejně). Společná pravidla: vejde se do okna
 * i mimo výřez, nic se nepřekrývá (ani s domečkem a rohem kolečka),
 * tlačítka číselníku aspoň 64 px, mezi nimi aspoň 8 px a aspoň 4 px od
 * okraje. Příklad nikde není (#205 AC1); „−1“, „+1“ a zelené číslo
 * odpovědi jsou ve scéně nad okny s cestujícími, mimo značku zastávky
 * a dost velké.
 */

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

/** Nejmenší písmo „−1“ a „+1“ v CSS px: na iPadu 48 px (#205 AC4), na telefonu 28 px. */
const MIN_CHANGE_FONT_TABLET_CSS = 48;
const MIN_CHANGE_FONT_PHONE_CSS = 28;

afterEach(() => {
  selectLanguage('cs');
});

interface Screen {
  readonly label: string;
  readonly window: TestWindow;
  readonly area: GameArea;
  readonly layout: BusScreenLayout;
}

function screensOf(windows: readonly TestWindow[]): Screen[] {
  return windows.flatMap((window) =>
    LANGUAGES.map((language: Language) => {
      selectLanguage(language);
      const area = gameAreaFor(viewportOf(window), 'fullWindow');
      return { label: `${language}, ${window.name}`, window, area, layout: layoutBusScreen(area) };
    }),
  );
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
      ...layout.keys.map((key): LayoutItem => ({
        name: `tlačítko ${key.value}`,
        box: cssOf(key.rect, area),
        tappable: true,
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

/** Plochy nad autobusem: „−1“ a „+1“ i zelené číslo odpovědi. */
function calloutsOf(layout: BusScreenLayout): Array<{ name: string; area: TextArea }> {
  return [
    { name: '„−1“ a „+1“', area: layout.change },
    { name: 'zelené číslo odpovědi', area: layout.answer },
  ];
}

describe('#205: „−1“, „+1“ a zelené číslo nad autobusem', () => {
  it('jsou celé ve scéně s autobusem', () => {
    for (const screen of screensOf([...DEVICE_WINDOWS, SCALED_WINDOW])) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      for (const { name, area } of calloutsOf(screen.layout)) {
        expect(inside(cssOf(area.box, screen.area), scene), `${screen.label}: ${name}`).toBe(true);
      }
    }
  });

  it('nezakryjí žádné okno s počítanými cestujícími (#205 AC4)', () => {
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

  it('neleží přes značku zastávky v ulici (modré kolečko s autobusem)', () => {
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

  it('„−1“ a „+1“ vyskočí nad dveřmi', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const { bus, door } = screen.layout.stage;
      const box = screen.layout.change.box;
      const doorLeft = bus.left + door.left;
      expect(box.left, screen.label).toBeLessThan(doorLeft + door.width);
      expect(box.left + box.width, screen.label).toBeGreaterThan(doorLeft);
      expect(box.top + box.height, screen.label).toBeLessThanOrEqual(
        bus.top + door.top + door.height,
      );
    }
  });

  it('„−1“ a „+1“ mají na iPadu písmo aspoň 48 px, na telefonu aspoň 28 px, a vejdou se do své plochy', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const font = screen.layout.change.fontSize * screen.area.scale;
      const min =
        screen.area.mode === 'tablet' ? MIN_CHANGE_FONT_TABLET_CSS : MIN_CHANGE_FONT_PHONE_CSS;
      expect(font, screen.label).toBeGreaterThanOrEqual(min);
      const box = cssOf(screen.layout.change.box, screen.area);
      for (const symbol of [CALLOUT_STYLE.leftSymbol, CALLOUT_STYLE.boardedSymbol]) {
        expect(box.right - box.left, `${screen.label}: ${symbol}`).toBeGreaterThanOrEqual(
          [...symbol].length * DIGIT_WIDTH * font - 0.01,
        );
      }
      expect(box.bottom - box.top, screen.label).toBeGreaterThanOrEqual(font);
    }
  });

  it('zelené číslo odpovědi je velké: aspoň jako „−1“ a na iPadu větší než čísla v číselníku, i „10“ se vejde', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const { answer, change, keyFontSize } = screen.layout;
      expect(answer.fontSize, screen.label).toBeGreaterThanOrEqual(change.fontSize);
      if (screen.area.mode === 'tablet') {
        expect(answer.fontSize, screen.label).toBeGreaterThan(keyFontSize);
      }
      expect(answer.box.width, screen.label).toBeGreaterThanOrEqual(
        2 * DIGIT_WIDTH * answer.fontSize - 0.01,
      );
      expect(answer.box.height, screen.label).toBeGreaterThanOrEqual(answer.fontSize);
    }
  });
});

describe('#202 AC7: hierarchie obrazovky', () => {
  it('příklad nemá místo: scéna s autobusem sahá až k číselníku (#205 AC1)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      const keysTop = Math.min(
        ...screen.layout.keys.map((key) => cssOf(key.rect, screen.area).top),
      );
      const gap = screen.area.mode === 'tablet' ? 16 : 12;
      if (screen.area.mode === 'phoneLandscape') {
        // Na šířku je číselník vedle scény a scéna sahá ke spodnímu okraji.
        const free = freeAreaOf(screen.window);
        expect(free.bottom - scene.bottom, screen.label).toBeLessThanOrEqual(8 + 0.01);
      } else if (screen.area.mode === 'tablet') {
        expect(keysTop - scene.bottom, screen.label).toBeLessThanOrEqual(gap + 0.01);
      } else {
        expect(scene.bottom, screen.label).toBeLessThanOrEqual(keysTop);
      }
    }
  });

  it('číselník má tlačítka 0 až 10, na telefonu na výšku je dole pod scénou', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      expect(
        screen.layout.keys.map((key) => key.value),
        screen.label,
      ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      if (screen.area.mode === 'phonePortrait') {
        const scene = cssOf(screen.layout.stage.scene, screen.area);
        for (const key of screen.layout.keys) {
          expect(cssOf(key.rect, screen.area).top, screen.label).toBeGreaterThan(scene.bottom);
        }
      }
    }
  });
});
