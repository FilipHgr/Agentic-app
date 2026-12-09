import { describe, expect, it } from 'vitest';

import { LETTERS_GAME_AREA_FIT } from '../../../src/games/letters/logic/lettersLayout';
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
 * Test k #217 AC5: karta společné mapy (Písmenka) se vejde do všech oken
 * jako v ostatních hrách (iPad, telefon na šířku i na výšku, z plochy).
 */

const WINDOWS = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

describe('#217 AC5: karta s mapou se vejde do všech oken (Písmenka)', () => {
  it('karta je 8 px od okraje, mimo kolečko a domeček, značka a cíl mají aspoň 64 px', () => {
    for (const window of WINDOWS) {
      expect(mapCardProblems(LETTERS_GAME_AREA_FIT, window), window.name).toEqual([]);
    }
  });
});
