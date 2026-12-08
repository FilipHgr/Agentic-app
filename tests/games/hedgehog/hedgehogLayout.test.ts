import { describe, expect, it } from 'vitest';

import {
  DROP_ZONE_MARGIN_CSS,
  isInDropZone,
  layoutHedgehogScreen,
} from '../../../src/games/hedgehog/logic/hedgehogLayout';
import type { HedgehogScreenLayout, Rect } from '../../../src/games/hedgehog/logic/hedgehogLayout';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import { HOME_SCREEN_WINDOWS, LAYOUT_RULES } from '../../shared/layoutRules';
import type { LayoutItem, LayoutScene } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  freeAreaOf,
  gapBetween,
  isInside,
  overlaps,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';

/**
 * Testy k #213 AC1, AC2 a AC7: rozložení Ježka na iPadu na šířku
 * a na telefonu na šířku i na výšku, ve všech oknech testů rozložení
 * a pro každé přání 1 až 5 (košík 3 až 7 jablek).
 *
 * AC7: každé jablko aspoň 120 × 120 px, ježek a domeček aspoň 64 × 64 px,
 * mezi dotykovými plochami aspoň 8 px, nic se nepřekrývá a vše se vejde
 * do okna. Jablka leží v košíku, proto se s ním smí překrývat.
 *
 * AC1: v bublině je tolik koleček, kolik ježek chce.
 *
 * AC2: cílová plocha je obdélník, ve kterém se vejde ježek i miska,
 * zvětšený na každou stranu přesně o 60 px (CSS px okna), ale jen tak,
 * aby nezasahoval do košíku. Jablko v košíku proto nikdy neleží
 * v cílové ploše (ťuknutí na něj nic nezmění, AC3).
 */

/** Nejmenší jablko v CSS px (AC7). */
const MIN_APPLE_CSS = 120;

/**
 * Výjimka ze 120 px (rozhodnutí vlastníka k #213 AC7): na nejmenších
 * telefonech na výšku i na šířku se 7 jablek po 120 px s ježkem, bublinou
 * a hvězdičkami nevejde. Tam smí být jablko menší, ale aspoň 80 × 80 px.
 * Ostatní pravidla (64 px, 8 px, nic se nepřekrývá) platí i tady.
 */
const SMALL_APPLE_WINDOWS = [
  '360×620 nejmenší telefon na výšku',
  '375×667 iPhone SE',
  '390×664 iPhone v Safari s lištou',
  '744×296 nejmenší telefon',
  '800×300 Samsung s Chromem',
  '844×340 iPhone se Safari',
];
const MIN_EXCEPTION_APPLE_CSS = 80;

/** Nejmenší jablko v CSS px pro dané okno. */
function minAppleFor(window: TestWindow): number {
  return SMALL_APPLE_WINDOWS.includes(window.name) ? MIN_EXCEPTION_APPLE_CSS : MIN_APPLE_CSS;
}

/** Nejmenší mezera mezi dotykovými plochami v CSS px (AC7). */
const MIN_GAP_CSS = 8;

const WISHES = [1, 2, 3, 4, 5];

const DEVICE_WINDOWS: readonly TestWindow[] = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

interface Screen {
  readonly label: string;
  readonly window: TestWindow;
  readonly area: GameArea;
  readonly wish: number;
  readonly layout: HedgehogScreenLayout;
}

const SCREENS: readonly Screen[] = DEVICE_WINDOWS.flatMap((window) =>
  WISHES.map((wish) => {
    const area = gameAreaFor(viewportOf(window), 'fullWindow');
    return {
      label: `${window.name}, přání ${wish}`,
      window,
      area,
      wish,
      layout: layoutHedgehogScreen(area, wish),
    };
  }),
);

function cssOf(rect: Rect, area: GameArea): Box {
  return {
    left: area.offsetX + rect.left * area.scale,
    right: area.offsetX + (rect.left + rect.width) * area.scale,
    top: area.offsetY + rect.top * area.scale,
    bottom: area.offsetY + (rect.top + rect.height) * area.scale,
  };
}

function homeBoxOf(window: TestWindow): Box {
  const home = homeButtonFor(viewportOf(window));
  return {
    left: home.left,
    right: home.left + home.hitSize,
    top: home.top,
    bottom: home.top + home.hitSize,
  };
}

