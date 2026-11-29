import { afterEach, describe, expect, it } from 'vitest';

import { layoutBusScreen, problemFontFor } from '../../../src/games/bus/logic/busLayout';
import type { BusScreenLayout, Rect } from '../../../src/games/bus/logic/busLayout';
import { WIDEST_STOP, allStops, solvedText } from '../../../src/games/bus/logic/busStops';
import type { BusStop } from '../../../src/games/bus/logic/busStops';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { settingsGearFor } from '../../../src/shared/logic/settingsGear';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import { LANGUAGES, selectLanguage } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import { HOME_SCREEN_WINDOWS, LAYOUT_RULES, textFitViolations } from '../../shared/layoutRules';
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
 * Testy k #202 AC7: rozložení Autobusu na iPadu, telefonu na šířku i na
 * výšku jako pravidla v cyklu přes zkušební okna a oba jazyky (obrazovka
 * hry texty nemá, příklad a číslice jsou symboly, rozložení musí v každém
 * jazyce vyjít stejně). Společná pravidla: vejde se do okna i mimo
 * výřez, nic se nepřekrývá (ani s domečkem a rohem kolečka), tlačítka
 * číselníku aspoň 64 px, mezi nimi aspoň 8 px a aspoň 4 px od okraje.
 * K tomu nejdelší příklad „10 − 5 + 5 = 10“ se vejde do svého řádku.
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

/** Číslice v tlačítku i v příkladu jsou tučné a široké asi 0,6 písma. */
const DIGIT_WIDTH = 0.6;

/** Nejmenší písmo příkladu v CSS px na zařízení: příklad je velký (#202). */
const MIN_PROBLEM_FONT_CSS = 32;

/** Jedna zastávka za každou délku příkladu (s odpovědí), od „0 + 1 = 1“ po „10 − 5 + 5 = 10“. */
const PROBLEM_SHAPES: readonly BusStop[] = [
  ...new Map(
    Array.from({ length: 11 }, (_, before) => allStops(before))
      .flat()
      .map((stop) => [solvedText(stop).length, stop] as const),
  ).values(),
];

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
      {
        name: 'příklad',
        box: cssOf(layout.problem, area),
        texts: PROBLEM_SHAPES.map((stop) => {
          const font = problemFontFor(layout, stop) * area.scale;
          return {
            text: solvedText(stop),
            fontSize: font,
            charWidth: DIGIT_WIDTH,
            lineHeight: font,
          };
        }),
      },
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

  it('každý příklad od „0 + 1 = 1“ po nejdelší „10 − 5 + 5 = 10“ se vejde do svého řádku', () => {
    for (const scene of DEVICE_SCENES) {
      expect(textFitViolations(scene), scene.label).toEqual([]);
    }
  });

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

describe('#202 AC7: hierarchie obrazovky', () => {
  it('příklad je velký: i nejdelší má písmo aspoň 32 px a na iPadu větší než čísla v číselníku', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const font = problemFontFor(screen.layout, WIDEST_STOP) * screen.area.scale;
      expect(font, screen.label).toBeGreaterThanOrEqual(MIN_PROBLEM_FONT_CSS);
      if (screen.area.mode === 'tablet') {
        expect(font, screen.label).toBeGreaterThan(screen.layout.keyFontSize * screen.area.scale);
      }
    }
  });

  it('krátký příklad má aspoň tak velké písmo jako nejdelší', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const short = problemFontFor(screen.layout, { before: 3, off: 1, on: 0 });
      expect(short, screen.label).toBeGreaterThanOrEqual(
        problemFontFor(screen.layout, WIDEST_STOP),
      );
    }
  });

  it('příklad je pod scénou s autobusem (#202 AC2)', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      const scene = cssOf(screen.layout.stage.scene, screen.area);
      const problem = cssOf(screen.layout.problem, screen.area);
      expect(problem.top, screen.label).toBeGreaterThanOrEqual(scene.bottom);
    }
  });

  it('číselník má tlačítka 0 až 10, na telefonu na výšku je dole pod příkladem', () => {
    for (const screen of screensOf(DEVICE_WINDOWS)) {
      expect(
        screen.layout.keys.map((key) => key.value),
        screen.label,
      ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      if (screen.area.mode === 'phonePortrait') {
        const problem = cssOf(screen.layout.problem, screen.area);
        for (const key of screen.layout.keys) {
          expect(cssOf(key.rect, screen.area).top, screen.label).toBeGreaterThan(problem.bottom);
        }
      }
    }
  });
});
