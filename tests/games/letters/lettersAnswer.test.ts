import { describe, expect, it } from 'vitest';

import { letterLine } from '../../../src/games/letters/logic/lettersLines';
import {
  openLetters,
  roundsStarted,
  solveRound,
  tapLetter,
  targetIndex,
  waitUntil,
  wrongIndexes,
} from './lettersFakes';
import type { TestLetters } from './lettersFakes';

/**
 * Testy k #214 AC3 (správné písmeno) a AC4 (špatné písmeno).
 *
 * AC3: ťuknutí na správné písmeno ve stejném okamžiku spustí oslavu
 * (zvuk `correct`, změna `letterFound`) a rozsvítí hvězdičku (změna
 * `starAdded`, `starCount()` o 1 víc). Další kolo začne nejpozději 2 s po
 * ťuknutí.
 *
 * AC4: po ťuknutí na špatné písmeno hlas řekne, které písmeno to je, pak
 * znovu hledané. Písmeno se zatřese (změna `letterWrong`), zešedne
 * (`dimmed`) a už na ně nejde ťuknout. Žádný trestající zvuk, nic se
 * nebere; hvězdička přijde i po chybách. Po dvou chybách zbude jen
 * správné písmeno.
 */

const LINE_MS = 500;

/** Otevřená hra po dohrání úvodní věty a hledaného písmena. */
function settledGame(seed?: number): TestLetters {
  const test = openLetters({ seed, lineMs: LINE_MS });
  test.timers.advance(2 * LINE_MS);
  return test;
}

function changesSince(test: TestLetters, atMs: number) {
  return test.changes.filter((change) => change.atMs >= atMs);
}

function firstWrong(test: TestLetters): number {
  const index = wrongIndexes(test)[0];
  if (index === undefined) {
    throw new Error('kolo nemá špatné písmeno');
  }
  return index;
}

describe('#214 AC3: správné písmeno', () => {
  it('ťuknutí na správné písmeno ve stejném okamžiku spustí oslavu se zvukem a rozsvítí hvězdičku', () => {
    const test = settledGame();
    const index = targetIndex(test);
    const tappedAt = test.timers.now;
    expect(tapLetter(test, index)).toBe('correct');

    expect(test.session.starCount()).toBe(1);
    expect(test.session.phase()).toBe('celebrating');
    expect(test.session.choiceStates()[index]).toBe('found');
    const now = changesSince(test, tappedAt);
    expect(now).toContainEqual(
      expect.objectContaining({ kind: 'letterFound', index, atMs: tappedAt }),
    );
    expect(now).toContainEqual(expect.objectContaining({ kind: 'starAdded', atMs: tappedAt }));
    expect(test.sounds.played).toContainEqual({ name: 'correct', atMs: tappedAt });
  });

  it('další kolo začne nejpozději 2 s po ťuknutí na správné písmeno', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const test = settledGame(seed);
      tapLetter(test, targetIndex(test));
      test.timers.advance(2000);
      expect(roundsStarted(test), `seed ${seed}`).toBe(2);
      expect(test.session.phase(), `seed ${seed}`).toBe('waiting');
      expect(test.session.choiceStates(), `seed ${seed}`).toEqual(['open', 'open', 'open']);
    }
  });

  it('v každém z prvních devíti kol přijde další kolo do 2 s a hvězdiček přibývá po jedné', () => {
    const test = settledGame();
    for (let round = 1; round <= 9; round += 1) {
      tapLetter(test, targetIndex(test));
      expect(test.session.starCount(), `kolo ${round}`).toBe(round);
      test.timers.advance(2000);
      expect(roundsStarted(test), `kolo ${round}`).toBe(round + 1);
    }
  });

  it('správné písmeno ťuknuté během hlasu hlas přeruší a vyhodnotí se normálně', () => {
    const test = openLetters({ lineMs: 3000 });
    // Úvodní věta ještě zní.
    test.timers.advance(100);
    const stopsBefore = test.voice.stopped;
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.voice.stopped).toBeGreaterThan(stopsBefore);
    expect(test.voice.isSounding()).toBe(false);
    expect(test.session.starCount()).toBe(1);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('po přerušené úvodní větě hledané písmeno starého kola už nezazní, nové kolo řekne své', () => {
    const test = openLetters({ lineMs: 3000 });
    const oldTarget = test.session.target();
    test.timers.advance(100);
    tapLetter(test, targetIndex(test));
    waitUntil(test, () => roundsStarted(test) > 1);
    test.timers.advance(10_000);
    expect(test.voice.lines()).not.toContain(letterLine(oldTarget));
    expect(test.voice.lines()).toContain(letterLine(test.session.target()));
    expect(test.voice.overlaps).toEqual([]);
  });
});

