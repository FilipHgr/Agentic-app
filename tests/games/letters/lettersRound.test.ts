import { describe, expect, it } from 'vitest';

import {
  CHOICE_COUNT,
  LETTERS,
  createLetterCycle,
  pickChoices,
} from '../../../src/games/letters/logic/letterSet';
import type { Letter } from '../../../src/games/letters/logic/letterSet';
import { letterLine } from '../../../src/games/letters/logic/lettersLines';
import {
  MemoryStorage,
  openLetters,
  roundsStarted,
  seededRandom,
  solveRound,
  targetIndex,
  targetsSoFar,
  waitUntil,
} from './lettersFakes';

/**
 * Testy k #214 AC1 a AC2: kolo Písmenek. Na začátku kola hra ukáže
 * 3 různá velká písmena ze sady 22 písmen (A–Z bez Q, W, X a Y), hledané
 * je mezi nimi vždy a hlas ho řekne s klíčovým slovem. Při otevření hry
 * nejdřív zazní úvodní věta, pak hledané písmeno.
 *
 * Cyklus (AC2): v jednom spuštění hry přijdou na řadu všechna písmena
 * sady, než se některé zopakuje. Po 22 kolech nový cyklus v jiném
 * pořadí, jehož první písmeno není poslední písmeno předchozího. Nové
 * spuštění začne nový cyklus.
 */

const CYCLE = 22;

describe('#214 AC1: sada písmen', () => {
  it('sada má 22 velkých tiskacích písmen A–Z bez Q, W, X a Y, každé jednou a v abecedním pořadí', () => {
    const expected = 'ABCDEFGHIJKLMNOPRSTUVZ'.split('');
    expect([...LETTERS]).toEqual(expected);
    expect(LETTERS).toHaveLength(CYCLE);
    for (const missing of ['Q', 'W', 'X', 'Y']) {
      expect(LETTERS as readonly string[], missing).not.toContain(missing);
    }
  });

  it('na výběr jsou vždy 3 písmena', () => {
    expect(CHOICE_COUNT).toBe(3);
  });
});

describe('#214 AC1: na začátku kola 3 různá písmena a hledané je mezi nimi', () => {
  it('v každém kole jsou 3 různá písmena ze sady a hledané je mezi nimi', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const test = openLetters({ seed });
      for (let round = 0; round < 30; round += 1) {
        const label = `seed ${seed}, kolo ${round + 1}`;
        const choices = test.session.choices();
        expect(choices, label).toHaveLength(3);
        expect(new Set(choices).size, label).toBe(3);
        for (const letter of choices) {
          expect(LETTERS, label).toContain(letter);
        }
        expect(choices, label).toContain(test.session.target());
        solveRound(test);
      }
    }
  });

  it('na začátku kola jde ťuknout na všechna 3 písmena', () => {
    const test = openLetters();
    for (let round = 0; round < 5; round += 1) {
      expect(test.session.choiceStates(), `kolo ${round + 1}`).toEqual(['open', 'open', 'open']);
      solveRound(test);
    }
  });

  it('hledané písmeno není pořád na stejném místě, časem je vlevo, uprostřed i vpravo', () => {
    const test = openLetters();
    const places = new Set<number>();
    for (let round = 0; round < 30; round += 1) {
      places.add(targetIndex(test));
      solveRound(test);
    }
    expect([...places].sort()).toEqual([0, 1, 2]);
  });

  it('ohlášení nového kola nese hledané písmeno a písmena, která dítě vidí', () => {
    const test = openLetters();
    for (let round = 0; round < 5; round += 1) {
      const started = test.changes.filter((change) => change.kind === 'roundStarted').at(-1);
      expect(started).toEqual(
        expect.objectContaining({
          target: test.session.target(),
          choices: test.session.choices(),
        }),
      );
      solveRound(test);
    }
  });

  it('výběr písmen: 3 různá písmena ze sady s hledaným, i na krajích náhody (0 a těsně pod 1)', () => {
    const randoms: Array<[string, () => number]> = [
      ['seed 3', seededRandom(3)],
      ['vždy 0', () => 0],
      ['vždy těsně pod 1', () => 0.999_999_9],
    ];
    for (const [name, random] of randoms) {
      for (const target of LETTERS) {
        const choices = pickChoices(target, random);
        const label = `${name}, hledané ${target}`;
        expect(choices, label).toHaveLength(3);
        expect(new Set(choices).size, label).toBe(3);
        expect(choices, label).toContain(target);
        for (const letter of choices) {
          expect(LETTERS, label).toContain(letter);
        }
      }
    }
  });
});

describe('#214 AC1: hlas řekne hledané písmeno s klíčovým slovem', () => {
  it('po otevření hry zazní úvodní věta a po ní hledané písmeno', () => {
    const test = openLetters({ lineMs: 500 });
    expect(test.voice.lines()).toEqual(['intro']);
    test.timers.advance(500);
    expect(test.voice.lines()).toEqual(['intro', letterLine(test.session.target())]);
  });

  it('úvodní věta zazní jen při otevření hry, další kola začnou rovnou písmenem', () => {
    const test = openLetters();
    waitUntil(test, () => test.voice.lines().length === 2);
    for (let round = 0; round < 4; round += 1) {
      solveRound(test);
      waitUntil(test, () => test.voice.lines().at(-1) === letterLine(test.session.target()));
    }
    expect(test.voice.lines().filter((line) => line === 'intro')).toHaveLength(1);
  });

  it('každé nové kolo hlas začne hledaným písmenem tohoto kola', () => {
    const test = openLetters();
    waitUntil(test, () => test.voice.lines().length === 2);
    for (let round = 0; round < 6; round += 1) {
      const before = test.voice.lines().length;
      solveRound(test);
      waitUntil(test, () => test.voice.lines().length > before);
      expect(test.voice.lines()[before], `kolo ${round + 2}`).toBe(
        letterLine(test.session.target()),
      );
    }
  });

  it('věta písmene je „letter-<písmeno malým>“ pro každé písmeno sady', () => {
    for (const letter of LETTERS) {
      expect(letterLine(letter)).toBe(`letter-${letter.toLowerCase()}`);
    }
  });

  it('nové otevření hry zase začne úvodní větou', () => {
    const first = openLetters();
    solveRound(first);
    first.session.leave();
    const again = openLetters();
    expect(again.voice.lines()).toEqual(['intro']);
  });
});

