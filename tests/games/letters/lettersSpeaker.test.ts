import { describe, expect, it } from 'vitest';

import { letterLine } from '../../../src/games/letters/logic/lettersLines';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import {
  openLetters,
  roundsStarted,
  solveRound,
  tapLetter,
  tapSpeaker,
  targetIndex,
  waitUntil,
  wrongIndexes,
} from './lettersFakes';
import type { TestLetters } from './lettersFakes';

/**
 * Testy k #214 AC5 (okrajové případy):
 * - reproduktor kdykoli během kola znovu řekne hledané písmeno a přeruší
 *   hlas, který zrovna mluví (hlasy se nikdy nepřekrývají),
 * - na písmeno jde ťuknout i během hlasu (hlas se přeruší, ťuknutí se
 *   vyhodnotí normálně; hlídá i `lettersAnswer.test.ts`),
 * - ťuknutí během oslavy a přechodu do dalšího kola nemá žádný účinek,
 * - při dotyku dvěma prsty naráz se počítá jen první,
 * - nenačtená nahrávka nebo zamčený zvuk hru nezastaví a reproduktor
 *   zkusí nahrávku přehrát znovu.
 */

const LINE_MS = 1000;

function settledGame(): TestLetters {
  const test = openLetters({ lineMs: LINE_MS });
  test.timers.advance(2 * LINE_MS);
  return test;
}

/** Co dítě vidělo a slyšelo od otevření hry (změny, tóny, věty, hvězdičky). */
function history(test: TestLetters) {
  return {
    changes: [...test.changes],
    sounds: [...test.sounds.played],
    lines: [...test.voice.played],
    blocked: [...test.voice.blocked],
    stops: test.voice.stopped,
    stars: test.session.starCount(),
    phase: test.session.phase(),
    states: [...test.session.choiceStates()],
  };
}

/** Ťukne na všechna písmena a reproduktor; každé ťuknutí musí být bez účinku. */
function tapEverything(test: TestLetters, label: string): void {
  for (const index of [0, 1, 2]) {
    expect(tapLetter(test, index), `${label}, písmeno ${index + 1}`).toBe('ignored');
  }
  expect(tapSpeaker(test), `${label}, reproduktor`).toBe('ignored');
}

