import { describe, expect, it } from 'vitest';

import { layoutBusScreen } from '../../../src/games/bus/logic/busLayout';
import { ANSWER_INPUT_OPTIONS, MAX_NUMBER_OPTIONS } from '../../../src/games/bus/logic/busSettings';
import type { BusSettings } from '../../../src/games/bus/logic/busSettings';
import { BUS_DOOR, BUS_WINDOWS, STREET_IMAGE } from '../../../src/games/bus/logic/busStage';
import type { Rect, StageLayout } from '../../../src/games/bus/logic/busStage';
import { MAX_CHANGE } from '../../../src/games/bus/logic/busStops';
import { gameAreaFor, isPhoneMode } from '../../../src/shared/logic/viewportLayout';
import { STAGE_STYLE } from '../../../src/games/bus/logic/theme';
import { HOME_SCREEN_WINDOWS } from '../../shared/layoutRules';
import {
  IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  PHONE_PORTRAIT_EDGE_WINDOWS,
  PHONE_PORTRAIT_WINDOWS,
  PHONE_WINDOWS,
  viewportOf,
} from '../../shared/viewportFixtures';

/**
 * Testy k #202 AC2 a AC7: scéna s autobusem v každém okně. Autobus stojí
 * celý ve scéně a přijíždí i odjíždí celý mimo ni, cestující sedí v oknech
 * (2 na okno), čekající stojí na zastávce vedle autobusu a jsou vidět dřív,
 * než se otevřou dveře, dveře jsou mezi 4. a 5. oknem a ulice pokryje celou
 * scénu. Pravidla jdou v cyklu přes zkušební okna.
 */

const WINDOWS = [
  ...IPAD_WINDOWS,
  JUST_ABOVE_LIMIT,
  ...PHONE_WINDOWS,
  ...PHONE_PORTRAIT_WINDOWS,
  ...PHONE_PORTRAIT_EDGE_WINDOWS,
  ...HOME_SCREEN_WINDOWS,
];

/** Každé nastavení (#206): do 10 malý autobus, do 20 patrový; číselník i psaní. */
const ALL_SETTINGS: readonly BusSettings[] = MAX_NUMBER_OPTIONS.flatMap((maxNumber) =>
  ANSWER_INPUT_OPTIONS.map((answerInput) => ({ maxNumber, answerInput })),
);

/** Nejmenší výška okna s cestujícími v CSS px: na telefonu 34, na iPadu 40. */
function minWindowCss(phone: boolean): number {
  return phone ? MIN_PHONE_WINDOW_CSS : 40;
}

/** Nejmenší odznak nápovědy v CSS px. */
const MIN_BADGE_CSS = 22;

const STAGES: ReadonlyArray<{
  readonly name: string;
  readonly stage: StageLayout;
  readonly cssPerUnit: number;
  readonly phone: boolean;
  readonly settings: BusSettings;
}> = WINDOWS.flatMap((window) =>
  ALL_SETTINGS.map((settings) => {
    const area = gameAreaFor(viewportOf(window), 'fullWindow');
    return {
      name: `${window.name}, do ${settings.maxNumber}, ${settings.answerInput}`,
      stage: layoutBusScreen(area, settings).stage,
      cssPerUnit: area.scale,
      phone: isPhoneMode(area.mode),
      settings,
    };
  }),
);

const TOLERANCE = 0.01;

/**
 * Nejmenší výška okna s cestujícími na telefonu v CSS px. Na většině
 * telefonů je okno aspoň 36 px; nejmenší okno 744 × 296 dá 34 px.
 */
const MIN_PHONE_WINDOW_CSS = 34;

function overlaps(first: Rect, second: Rect): boolean {
  return (
    first.left < right(second) - TOLERANCE &&
    second.left < right(first) - TOLERANCE &&
    first.top < bottom(second) - TOLERANCE &&
    second.top < bottom(first) - TOLERANCE
  );
}

/** Obdélník v půli cesty mezi `from` a `to` (tween polohy i šířky). */
function between(from: Rect, to: Rect): Rect {
  return {
    left: (from.left + to.left) / 2,
    top: (from.top + to.top) / 2,
    width: (from.width + to.width) / 2,
    height: (from.height + to.height) / 2,
  };
}

/** Čekající jako obdélník: nejširší a nejvyšší stojící s nohama v `spot`. */
function waitingBox(stage: StageLayout) {
  return (spot: { readonly x: number; readonly y: number }): Rect => ({
    left: spot.x - stage.standingWidth / 2,
    top: spot.y - stage.standingHeight,
    width: stage.standingWidth,
    height: stage.standingHeight,
  });
}

function right(rect: Rect): number {
  return rect.left + rect.width;
}

function bottom(rect: Rect): number {
  return rect.top + rect.height;
}