describe('#214 AC4: špatné písmeno', () => {
  it('hlas řekne, které písmeno dítě ťuklo, a potom znovu hledané písmeno', () => {
    const test = settledGame();
    const wrong = firstWrong(test);
    const wrongLetter = test.session.choices()[wrong];
    const before = test.voice.lines().length;
    expect(tapLetter(test, wrong)).toBe('wrong');
    test.timers.advance(2 * LINE_MS);
    expect(test.voice.linesSince(before)).toEqual([
      letterLine(wrongLetter ?? 'A'),
      letterLine(test.session.target()),
    ]);
  });

  it('špatné písmeno se zatřese a zešedne, ostatní zůstanou', () => {
    const test = settledGame();
    const wrong = firstWrong(test);
    const tappedAt = test.timers.now;
    tapLetter(test, wrong);
    expect(test.changes).toContainEqual(
      expect.objectContaining({ kind: 'letterWrong', index: wrong, atMs: tappedAt }),
    );
    const states = test.session.choiceStates();
    expect(states[wrong]).toBe('dimmed');
    expect(states.filter((state) => state === 'open')).toHaveLength(2);
    expect(test.session.phase()).toBe('waiting');
  });

  it('na zešedlé písmeno už nejde ťuknout: nepočítá se jako chyba, nic nezazní a nic se nezmění', () => {
    const test = settledGame();
    const wrong = firstWrong(test);
    tapLetter(test, wrong);
    test.timers.advance(2 * LINE_MS);
    const spoken = test.voice.lines().length;
    const sounds = test.sounds.played.length;
    const changes = test.changes.length;
    const stops = test.voice.stopped;
    expect(tapLetter(test, wrong)).toBe('ignored');
    test.timers.advance(2 * LINE_MS);
    expect(test.voice.lines()).toHaveLength(spoken);
    expect(test.sounds.played).toHaveLength(sounds);
    expect(test.changes).toHaveLength(changes);
    expect(test.voice.stopped).toBe(stops);
    expect(test.session.choiceStates()[wrong]).toBe('dimmed');
  });

  it('chyba nezahraje trestající zvuk a nic nebere', () => {
    const test = settledGame();
    solveRound(test);
    solveRound(test);
    test.timers.advance(2 * LINE_MS);
    const soundsBefore = test.sounds.played.length;
    for (const wrong of wrongIndexes(test)) {
      tapLetter(test, wrong);
      test.timers.advance(2 * LINE_MS);
    }
    const after = test.sounds.names().slice(soundsBefore);
    expect(after).not.toContain('wrong');
    expect(after, 'za chybu není oslava ani hvězdička').not.toContain('correct');
    expect(after).not.toContain('star');
    expect(test.session.starCount()).toBe(2);
    expect(roundsStarted(test), 'kolo pokračuje').toBe(3);
  });

  it('po dvou chybách zbude jen správné písmeno', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const test = settledGame(seed);
      for (const wrong of wrongIndexes(test)) {
        tapLetter(test, wrong);
        test.timers.advance(2 * LINE_MS);
      }
      const states = test.session.choiceStates();
      expect(states[targetIndex(test)], `seed ${seed}`).toBe('open');
      expect(
        states.filter((state) => state === 'dimmed'),
        `seed ${seed}`,
      ).toHaveLength(2);
    }
  });

  it('hvězdička přijde i za správnou odpověď po jedné i po dvou chybách', () => {
    const test = settledGame();
    tapLetter(test, firstWrong(test));
    test.timers.advance(2 * LINE_MS);
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);

    waitUntil(test, () => roundsStarted(test) > 1);
    test.timers.advance(LINE_MS);
    for (const wrong of wrongIndexes(test)) {
      tapLetter(test, wrong);
      test.timers.advance(2 * LINE_MS);
    }
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.session.starCount()).toBe(2);
  });

  it('špatné písmeno ťuknuté během hlasu hlas přeruší a hlasy se nepřekrývají', () => {
    const test = openLetters({ lineMs: 3000 });
    test.timers.advance(100);
    const stopsBefore = test.voice.stopped;
    const wrong = firstWrong(test);
    const wrongLetter = test.session.choices()[wrong] ?? 'A';
    expect(tapLetter(test, wrong)).toBe('wrong');
    expect(test.voice.stopped).toBeGreaterThan(stopsBefore);
    expect(test.voice.lines().at(-1)).toBe(letterLine(wrongLetter));
    test.timers.advance(3000);
    expect(test.voice.lines().at(-1)).toBe(letterLine(test.session.target()));
    expect(test.voice.overlaps).toEqual([]);
  });

  it('druhá chyba během vysvětlení první: hlas řekne druhé písmeno, pak jednou hledané, nic přes sebe', () => {
    const test = settledGame();
    const [first, second] = wrongIndexes(test);
    if (first === undefined || second === undefined) {
      throw new Error('kolo má mít dvě špatná písmena');
    }
    const secondLetter = test.session.choices()[second] ?? 'A';
    const before = test.voice.lines().length;
    tapLetter(test, first);
    test.timers.advance(LINE_MS / 2);
    tapLetter(test, second);
    test.timers.advance(4 * LINE_MS);
    const target = letterLine(test.session.target());
    const spoken = test.voice.linesSince(before);
    expect(spoken.at(-2)).toBe(letterLine(secondLetter));
    expect(spoken.at(-1)).toBe(target);
    expect(spoken.filter((line) => line === target)).toHaveLength(1);
    expect(test.voice.overlaps).toEqual([]);
  });
});