describe('#214 AC5: reproduktor znovu řekne hledané písmeno', () => {
  it('ťuknutí na reproduktor po dohraném hlasu řekne hledané písmeno', () => {
    const test = settledGame();
    expect(tapSpeaker(test)).toBe('repeated');
    expect(test.voice.lines().at(-1)).toBe(letterLine(test.session.target()));
  });

  it('reproduktor jde použít opakovaně, i po chybě, a kolo se tím nemění', () => {
    const test = settledGame();
    const target = test.session.target();
    tapSpeaker(test);
    test.timers.advance(LINE_MS);
    tapLetter(test, wrongIndexes(test)[0] ?? 0);
    test.timers.advance(2 * LINE_MS);
    tapSpeaker(test);
    expect(test.voice.lines().at(-1)).toBe(letterLine(target));
    expect(test.session.target()).toBe(target);
    expect(test.session.starCount()).toBe(0);
    expect(roundsStarted(test)).toBe(1);
  });

  it('reproduktor během úvodní věty ji přeruší a řekne hledané písmeno, nic přes sebe', () => {
    const test = openLetters({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    const stops = test.voice.stopped;
    tapSpeaker(test);
    expect(test.voice.stopped).toBeGreaterThan(stops);
    expect(test.voice.lines().at(-1)).toBe(letterLine(test.session.target()));
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('rychlé opakované ťukání na reproduktor: každé přeruší předchozí hlas, nikdy dva naráz', () => {
    const test = settledGame();
    const before = test.voice.lines().length;
    for (let tap = 0; tap < 6; tap += 1) {
      tapSpeaker(test);
      test.timers.advance(150);
    }
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
    expect(test.voice.linesSince(before)).toEqual(
      Array.from({ length: 6 }, () => letterLine(test.session.target())),
    );
  });

  it('reproduktor během vysvětlení chyby přeruší hlas a hlasy se nepřekrývají', () => {
    const test = settledGame();
    tapLetter(test, wrongIndexes(test)[0] ?? 0);
    test.timers.advance(LINE_MS / 2);
    tapSpeaker(test);
    expect(test.voice.lines().at(-1)).toBe(letterLine(test.session.target()));
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });
});

describe('#214 AC5: ťuknutí během oslavy a přechodu do dalšího kola nemá účinek', () => {
  // Dvě stejné hry (stejný seed): v jedné dítě během oslavy ťuká, ve
  // druhé ne. Obě musí dopadnout úplně stejně.
  it('ťukání na písmena i reproduktor po správné odpovědi až do dalšího kola nic nezmění', () => {
    const tapped = settledGame();
    const quiet = settledGame();
    tapLetter(tapped, targetIndex(tapped));
    tapLetter(quiet, targetIndex(quiet));
    for (let step = 0; step < 400 && roundsStarted(quiet) === 1; step += 1) {
      tapEverything(tapped, `po ${step * 5} ms`);
      tapped.timers.advance(5);
      quiet.timers.advance(5);
    }
    expect(roundsStarted(quiet), 'začne právě jedno další kolo').toBe(2);
    tapped.timers.advance(5_000);
    quiet.timers.advance(5_000);
    expect(history(tapped)).toEqual(history(quiet));
    expect(roundsStarted(tapped), 'žádné druhé kolo navíc').toBe(2);
    expect(tapped.session.starCount(), 'žádná druhá hvězdička').toBe(1);
    expect(tapped.changes.filter((change) => change.kind === 'letterWrong')).toEqual([]);
  });

  it('ťukání během konfet po 10. hvězdičce nic nezmění a po konfetách začne jedno kolo', () => {
    const tapped = openLetters({ lineMs: LINE_MS });
    const quiet = openLetters({ lineMs: LINE_MS });
    for (const test of [tapped, quiet]) {
      for (let round = 0; round < STARS_PER_SET - 1; round += 1) {
        solveRound(test);
      }
      tapLetter(test, targetIndex(test));
      waitUntil(test, () => test.session.phase() === 'confetti');
    }
    const rounds = roundsStarted(quiet);
    for (let step = 0; step < 2000 && quiet.session.phase() === 'confetti'; step += 1) {
      tapEverything(tapped, `konfety po ${step * 10} ms`);
      tapped.timers.advance(10);
      quiet.timers.advance(10);
    }
    tapped.timers.advance(5_000);
    quiet.timers.advance(5_000);
    expect(history(tapped)).toEqual(history(quiet));
    expect(roundsStarted(tapped)).toBe(rounds + 1);
    expect(tapped.session.starCount()).toBe(0);
    expect(tapped.changes.filter((change) => change.kind === 'letterWrong')).toEqual([]);
  });
});

describe('#214 AC5: při dotyku dvěma prsty naráz se počítá jen první', () => {
  it('první prst na správném, druhý na špatném písmenu: hvězdička a žádná chyba', () => {
    const test = settledGame();
    const right = targetIndex(test);
    const wrong = wrongIndexes(test)[0] ?? 0;
    expect(test.session.pointerDown(1, { kind: 'letter', index: right })).toBe('correct');
    expect(test.session.pointerDown(2, { kind: 'letter', index: wrong })).toBe('ignored');
    test.session.pointerUp(2);
    test.session.pointerUp(1);
    expect(test.session.starCount()).toBe(1);
    expect(test.session.choiceStates()[wrong]).not.toBe('dimmed');
    expect(test.changes.filter((change) => change.kind === 'letterWrong')).toEqual([]);
  });

  it('první prst na špatném, druhý na správném písmenu: počítá se jen chyba, hvězdička ne', () => {
    const test = settledGame();
    const right = targetIndex(test);
    const wrong = wrongIndexes(test)[0] ?? 0;
    expect(test.session.pointerDown(1, { kind: 'letter', index: wrong })).toBe('wrong');
    expect(test.session.pointerDown(2, { kind: 'letter', index: right })).toBe('ignored');
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(test.session.starCount()).toBe(0);
    expect(test.session.phase()).toBe('waiting');
    expect(test.session.choiceStates()[right]).toBe('open');
  });

  it('druhý prst se nepočítá, dokud první leží, ani když první prst zvedne dřív druhý', () => {
    const test = settledGame();
    const [first, second] = wrongIndexes(test);
    if (first === undefined || second === undefined) {
      throw new Error('kolo má mít dvě špatná písmena');
    }
    test.session.pointerDown(1, { kind: 'letter', index: first });
    test.session.pointerDown(2, { kind: 'letter', index: second });
    test.session.pointerUp(2);
    test.session.pointerUp(1);
    expect(test.session.choiceStates()[second]).toBe('open');
    expect(test.changes.filter((change) => change.kind === 'letterWrong')).toHaveLength(1);
  });

  it('prst na reproduktoru a druhý na písmenu: počítá se jen reproduktor', () => {
    const test = settledGame();
    expect(test.session.pointerDown(1, { kind: 'speaker' })).toBe('repeated');
    expect(test.session.pointerDown(2, { kind: 'letter', index: targetIndex(test) })).toBe(
      'ignored',
    );
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(test.session.starCount()).toBe(0);
  });

  // #214 UX kontrola: když se zvednutí prstu ztratí (systém dotyk nedohlásí),
  // nové kolo se tím nezablokuje.
  it('prst, jehož zvednutí se ztratilo, nezablokuje další kolo', () => {
    const test = settledGame();
    expect(test.session.pointerDown(1, { kind: 'letter', index: targetIndex(test) })).toBe(
      'correct',
    );
    waitUntil(test, () => roundsStarted(test) > 1);
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.session.starCount()).toBe(2);
  });

  it('po zvednutí obou prstů se další ťuknutí počítá normálně', () => {
    const test = settledGame();
    test.session.pointerDown(1, { kind: 'speaker' });
    test.session.pointerDown(2, { kind: 'letter', index: targetIndex(test) });
    test.session.pointerUp(1);
    test.session.pointerUp(2);
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#214 AC5: nenačtená nahrávka nebo zamčený zvuk hru nezastaví', () => {
  it('se zamčeným zvukem jde hrát: chyba i správná odpověď se vyhodnotí a přijde další kolo', () => {
    const test = openLetters({ lineMs: LINE_MS, audioUnlocked: false });
    expect(test.voice.blocked).toContain('intro');
    expect(tapLetter(test, wrongIndexes(test)[0] ?? 0)).toBe('wrong');
    test.timers.advance(3 * LINE_MS);
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    expect(test.session.starCount()).toBe(1);
    waitUntil(test, () => roundsStarted(test) > 1);
    expect(test.session.phase()).toBe('waiting');
  });

  it('se zamčeným zvukem reproduktor zkusí hledané písmeno přehrát znovu a po odemčení zazní', () => {
    const test = openLetters({ lineMs: LINE_MS, audioUnlocked: false });
    test.timers.advance(3 * LINE_MS);
    const target = letterLine(test.session.target());
    const blocked = test.voice.blocked.length;
    expect(tapSpeaker(test)).toBe('repeated');
    expect(test.voice.blocked.slice(blocked)).toEqual([target]);
    test.voice.unlocked = true;
    tapSpeaker(test);
    expect(test.voice.lines().at(-1)).toBe(target);
  });

  it('nenačtená nahrávka hru nezastaví: chyba, správná odpověď i další kolo proběhnou', () => {
    const test = openLetters({ lineMs: LINE_MS });
    for (const letter of test.session.choices()) {
      test.voice.broken.add(letterLine(letter));
    }
    test.voice.broken.add('intro');
    test.timers.advance(3 * LINE_MS);
    expect(tapLetter(test, wrongIndexes(test)[0] ?? 0)).toBe('wrong');
    test.timers.advance(3 * LINE_MS);
    expect(tapLetter(test, targetIndex(test))).toBe('correct');
    waitUntil(test, () => roundsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });

  it('po nenačtené nahrávce reproduktor zkusí nahrávku hledaného písmena přehrát znovu', () => {
    const test = openLetters({ lineMs: LINE_MS });
    const target = letterLine(test.session.target());
    test.voice.broken.add(target);
    test.timers.advance(3 * LINE_MS);
    const failed = test.voice.failed.filter((line) => line === target).length;
    tapSpeaker(test);
    expect(test.voice.failed.filter((line) => line === target)).toHaveLength(failed + 1);
    test.voice.broken.delete(target);
    tapSpeaker(test);
    expect(test.voice.lines().at(-1)).toBe(target);
  });
});

/**
 * Safari odemkne zvuk až chvíli po ťuknutí v menu, kdy už hra běží
 * (oprava k #214: na iPadu Písmenka mlčela). Scéna volá `audioReady`
 * v každém snímku, jakmile je zvuk odemčený.
 */
describe('#214 AC5: zvuk odemčený až po otevření hry', () => {
  it('když se zvuk odemkne až po otevření hry, zazní úvod a pak hledané písmeno', () => {
    const test = openLetters({ lineMs: LINE_MS, audioUnlocked: false });
    expect(test.voice.lines()).toEqual([]);
    test.voice.unlocked = true;
    test.session.audioReady();
    // Scéna volá audioReady v každém snímku, úvod se tím nesmí restartovat.
    test.session.audioReady();
    test.timers.advance(LINE_MS / 2);
    test.session.audioReady();
    test.timers.advance(2 * LINE_MS);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual(['intro', letterLine(test.session.target())]);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('když už hledané písmeno zaznělo, odemčení nic nezopakuje', () => {
    const test = openLetters({ lineMs: LINE_MS });
    test.timers.advance(2 * LINE_MS);
    const heard = test.voice.lines();
    expect(heard).toEqual(['intro', letterLine(test.session.target())]);
    test.session.audioReady();
    test.timers.advance(2 * LINE_MS);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual(heard);
  });

  it('když zvuk zůstal zamčený celé kolo, v dalším kole po odemčení zazní úvod a nové písmeno', () => {
    const test = openLetters({ lineMs: LINE_MS, audioUnlocked: false });
    solveRound(test);
    waitUntil(test, () => roundsStarted(test) > 1);
    test.voice.unlocked = true;
    test.session.audioReady();
    test.timers.advance(2 * LINE_MS);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual(['intro', letterLine(test.session.target())]);
  });

  it('odemčení během oslavy nic neřekne, hledané písmeno zazní až s dalším kolem', () => {
    const test = openLetters({ lineMs: LINE_MS, audioUnlocked: false });
    tapLetter(test, targetIndex(test));
    test.voice.unlocked = true;
    test.session.audioReady();
    expect(test.voice.lines()).toEqual([]);
    waitUntil(test, () => roundsStarted(test) > 1);
    test.session.audioReady();
    test.timers.advance(2 * LINE_MS);
    test.session.audioReady();
    expect(test.voice.lines()).toEqual([letterLine(test.session.target())]);
  });
});
