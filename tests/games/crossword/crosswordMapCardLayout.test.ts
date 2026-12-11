import { describe, expect, it } from 'vitest';

import { CROSSWORD_GAME_AREA_FIT } from '../../../src/games/crossword/logic/crosswordLayout';
import { HOME_SCREEN_WINDOWS } from '../../shared/layoutRules';
import { mapCardProblems } from '../../shared/mapCardChecks';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
} from '../../shared/viewportFixtures';

/**
 * Test k #220 AC5 a AC7: karta společné mapy (jako v #217) se v Křížovce
 * vejde do všech oken testů rozložení (iPad, telefon na šířku i na výšku,
 * z plochy).
 */

const WINDOWS = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

describe('#220 AC5, AC7: karta s mapou se vejde do všech oken (Křížovka)', () => {
  it('karta je 8 px od okraje, mimo kolečko a domeček, značka a cíl mají aspoň 64 px', () => {
    for (const window of WINDOWS) {
      expect(mapCardProblems(CROSSWORD_GAME_AREA_FIT, window), window.name).toEqual([]);
    }
  });
});
