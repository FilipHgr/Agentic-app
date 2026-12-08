import { describe, expect, it } from 'vitest';

import { COLORING_GAME_AREA_FIT } from '../../../src/games/coloring/logic/coloringLayout';
import { layoutPicker } from '../../../src/games/coloring/logic/pickerLayout';
import { gameAreaFor } from '../../../src/shared/logic/viewportLayout';
import { MIN_TAP_SIDE } from '../../shared/layoutRules';
import { viewportOf } from '../../shared/viewportFixtures';
import type { TestWindow } from '../../shared/viewportFixtures';
import { COLORING_WINDOWS } from './coloringLayoutScenes';
import { PICKER_BEFORE_150 } from './layoutBefore150Fixture';

/**
 * Test k #150, upřesnění 4: náhledy mají i se šipkami stejnou velikost
 * jako dnes. Pravidlo v cyklu pro všechna okna Omalovánek a testovací sady
 * s 13 a 25 omalovánkami (AC3): šířka náhledu je stejná jako v pevné
 * tabulce před #150.
 *
 * Do #212 byla výjimkou 5 velikostí telefonu na výšku, kde mřížka 2 × 6
 * vyplní celou výšku a v řadě domečku bylo mezi domečkem a ukazatelem
 * klíčů místo nejvýš na jednu šipku, proto se tam náhledy zmenšily. Od
 * #212 ukazatel klíčů není, šipky se do řady domečku vejdou a náhledy mají
 * ve všech oknech stejnou šířku jako před #150.
 */

const PAGED_COUNTS: readonly number[] = [13, 25];

function widthBefore150(window: TestWindow): number {
  const place = PICKER_BEFORE_150.find((row) => row.window === window.name)?.places[0];
  if (place === undefined) {
    throw new Error(`${window.name}: chybí rozložení výběru před #150`);
  }
  return place[2] - place[0];
}

describe('#150 upřesnění 4: náhledy se šipkami mají stejnou velikost jako dnes', () => {
  it('šířka náhledu se šipkami je ve všech oknech jako před #150 (od #212 bez výjimek)', () => {
    for (const window of COLORING_WINDOWS) {
      const area = gameAreaFor(viewportOf(window), COLORING_GAME_AREA_FIT);
      for (const pictureCount of PAGED_COUNTS) {
        const layout = layoutPicker(area, { pictureCount });
        const what = `${window.name}, ${pictureCount} omalovánek`;
        for (const rect of layout.previews) {
          const width = rect.width * area.scale;
          expect(width, `${what}: stejná šířka jako před #150`).toBeCloseTo(
            widthBefore150(window),
            2,
          );
          expect(width, `${what}: aspoň 64 px`).toBeGreaterThanOrEqual(MIN_TAP_SIDE);
        }
      }
    }
  });
});
