import { describe, expect, it } from 'vitest';

import { CROSSWORD_GAME_AREA_FIT } from '../../../src/games/crossword/logic/crosswordLayout';
import type { Rect } from '../../../src/games/crossword/logic/crosswordLayout';
import { crosswordFor, crosswordsFor } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { layoutCrosswordSettings } from '../../../src/games/crossword/logic/crosswordSettingsLayout';
import type { CrosswordSettingsLayout } from '../../../src/games/crossword/logic/crosswordSettingsLayout';
import { homeButtonFor } from '../../../src/shared/logic/homeButton';
import { settingsGearFor } from '../../../src/shared/logic/settingsGear';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import type { GameArea } from '../../../src/shared/logic/viewportLayout';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import type { Language } from '../../../src/shared/texts/languages';
import {
  HOME_SCREEN_WINDOWS,
  LAYOUT_RULES,
  MIN_TAP_SIDE,
  textFitViolations,
} from '../../shared/layoutRules';
import type { LayoutItem, LayoutScene } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  freeAreaOf,
  isInside,
  overlaps,
  viewportOf,
} from '../../shared/viewportFixtures';
import type { Box, TestWindow } from '../../shared/viewportFixtures';

/**
 * Testy k #228 AC2: karty křížovek v nastavení. Pravidla se ověřují
 * v cyklu přes všechna okna testů rozložení Křížovky
 * (`crosswordLayout.test.ts`), oba jazyky a počet křížovek dnes i 12 na
 * jazyk (jeden test na pravidlo, popis případu je v `expect`):
 * - karty a ✓ mají aspoň 64 × 64 px, mezi nimi je aspoň 8 px,
 * - nic se nepřekrývá, nic neleží pod domečkem ani kolečkem, vše se vejde
 *   do okna aspoň 4 px od okraje,
 * - na kartě je obrázek tajenky a pod ním tajenka, která se vejde,
 * - do 12 křížovek se nic neposouvá; kdyby se nevešly, mřížka se posouvá
 *   prstem a karty mají dál aspoň 64 px.
 *
 * Navržené rozhraní (`src/games/crossword/logic/crosswordSettingsLayout.ts`):
 * `layoutCrosswordSettings(area, count)` vrátí `cards` (karta, obrázek
 * a popisek tajenky, vše v herních jednotkách při posunu 0), `viewport`
 * (viditelná část mřížky), `maxScroll` (o kolik jde mřížka posunout,
 * 0 = vejde se celá) a `confirm` (✓, zavře bez výběru, AC4).
 */

const DEVICE_WINDOWS: readonly TestWindow[] = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

/** Tolik křížovek na jazyk se musí vejít bez posouvání (AC2). */
const MOST_CROSSWORDS = 12;
/** Tolik karet se nevejde nikam: mřížka se posouvá. */
const TOO_MANY_CROSSWORDS = 200;
const TOLERANCE = 0.01;

interface Panel {
  readonly label: string;
  readonly window: TestWindow;
  readonly language: Language;
  readonly count: number;
  readonly area: GameArea;
  readonly layout: CrosswordSettingsLayout;
}

function panelsFor(counts: (language: Language) => readonly number[]): Panel[] {
  return DEVICE_WINDOWS.flatMap((window) =>
    LANGUAGES.flatMap((language) =>
      counts(language).map((count) => {
        const area = gameAreaFor(viewportOf(window), CROSSWORD_GAME_AREA_FIT);
        return {
          label: `${window.name}, ${language}, ${count} křížovek`,
          window,
          language,
          count,
          area,
          layout: layoutCrosswordSettings(area, count),
        };
      }),
    ),
  );
}

const PANELS = panelsFor((language) => [crosswordsFor(language).length, MOST_CROSSWORDS]);
const SCROLLING_PANELS = panelsFor(() => [TOO_MANY_CROSSWORDS]);