function inside(inner: Rect, outer: Rect): boolean {
  return (
    inner.left >= outer.left - TOLERANCE &&
    inner.top >= outer.top - TOLERANCE &&
    right(inner) <= right(outer) + TOLERANCE &&
    bottom(inner) <= bottom(outer) + TOLERANCE
  );
}

describe('#202 AC2: autobus přijede, zastaví a odjede', () => {
  it('na zastávce stojí autobus celý ve scéně nad chodníkem', () => {
    for (const { name, stage } of STAGES) {
      expect(inside(stage.bus, stage.scene), name).toBe(true);
      expect(bottom(stage.bus), name).toBeLessThanOrEqual(stage.curb.top + TOLERANCE);
    }
  });

  it('přijíždí zleva celý mimo scénu a odjíždí doprava celý mimo scénu', () => {
    for (const { name, stage } of STAGES) {
      expect(stage.arriveFromLeft + stage.bus.width, name).toBeLessThanOrEqual(
        stage.scene.left + TOLERANCE,
      );
      expect(stage.departToLeft, name).toBeGreaterThanOrEqual(right(stage.scene) - TOLERANCE);
    }
  });

  it('dveře jsou v obrázku autobusu mezi 4. a 5. oknem', () => {
    expect(BUS_DOOR.left).toBeGreaterThan(right(BUS_WINDOWS[3] as Rect));
    expect(right(BUS_DOOR)).toBeLessThan((BUS_WINDOWS[4] as Rect).left);
  });
});

describe('#202 AC2: cestující jsou vidět v oknech', () => {
  it('v každém okně jsou 2 místa a hlava sedícího je uvnitř okna', () => {
    for (const { name, stage } of STAGES) {
      expect(stage.seats, name).toHaveLength(2 * stage.windows.length);
      stage.seats.forEach((seat, index) => {
        const window = stage.windows[Math.floor(index / 2)] as Rect;
        expect(seat.x, `${name}, místo ${index + 1}`).toBeGreaterThan(window.left);
        expect(seat.x, `${name}, místo ${index + 1}`).toBeLessThan(right(window));
        expect(seat.y, `${name}, místo ${index + 1}`).toBeGreaterThanOrEqual(window.top);
        expect(seat.y, `${name}, místo ${index + 1}`).toBeLessThan(bottom(window));
      });
    }
  });

  it('sedící je vyšší než okno, takže je vidět hlava i ramena a nohy schová karoserie', () => {
    for (const { name, stage } of STAGES) {
      const window = stage.windows[0] as Rect;
      const seat = stage.seats[0];
      expect(stage.seatedHeight, name).toBeGreaterThan(window.height);
      expect((seat?.y ?? 0) + stage.seatedHeight, name).toBeLessThanOrEqual(stage.bus.height);
    }
  });
});

describe('#202 AC3: nápověda očísluje cestující čitelně', () => {
  it('odznak s číslem má aspoň 22 px, je ve scéně a žádné dva odznaky se nepřekrývají', () => {
    for (const { name, stage, cssPerUnit } of STAGES) {
      expect(stage.badgeSize * cssPerUnit, name).toBeGreaterThanOrEqual(MIN_BADGE_CSS - TOLERANCE);
      const boxes = stage.badges.map((badge) => ({
        left: stage.bus.left + badge.x - stage.badgeSize / 2,
        top: stage.bus.top + badge.y - stage.badgeSize / 2,
        width: stage.badgeSize,
        height: stage.badgeSize,
      }));
      boxes.forEach((box, index) => {
        expect(inside(box, stage.scene), `${name}, odznak ${index + 1}`).toBe(true);
        for (const other of boxes.slice(index + 1)) {
          const apart =
            right(box) <= other.left + TOLERANCE ||
            right(other) <= box.left + TOLERANCE ||
            bottom(box) <= other.top + TOLERANCE ||
            bottom(other) <= box.top + TOLERANCE;
          expect(apart, `${name}, odznak ${index + 1}`).toBe(true);
        }
      });
    }
  });
});