function appleName(index: number): string {
  return `jablko ${index + 1}`;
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
    free: freeAreaOf(window),
    items: [
      { name: 'domeček', reserved: true, box: homeBoxOf(window) },
      ...stars,
      { name: 'bublina', box: cssOf(layout.bubble, area) },
      { name: 'ježek', box: cssOf(layout.hedgehog, area), tappable: true },
      { name: 'miska', box: cssOf(layout.bowl, area) },
      { name: 'košík', box: cssOf(layout.basket, area) },
      ...layout.apples.map((apple, index): LayoutItem => ({
        name: appleName(index),
        box: cssOf(apple, area),
        tappable: true,
        minSide: minAppleFor(window),
      })),
    ],
    mayOverlap: (first, second) =>
      (first.name === 'košík' && second.name.startsWith('jablko')) ||
      (second.name === 'košík' && first.name.startsWith('jablko')),
  };
}

const SCENES = SCREENS.map(sceneOf);

describe('#213 AC7: rozložení dodrží společná pravidla v každém okně a pro každé přání', () => {
  for (const [name, rule] of Object.entries(LAYOUT_RULES)) {
    it(name, () => {
      for (const scene of SCENES) {
        expect(rule(scene), scene.label).toEqual([]);
      }
    });
  }

  it('výjimka 80 px platí jen pro pojmenovaná okna a všechna jsou mezi zkoušenými', () => {
    const names = DEVICE_WINDOWS.map((window) => window.name);
    for (const name of SMALL_APPLE_WINDOWS) {
      expect(names, name).toContain(name);
    }
  });

  it('každé jablko má aspoň 120 × 120 px, na nejmenších telefonech aspoň 80 × 80 px', () => {
    for (const screen of SCREENS) {
      const minApple = minAppleFor(screen.window);
      for (const [index, apple] of screen.layout.apples.entries()) {
        const box = cssOf(apple, screen.area);
        expect(box.right - box.left, `${screen.label}: ${appleName(index)}`).toBeGreaterThanOrEqual(
          minApple - 0.01,
        );
        expect(box.bottom - box.top, `${screen.label}: ${appleName(index)}`).toBeGreaterThanOrEqual(
          minApple - 0.01,
        );
      }
    }
  });

  it('domeček je aspoň 8 px od ježka i od každého jablka', () => {
    for (const screen of SCREENS) {
      const home = homeBoxOf(screen.window);
      const tappable = [
        { name: 'ježek', box: cssOf(screen.layout.hedgehog, screen.area) },
        ...screen.layout.apples.map((apple, index) => ({
          name: appleName(index),
          box: cssOf(apple, screen.area),
        })),
      ];
      for (const item of tappable) {
        expect(
          gapBetween(home, item.box),
          `${screen.label}: domeček a ${item.name}`,
        ).toBeGreaterThanOrEqual(MIN_GAP_CSS - 0.01);
      }
    }
  });

  it('zkouší se iPad, telefon na šířku i na výšku', () => {
    const modes = new Set(SCREENS.map((screen) => screen.area.mode));
    expect([...modes].sort()).toEqual(['phoneLandscape', 'phonePortrait', 'tablet']);
  });
});

describe('#213 AC1: košík a kolečka v bublině', () => {
  it('v košíku je místo právě pro přání + 2 jablek', () => {
    for (const screen of SCREENS) {
      expect(screen.layout.apples, screen.label).toHaveLength(screen.wish + 2);
    }
  });

  it('v bublině je tolik koleček, kolik ježek chce, a všechna jsou uvnitř bubliny', () => {
    for (const screen of SCREENS) {
      expect(screen.layout.dots, screen.label).toHaveLength(screen.wish);
      const bubble = cssOf(screen.layout.bubble, screen.area);
      for (const [index, dot] of screen.layout.dots.entries()) {
        expect(
          isInside(cssOf(dot, screen.area), bubble),
          `${screen.label}: kolečko ${index + 1}`,
        ).toBe(true);
      }
    }
  });

  it('bublina je nad ježkem', () => {
    for (const screen of SCREENS) {
      const { bubble, hedgehog } = screen.layout;
      expect(bubble.top + bubble.height, screen.label).toBeLessThanOrEqual(hedgehog.top + 0.01);
    }
  });
});

/** Obdélník, ve kterém se vejde ježek i miska, v CSS px. */
function hedgehogAndBowl(screen: Screen): Box {
  const hedgehog = cssOf(screen.layout.hedgehog, screen.area);
  const bowl = cssOf(screen.layout.bowl, screen.area);
  return {
    left: Math.min(hedgehog.left, bowl.left),
    right: Math.max(hedgehog.right, bowl.right),
    top: Math.min(hedgehog.top, bowl.top),
    bottom: Math.max(hedgehog.bottom, bowl.bottom),
  };
}

function grown(box: Box, by: number): Box {
  return { left: box.left - by, right: box.right + by, top: box.top - by, bottom: box.bottom + by };
}

