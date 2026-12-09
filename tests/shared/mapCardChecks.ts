import { homeButtonFor } from '../../src/shared/logic/homeButton';
import { PROGRESS_MAP_CARD_STYLE } from '../../src/shared/logic/mapTheme';
import { MAP_THEMES } from '../../src/shared/logic/progressMap';
import { layoutProgressMapCard } from '../../src/shared/logic/progressMapCard';
import { layoutProgressMap } from '../../src/shared/logic/progressMapLayout';
import { settingsGearFor } from '../../src/shared/logic/settingsGear';
import { gameAreaFor, safeAreaOrNone } from '../../src/shared/logic/viewportLayout';
import type { GameAreaFit } from '../../src/shared/logic/viewportLayout';
import { MIN_TAP_SIDE } from './layoutRules';
import { overlaps, viewportOf } from './viewportFixtures';
import type { Box, TestWindow } from './viewportFixtures';

/**
 * Pravidla karty s mapou postupu (#145 AC1, #193 AC6) pro hru, která
 * kreslí herní plochu podle `fit` (#217 AC5): karta i s bílým okrajem je
 * aspoň 8 px od okraje viditelné plochy, nezasahuje do kolečka ani
 * domečku a značka i symbol cíle mají na každé mapě aspoň 64 px.
 * Vrátí popisy porušení; prázdný seznam znamená, že se karta vejde.
 */

const MIN_CARD_EDGE_CSS = 8;
const TOLERANCE = 0.01;

export function mapCardProblems(fit: GameAreaFit, window: TestWindow): string[] {
  const viewport = viewportOf(window);
  const card = layoutProgressMapCard(viewport, fit);
  const area = gameAreaFor(viewport, fit);
  const problems: string[] = [];

  const border = PROGRESS_MAP_CARD_STYLE.borderCss;
  const drawn: Box = {
    left: card.rect.left - border,
    right: card.rect.left + card.rect.width + border,
    top: card.rect.top - border,
    bottom: card.rect.top + card.rect.height + border,
  };
  const safe = safeAreaOrNone(viewport.safeArea);
  const visible: Box = {
    left: Math.max(safe.left, area.offsetX),
    right: Math.min(window.width - safe.right, area.offsetX + area.width * area.scale),
    top: Math.max(safe.top, area.offsetY),
    bottom: Math.min(window.height - safe.bottom, area.offsetY + area.height * area.scale),
  };
  const overhang = Math.max(
    visible.left + MIN_CARD_EDGE_CSS - drawn.left,
    drawn.right - (visible.right - MIN_CARD_EDGE_CSS),
    visible.top + MIN_CARD_EDGE_CSS - drawn.top,
    drawn.bottom - (visible.bottom - MIN_CARD_EDGE_CSS),
  );
  if (overhang > TOLERANCE) {
    problems.push(`karta přesahuje odstup 8 px od okraje o ${overhang.toFixed(2)} px`);
  }

  const gear = settingsGearFor(viewport);
  const gearLeft = window.width - gear.right - gear.hitSize;
  const home = homeButtonFor(viewport);
  const corners: Array<[string, Box]> = [
    [
      'kolečko',
      {
        left: gearLeft,
        right: gearLeft + gear.hitSize,
        top: gear.top,
        bottom: gear.top + gear.hitSize,
      },
    ],
    [
      'domeček',
      {
        left: home.left,
        right: home.left + home.hitSize,
        top: home.top,
        bottom: home.top + home.hitSize,
      },
    ],
  ];
  for (const [name, corner] of corners) {
    if (overlaps(drawn, corner)) {
      problems.push(`karta zasahuje do: ${name}`);
    }
  }

  for (const theme of MAP_THEMES) {
    const layout = layoutProgressMap(card.area, theme);
    if (layout.markerSize * card.area.scale < MIN_TAP_SIDE - 1e-6) {
      problems.push(`mapa ${theme}: značka menší než 64 px`);
    }
    if (layout.goalSymbol.size * card.area.scale < MIN_TAP_SIDE - 1e-6) {
      problems.push(`mapa ${theme}: symbol cíle menší než 64 px`);
    }
  }
  return problems;
}