/** Zahraje `rounds` kol a vrátí hledaná písmena v pořadí. */
function playTargets(seed: number, rounds: number): Letter[] {
  const test = openLetters({ seed });
  while (roundsStarted(test) < rounds) {
    solveRound(test);
  }
  return targetsSoFar(test).slice(0, rounds);
}

function sorted(letters: readonly Letter[]): Letter[] {
  return [...letters].sort();
}

describe('#214 AC1, AC2: dvě kola po sobě nemají stejné hledané písmeno', () => {
  it('ve třech cyklech za sebou nejsou nikdy dvě stejná hledaná písmena po sobě', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const targets = playTargets(seed, 3 * CYCLE + 1);
      for (let round = 1; round < targets.length; round += 1) {
        expect(targets[round], `seed ${seed}, kolo ${round + 1}`).not.toBe(targets[round - 1]);
      }
    }
  });
});

describe('#214 AC2: všechna písmena sady přijdou na řadu, než se některé zopakuje', () => {
  it('prvních 22 kol má jako hledaná každé písmeno sady právě jednou', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      expect(sorted(playTargets(seed, CYCLE)), `seed ${seed}`).toEqual(sorted(LETTERS));
    }
  });

  it('i druhý a třetí cyklus má každé písmeno sady právě jednou', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const targets = playTargets(seed, 3 * CYCLE);
      for (let cycle = 0; cycle < 3; cycle += 1) {
        expect(
          sorted(targets.slice(cycle * CYCLE, (cycle + 1) * CYCLE)),
          `seed ${seed}, cyklus ${cycle + 1}`,
        ).toEqual(sorted(LETTERS));
      }
    }
  });

  it('nový cyklus má jiné pořadí než předchozí', () => {
    for (let seed = 1; seed <= 8; seed += 1) {
      const targets = playTargets(seed, 2 * CYCLE);
      expect(targets.slice(CYCLE), `seed ${seed}`).not.toEqual(targets.slice(0, CYCLE));
    }
  });

  it('první kolo nového cyklu nemá stejné písmeno jako poslední kolo předchozího', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const targets = playTargets(seed, 2 * CYCLE + 1);
      expect(targets[CYCLE], `seed ${seed}`).not.toBe(targets[CYCLE - 1]);
    }
  });

  it('nové spuštění hry začne nový cyklus: prvních 22 kol má zase každé písmeno jednou', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      // Stejné úložiště profilu: rozehraný cyklus se do něj nesmí přenést.
      const storage = new MemoryStorage();
      const first = openLetters({ seed, storage });
      for (let round = 0; round < 7; round += 1) {
        solveRound(first);
      }
      first.session.leave();

      const again = openLetters({ seed: seed + 100, storage });
      while (roundsStarted(again) < CYCLE) {
        solveRound(again);
      }
      expect(sorted(targetsSoFar(again).slice(0, CYCLE)), `seed ${seed}`).toEqual(sorted(LETTERS));
    }
  });
});

describe('#214 AC2: cyklus písmen bez hry', () => {
  it('každých 22 písmen za sebou je celá sada, nikdy dvě stejná po sobě', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const cycle = createLetterCycle(seededRandom(seed));
      const letters = Array.from({ length: 5 * CYCLE }, () => cycle.next());
      for (let start = 0; start < letters.length; start += CYCLE) {
        expect(sorted(letters.slice(start, start + CYCLE)), `seed ${seed}, od ${start}`).toEqual(
          sorted(LETTERS),
        );
      }
      for (let index = 1; index < letters.length; index += 1) {
        expect(letters[index], `seed ${seed}, písmeno ${index + 1}`).not.toBe(letters[index - 1]);
      }
    }
  });

  it('cyklus platí i na krajích náhody (vždy 0, vždy těsně pod 1)', () => {
    for (const value of [0, 0.999_999_9]) {
      const cycle = createLetterCycle(() => value);
      const letters = Array.from({ length: 3 * CYCLE }, () => cycle.next());
      for (let start = 0; start < letters.length; start += CYCLE) {
        expect(sorted(letters.slice(start, start + CYCLE)), `${value}, od ${start}`).toEqual(
          sorted(LETTERS),
        );
      }
      for (let index = 1; index < letters.length; index += 1) {
        expect(letters[index], `${value}, písmeno ${index + 1}`).not.toBe(letters[index - 1]);
      }
    }
  });

  it('dva cykly se stejným seedem dají stejné pořadí (hra losuje jen přes předaný generátor)', () => {
    const first = createLetterCycle(seededRandom(42));
    const second = createLetterCycle(seededRandom(42));
    const take = (cycle: { next(): Letter }) =>
      Array.from({ length: 2 * CYCLE }, () => cycle.next());
    expect(take(first)).toEqual(take(second));
  });
});