type Side = 'left' | 'right' | 'top' | 'bottom';
const SIDES: readonly Side[] = ['left', 'right', 'top', 'bottom'];

/** Hrana košíku, na kterou cílová plocha narazí, když se zmenší ze strany `side`. */
function basketEdgeFacing(basket: Box, side: Side): number {
  switch (side) {
    case 'left':
      return basket.right;
    case 'right':
      return basket.left;
    case 'top':
      return basket.bottom;
    case 'bottom':
      return basket.top;
  }
}

/** Herní bod `margin` CSS px za stranou `side` obdélníku ježka a misky, uprostřed druhé osy. */
function pointOutside(screen: Screen, side: Side, margin: number): { x: number; y: number } {
  const box = hedgehogAndBowl(screen);
  const middleX = (box.left + box.right) / 2;
  const middleY = (box.top + box.bottom) / 2;
  const css = {
    left: { x: box.left - margin, y: middleY },
    right: { x: box.right + margin, y: middleY },
    top: { x: middleX, y: box.top - margin },
    bottom: { x: middleX, y: box.bottom + margin },
  }[side];
  return {
    x: (css.x - screen.area.offsetX) / screen.area.scale,
    y: (css.y - screen.area.offsetY) / screen.area.scale,
  };
}

describe('#213 AC2: cílová plocha kolem ježka a misky', () => {
  it('okraj cílové plochy je 60 px', () => {
    expect(DROP_ZONE_MARGIN_CSS).toBe(60);
  });

  it('cílová plocha obsahuje celého ježka i misku', () => {
    for (const screen of SCREENS) {
      const zone = cssOf(screen.layout.dropZone, screen.area);
      expect(isInside(hedgehogAndBowl(screen), zone), screen.label).toBe(true);
    }
  });

  it('cílová plocha nezasahuje do košíku ani na žádné jablko v něm', () => {
    for (const screen of SCREENS) {
      const zone = cssOf(screen.layout.dropZone, screen.area);
      const shrunk = grown(zone, -0.01);
      expect(overlaps(shrunk, cssOf(screen.layout.basket, screen.area)), screen.label).toBe(false);
      for (const [index, apple] of screen.layout.apples.entries()) {
        expect(
          overlaps(shrunk, cssOf(apple, screen.area)),
          `${screen.label}: ${appleName(index)}`,
        ).toBe(false);
      }
    }
  });

  it('každá strana je přesně 60 px za ježkem a miskou, kromě strany zkrácené kvůli košíku', () => {
    for (const screen of SCREENS) {
      const zone = cssOf(screen.layout.dropZone, screen.area);
      const full = grown(hedgehogAndBowl(screen), DROP_ZONE_MARGIN_CSS);
      const basket = cssOf(screen.layout.basket, screen.area);
      for (const side of SIDES) {
        const label = `${screen.label}: strana ${side}`;
        if (Math.abs(zone[side] - full[side]) <= 0.5) {
          continue;
        }
        // Zkrácená strana končí přesně na hraně košíku a není větší než 60 px.
        expect(zone[side], label).toBeCloseTo(basketEdgeFacing(basket, side), 0);
        expect(isInside(zone, full, 0.5), label).toBe(true);
      }
    }
  });

  it('jablko puštěné 59 px od ježka nebo misky se přijme, 61 px už ne (na nezkrácené straně)', () => {
    let checked = 0;
    for (const screen of SCREENS) {
      const zone = cssOf(screen.layout.dropZone, screen.area);
      const full = grown(hedgehogAndBowl(screen), DROP_ZONE_MARGIN_CSS);
      for (const side of SIDES) {
        if (Math.abs(zone[side] - full[side]) > 0.5) {
          continue;
        }
        const label = `${screen.label}: strana ${side}`;
        expect(isInDropZone(pointOutside(screen, side, 59), screen.layout.dropZone), label).toBe(
          true,
        );
        expect(isInDropZone(pointOutside(screen, side, 61), screen.layout.dropZone), label).toBe(
          false,
        );
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(SCREENS.length);
  });

  it('jablko puštěné přímo na ježka nebo do misky se přijme, v košíku ne', () => {
    for (const screen of SCREENS) {
      const { hedgehog, bowl, apples, dropZone } = screen.layout;
      const centre = (rect: Rect) => ({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
      expect(isInDropZone(centre(hedgehog), dropZone), screen.label).toBe(true);
      expect(isInDropZone(centre(bowl), dropZone), screen.label).toBe(true);
      for (const [index, apple] of apples.entries()) {
        expect(isInDropZone(centre(apple), dropZone), `${screen.label}: ${appleName(index)}`).toBe(
          false,
        );
      }
    }
  });
});
