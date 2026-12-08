import { describe, expect, it } from 'vitest';

import {
  LETTERS_GAME_AREA_FIT,
  layoutLettersScreen,
} from '../../../src/games/letters/logic/lettersLayout';
import type { LettersScreenLayout, Rect } from '../../../src/games/letters/logic/lettersLayout';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import {
  HOME_SCREEN_WINDOWS,
  LAYOUT_RULES,
  MIN_TAP_GAP,
  MIN_TAP_SIDE,
} from '../../shared/layoutRules';
import type { LayoutItem, LayoutScene } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  freeAreaOf,
  gapBetween,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';

/**
 * Testy k #214 AC7: rozložení Písmenek na iPadu na šířku a na telefonu
 * na šířku i na výšku, ve všech oknech testů rozložení. Pravidla se
 * ověřují v cyklu (jeden test na pravidlo) jako u #178 a #202:
 * - písmena i reproduktor mají aspoň 64 × 64 px,
 * - mezery mezi ovládacími prvky (písmena, reproduktor, domeček) aspoň 8 px,
 * - nic se nepřekrývá a vše se vejde do okna (aspoň 4 px od okraje).
 *
 * Navržené rozhraní (`src/games/letters/logic/lettersLayout.ts`):
 * `layoutLettersScreen(area)` vrátí `stars` (body a velikost hvězdiček),
 * `letters` (3 ťukací plochy písmen zleva) a `speaker` (ťukací plocha
 * reproduktoru), vše v herních jednotkách.
 */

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
  readonly layout: LettersScreenLayout;
}

const SCREENS: readonly Screen[] = DEVICE_WINDOWS.map((window) => {
  const area = gameAreaFor(viewportOf(window), LETTERS_GAME_AREA_FIT);
  return { label: window.name, window, area, layout: layoutLettersScreen(area) };
});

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

function letterName(index: number): string {
  return `písmeno ${index + 1}`;
}

/** Ovládací prvky obrazovky v CSS px: písmena a reproduktor. */
function controlsOf(screen: Screen): Array<{ name: string; box: Box }> {
  return [
    ...screen.layout.letters.map((letter, index) => ({
      name: letterName(index),
      box: cssOf(letter, screen.area),
    })),
    { name: 'reproduktor', box: cssOf(screen.layout.speaker, screen.area) },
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
    free: freeAreaOf(window),
    items: [
      { name: 'domeček', reserved: true, box: homeBoxOf(window) },
      ...stars,
      ...controlsOf(screen).map((control): LayoutItem => ({ ...control, tappable: true })),
    ],
  };
}

const SCENES = SCREENS.map(sceneOf);

describe('#214 AC7: rozložení dodrží společná pravidla v každém okně', () => {
  for (const [name, rule] of Object.entries(LAYOUT_RULES)) {
    it(name, () => {
      for (const scene of SCENES) {
        expect(rule(scene), scene.label).toEqual([]);
      }
    });
  }

  it('na obrazovce jsou právě 3 písmena a 10 hvězdiček', () => {
    for (const screen of SCREENS) {
      expect(screen.layout.letters, screen.label).toHaveLength(3);
      expect(screen.layout.stars.stars, screen.label).toHaveLength(10);
    }
  });

  it('každé písmeno i reproduktor má aspoň 64 × 64 px', () => {
    for (const screen of SCREENS) {
      for (const { name, box } of controlsOf(screen)) {
        expect(box.right - box.left, `${screen.label}: ${name}`).toBeGreaterThanOrEqual(
          MIN_TAP_SIDE - 0.01,
        );
        expect(box.bottom - box.top, `${screen.label}: ${name}`).toBeGreaterThanOrEqual(
          MIN_TAP_SIDE - 0.01,
        );
      }
    }
  });

  it('domeček je aspoň 8 px od každého písmena i od reproduktoru', () => {
    for (const screen of SCREENS) {
      const home = homeBoxOf(screen.window);
      for (const { name, box } of controlsOf(screen)) {
        expect(gapBetween(home, box), `${screen.label}: domeček a ${name}`).toBeGreaterThanOrEqual(
          MIN_TAP_GAP - 0.01,
        );
      }
    }
  });

  it('zkouší se iPad, telefon na šířku i na výšku', () => {
    const modes = new Set(SCREENS.map((screen) => screen.area.mode));
    expect([...modes].sort()).toEqual(['phoneLandscape', 'phonePortrait', 'tablet']);
  });

  it('hra je přes celou volnou plochu okna, i na iPadu', () => {
    expect(LETTERS_GAME_AREA_FIT).toBe('fullWindow');
  });
});