function cssOf(rect: Rect, area: GameArea, scroll = 0): Box {
  return {
    left: area.offsetX + rect.left * area.scale,
    right: area.offsetX + (rect.left + rect.width) * area.scale,
    top: area.offsetY + (rect.top - scroll) * area.scale,
    bottom: area.offsetY + (rect.top - scroll + rect.height) * area.scale,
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

function gearBoxOf(window: TestWindow): Box {
  const gear = settingsGearFor(viewportOf(window));
  return {
    left: window.width - gear.right - gear.hitSize,
    right: window.width - gear.right,
    top: gear.top,
    bottom: gear.top + gear.hitSize,
  };
}

function confirmBoxOf(panel: Panel): Box {
  const { x, y, size } = panel.layout.confirm;
  return cssOf({ left: x - size / 2, top: y - size / 2, width: size, height: size }, panel.area);
}

/** Tajenka karty `index` velkými písmeny (při 12 křížovkách se křížovky jazyka opakují). */
function secretOf(panel: Panel, index: number): string {
  return crosswordFor(panel.language, index).secret.join('');
}

function sceneOf(panel: Panel): LayoutScene {
  const { layout, area, window } = panel;
  const cards: LayoutItem[] = layout.cards.map((card) => {
    const label = card.label;
    return {
      name: `karta ${card.index + 1}`,
      box: cssOf(card.card, area),
      tappable: true,
      texts: [
        {
          text: secretOf(panel, card.index),
          fontSize: label.fontSize * area.scale,
          box: cssOf(
            {
              left: label.x - label.width / 2,
              top: label.y - label.height / 2,
              width: label.width,
              height: label.height,
            },
            area,
          ),
          padding: 4,
        },
      ],
    };
  });
  return {
    label: panel.label,
    free: freeAreaOf(window),
    items: [
      { name: 'domeček', reserved: true, box: homeBoxOf(window) },
      { name: 'kolečko nastavení', reserved: true, box: gearBoxOf(window) },
      ...cards,
      { name: '✓', box: confirmBoxOf(panel), tappable: true },
    ],
  };
}

const SCENES = PANELS.map(sceneOf);

describe('#228 AC2: karty křížovek dodrží společná pravidla v každém okně', () => {
  for (const [name, rule] of Object.entries(LAYOUT_RULES)) {
    it(name, () => {
      for (const scene of SCENES) {
        expect(rule(scene), scene.label).toEqual([]);
      }
    });
  }

  it('tajenka se vejde pod obrázek na kartě', () => {
    for (const scene of SCENES) {
      expect(textFitViolations(scene), scene.label).toEqual([]);
    }
  });

  it('zkouší se iPad, telefon na šířku i na výšku', () => {
    const modes = new Set(PANELS.map((panel) => panel.area.mode));
    expect([...modes].sort()).toEqual(['phoneLandscape', 'phonePortrait', 'tablet']);
  });

  it('žádný jazyk nemá víc křížovek, než kolik se zkouší', () => {
    for (const language of LANGUAGES) {
      expect(crosswordsFor(language).length, language).toBeLessThanOrEqual(MOST_CROSSWORDS);
    }
  });
});

describe('#228 AC2: na kartě je obrázek tajenky a pod ním tajenka', () => {
  it('každá křížovka jazyka má jednu kartu ve stálém pořadí', () => {
    for (const panel of PANELS) {
      expect(
        panel.layout.cards.map((card) => card.index),
        panel.label,
      ).toEqual(Array.from({ length: panel.count }, (_, index) => index));
    }
  });

  it('obrázek je celý na kartě, aspoň 48 px, a popisek leží pod ním', () => {
    for (const panel of PANELS) {
      for (const card of panel.layout.cards) {
        const label = `${panel.label}, karta ${card.index + 1}`;
        const whole = cssOf(card.card, panel.area);
        const picture = cssOf(card.picture, panel.area);
        expect(isInside(picture, whole), label).toBe(true);
        expect(picture.right - picture.left, label).toBeGreaterThanOrEqual(48 - TOLERANCE);
        expect(card.label.y - card.label.height / 2, label).toBeGreaterThanOrEqual(
          card.picture.top + card.picture.height - TOLERANCE,
        );
        expect(card.label.y + card.label.height / 2, label).toBeLessThanOrEqual(
          card.card.top + card.card.height + TOLERANCE,
        );
      }
    }
  });

  it('karty tvoří mřížku: v řádku stejně vysoko, řádky shora dolů', () => {
    for (const panel of PANELS) {
      const cards = panel.layout.cards;
      for (let index = 1; index < cards.length; index += 1) {
        const previous = cards[index - 1]?.card as Rect;
        const current = cards[index]?.card as Rect;
        const label = `${panel.label}, karta ${index + 1}`;
        const sameRow = Math.abs(current.top - previous.top) < TOLERANCE;
        if (sameRow) {
          expect(current.left, label).toBeGreaterThan(previous.left);
        } else {
          expect(current.top, label).toBeGreaterThan(previous.top);
        }
      }
    }
  });
});

describe('#228 AC2: do 12 křížovek se nic neposouvá, víc karet se posouvá prstem', () => {
  it('do 12 křížovek jsou všechny karty vidět bez posouvání', () => {
    for (const panel of PANELS) {
      expect(panel.layout.maxScroll, panel.label).toBe(0);
      const viewport = cssOf(panel.layout.viewport, panel.area);
      for (const card of panel.layout.cards) {
        expect(
          isInside(cssOf(card.card, panel.area), viewport),
          `${panel.label}, karta ${card.index + 1}`,
        ).toBe(true);
      }
    }
  });

  it('karty, které se nevejdou, se posouvají a mají dál aspoň 64 px', () => {
    for (const panel of SCROLLING_PANELS) {
      const { layout, area } = panel;
      expect(layout.maxScroll, panel.label).toBeGreaterThan(0);
      expect(layout.cards, panel.label).toHaveLength(TOO_MANY_CROSSWORDS);
      for (const card of layout.cards) {
        const box = cssOf(card.card, area);
        const label = `${panel.label}, karta ${card.index + 1}`;
        expect(box.right - box.left, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
        expect(box.bottom - box.top, label).toBeGreaterThanOrEqual(MIN_TAP_SIDE - TOLERANCE);
      }
    }
  });

  it('po posunutí až dolů je vidět i poslední karta', () => {
    for (const panel of SCROLLING_PANELS) {
      const { layout, area } = panel;
      const viewport = cssOf(layout.viewport, area);
      const last = layout.cards.at(-1);
      expect(last, panel.label).toBeDefined();
      const lastBox = cssOf(last?.card as Rect, area, layout.maxScroll);
      expect(isInside(lastBox, viewport), panel.label).toBe(true);
    }
  });

  it('posouvaná plocha je v okně, mimo domeček, kolečko a ✓', () => {
    for (const panel of SCROLLING_PANELS) {
      const viewport = cssOf(panel.layout.viewport, panel.area);
      expect(isInside(viewport, freeAreaOf(panel.window)), panel.label).toBe(true);
      const others: Array<[string, Box]> = [
        ['domeček', homeBoxOf(panel.window)],
        ['kolečko', gearBoxOf(panel.window)],
        ['✓', confirmBoxOf(panel)],
      ];
      for (const [name, other] of others) {
        expect(overlaps(viewport, other), `${panel.label}: ${name}`).toBe(false);
      }
    }
  });
});