describe('#202 AC2: čekající jsou na zastávce vidět dřív, než se otevřou dveře', () => {
  it('na zastávce je místo pro 5 čekajících', () => {
    for (const { name, stage } of STAGES) {
      expect(stage.waiting, name).toHaveLength(MAX_CHANGE);
    }
  });

  it('čekající se nikdy nepřekrývají a stojí celí ve scéně, ať jich čeká 1 až 5', () => {
    for (const { name, stage } of STAGES) {
      for (let count = 1; count <= MAX_CHANGE; count += 1) {
        const boxes = stage.waiting.slice(0, count).map(waitingBox(stage));
        boxes.forEach((box, index) => {
          const label = `${name}, čeká ${count}, ${index + 1}.`;
          expect(inside(box, stage.scene), label).toBe(true);
          for (const other of boxes.slice(index + 1)) {
            expect(overlaps(box, other), label).toBe(false);
          }
        });
      }
    }
  });

  it('čekající nezakryjí cestující v oknech: na iPadu stojí vedle autobusu, na telefonu před ním hlavou pod okny', () => {
    for (const { name, stage } of STAGES) {
      for (const box of stage.waiting.map(waitingBox(stage))) {
        if (stage.waitingPlace === 'beside') {
          expect(right(box), name).toBeLessThanOrEqual(stage.bus.left + TOLERANCE);
        } else {
          const windowsBottom =
            stage.bus.top + Math.max(...stage.windows.map((window) => bottom(window)));
          expect(box.top, name).toBeGreaterThanOrEqual(windowsBottom - TOLERANCE);
          expect(right(box), name).toBeLessThanOrEqual(
            stage.bus.left + stage.door.left + TOLERANCE,
          );
        }
      }
    }
  });

  it('nastupující dojdou ke dveřím a vystupující odejdou doprava za okraj scény', () => {
    for (const { name, stage } of STAGES) {
      const doorLeft = stage.bus.left + stage.door.left;
      expect(stage.doorFeet.x, name).toBeGreaterThan(doorLeft);
      expect(stage.doorFeet.x, name).toBeLessThan(doorLeft + stage.door.width);
      expect(stage.walkAwayFeet.x - stage.standingWidth / 2, name).toBeGreaterThanOrEqual(
        right(stage.scene) - TOLERANCE,
      );
    }
  });
});

describe('#202 AC2: dveře a řidič nezakryjí ani nepřidají cestující', () => {
  it('křídla dveří nezakryjí žádné okno s cestujícími, zavřená, otevřená ani v půli', () => {
    for (const { name, stage } of STAGES) {
      const { closed, open } = stage.doorPanels;
      const halfway = closed.map((panel, index) => between(panel, open[index] as Rect));
      for (const [state, panels] of [
        ['zavřené', closed],
        ['otevřené', open],
        ['v půli', halfway],
      ] as const) {
        for (const panel of panels) {
          for (const window of stage.windows) {
            expect(overlaps(panel, window), `${name}, dveře ${state}`).toBe(false);
          }
        }
      }
    }
  });

  it('otevřené dveře uvolní aspoň polovinu šířky dveří pro nastupující', () => {
    for (const { name, stage } of STAGES) {
      const [left, right_] = stage.doorPanels.open;
      const opening = right_.left - right(left);
      expect(opening, name).toBeGreaterThanOrEqual(stage.door.width / 2);
    }
  });

  it('okno řidiče je mimo okna cestujících a je ztmavené, aby ho dítě nepočítalo', () => {
    expect(STAGE_STYLE.driverShadeAlpha).toBeGreaterThanOrEqual(0.6);
    for (const { name, stage } of STAGES) {
      for (const window of stage.windows) {
        expect(overlaps(stage.driverWindow, window), name).toBe(false);
      }
      expect(inside(stage.driverWindow, { ...stage.bus, left: 0, top: 0 }), name).toBe(true);
    }
  });
});

describe('#202 AC7, #206 AC3: cestující v autobuse jsou dost velcí', () => {
  it('na telefonu zabere autobus aspoň 0,65 šířky scény (i nízké telefony na šířku), na iPadu (i nízkém 932 × 500) aspoň 0,4', () => {
    for (const { name, stage, phone } of STAGES) {
      expect(stage.bus.width / stage.scene.width, name).toBeGreaterThanOrEqual(phone ? 0.65 : 0.4);
    }
  });

  it('okno s cestujícími (viditelná část sedícího) je aspoň 34 px vysoké, na iPadu aspoň 40 px, i v patrovém autobuse do 20', () => {
    for (const { name, stage, phone, cssPerUnit } of STAGES) {
      const windowCss = (stage.windows[0]?.height ?? 0) * cssPerUnit;
      expect(windowCss, name).toBeGreaterThanOrEqual(minWindowCss(phone) - TOLERANCE);
    }
  });
});

describe('#202 AC6: ulice se zastávkou je pozadí celé scény', () => {
  it('obrázek ulice pokryje celou scénu a výřez je uvnitř obrázku', () => {
    for (const { name, stage } of STAGES) {
      const { background } = stage;
      const image: Rect = {
        left: background.x,
        top: background.y,
        width: STREET_IMAGE.width * background.scale,
        height: STREET_IMAGE.height * background.scale,
      };
      expect(inside(stage.scene, image), name).toBe(true);
      const crop = background.crop;
      expect(crop.left, name).toBeGreaterThanOrEqual(-TOLERANCE);
      expect(crop.top, name).toBeGreaterThanOrEqual(-TOLERANCE);
      expect(right(crop), name).toBeLessThanOrEqual(STREET_IMAGE.width + TOLERANCE);
      expect(bottom(crop), name).toBeLessThanOrEqual(STREET_IMAGE.height + TOLERANCE);
    }
  });
});
