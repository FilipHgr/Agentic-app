import { describe, expect, it } from 'vitest';

import { SOUNDS, soundLengthSeconds } from '../../../src/games/counting/logic/answerSounds';
import {
  isPlaceLitAt,
  mapClosableFromMs,
  markerShareAt,
} from '../../../src/shared/logic/mapAnimation';
import { mapShowMs } from '../../../src/shared/logic/progressMap';
import type { MapMove } from '../../../src/shared/logic/progressMap';
import { LATEST_ARRIVAL_MS, allMoves } from './mapAnimationHelpers';
import type { MoveCase } from './mapAnimationHelpers';

/**
 * Testy k #145 AC3 a AC4 na časové ose karty (čistá logika, bez sezení):
 * karta je otevřená 7 s u kroku i u cíle, všechno se do 7 s vejde
 * a ťuknutím jde kartu zavřít až po doběhnutí animace. #154 AC3 posouvá
 * hranici ťuknutí o let hvězdiček do mapy (`starFlight.test.ts`). Od #212
 * cíl klíč nedává, takže se v cíli čeká jen na melodii cíle.
 * Každé pravidlo projde v cyklu všechny kroky na všech 5 mapách
 * (`allMoves`), popis případu je ve zprávě `expect`.
 *
 * Navržené rozhraní:
 * - `mapShowMs(move)` v `progressMap.ts` vrátí 7 000 ms u kroku i u cíle
 *   (nahrazuje 3 s a 5 s z #133 a #135),
 * - `mapClosableFromMs(move: MapMove): number` v `mapAnimation.ts`: od
 *   kolika ms od ukázání karty ji ťuknutí zavře.
 */

/** Jak dlouho je karta otevřená, když na ni dítě neťukne (AC3). */
const CARD_OPEN_MS = 7000;

/** Kdy se časová osa kontroluje: po 1 ms až o 1 s za zavření karty. */
const CHECK_UNTIL_MS = CARD_OPEN_MS + 1000;

/** První ms, kdy platí `condition`, nebo `null`. */
function firstMs(condition: (ms: number) => boolean): number | null {
  for (let ms = 0; ms <= CHECK_UNTIL_MS; ms += 1) {
    if (condition(ms)) {
      return ms;
    }
  }
  return null;
}

function stopMoves(): MoveCase[] {
  return allMoves().filter(({ move }) => !move.reachedGoal);
}

function goalMoves(): MoveCase[] {
  return allMoves().filter(({ move }) => move.reachedGoal);
}

/** Kdy značka stojí na novém místě a místo svítí. */
function standingAndLitMs(move: MapMove): number | null {
  return firstMs((ms) => markerShareAt(ms) >= 1 && isPlaceLitAt(move, move.to, ms));
}

/** Kdy dohraje melodie cíle (začne, když značka dojde). */
function goalMelodyEndMs(): number {
  const arrived = firstMs((ms) => markerShareAt(ms) >= 1) ?? CHECK_UNTIL_MS;
  return arrived + soundLengthSeconds(SOUNDS.mapGoal) * 1000;
}

describe('#145 AC3: karta zůstane otevřená 7 s od ukázání, u kroku i u cíle', () => {
  it('na zastávce i v cíli je karta otevřená 7 s', () => {
    for (const { label, move } of allMoves()) {
      expect(mapShowMs(move), label).toBe(CARD_OPEN_MS);
    }
  });

  // #154 AC3: 1,5 s se posouvá o let hvězdiček (`LATEST_ARRIVAL_MS`).
  it('značka dojde nejvýš 1,5 s po doletu hvězdiček a melodie cíle dohraje dřív, než se karta po 7 s zavře', () => {
    for (const { label, move } of allMoves()) {
      const arrived = firstMs((ms) => markerShareAt(ms) >= 1);
      expect(arrived, label).not.toBeNull();
      expect(arrived ?? Infinity, label).toBeLessThanOrEqual(LATEST_ARRIVAL_MS);
      if (move.reachedGoal) {
        expect(goalMelodyEndMs(), label).toBeLessThanOrEqual(mapShowMs(move));
      }
    }
  });
});

describe('#145 AC4: ťuknutí kartu zavře až po doběhnutí animace', () => {
  // #154 AC3: 1,5 s se posouvá o let hvězdiček (`LATEST_ARRIVAL_MS`).
  it('na zastávce jde kartu zavřít, jakmile značka stojí a místo se rozsvítilo, nejpozději 1,5 s po doletu hvězdiček', () => {
    const moves = stopMoves();
    expect(moves.length).toBeGreaterThan(0);
    for (const { label, move } of moves) {
      const closable = mapClosableFromMs(move);
      expect(closable, label).toBe(standingAndLitMs(move));
      expect(closable, label).toBeLessThanOrEqual(LATEST_ARRIVAL_MS);
    }
  });

  it('v cíli jde kartu zavřít od konce melodie cíle, bez čekání na klíč', () => {
    const melodyEnd = goalMelodyEndMs();
    for (const { label, move } of goalMoves()) {
      const closable = mapClosableFromMs(move);
      expect(closable, label).toBeGreaterThanOrEqual(melodyEnd);
      expect(closable - melodyEnd, `${label}: zbytečné čekání po melodii`).toBeLessThan(1);
    }
  });

  it('kartu jde ťuknutím zavřít vždy dřív, než se po 7 s zavře sama', () => {
    for (const { label, move } of allMoves()) {
      expect(mapClosableFromMs(move), label).toBeLessThan(mapShowMs(move));
    }
  });
});
