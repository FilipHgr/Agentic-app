import { describe, expect, it } from 'vitest';

import { LANGUAGES } from '../../../src/shared/texts/languages';
import {
  fillWord,
  neededTile,
  openCrossword,
  rowsStarted,
  secretPictureShown,
  solveWord,
  tapTile,
  waitUntil,
  wrongTiles,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC2 a AC4: hra vede dítě řádek po řádku shora dolů
 * a políčko po políčku zleva doprava. Pod křížovkou je nabídka písmen
 * (každé písmeno slova jednou a 2 navíc), pořadí se během slova nemění.
 * Správné písmeno se objeví v políčku a zvýraznění přejde dál. Dlaždice
 * zmizí, až když ji slovo už nepotřebuje (KOLO, EGG); ostatní zůstanou
 * na svých místech.
 *
 * Špatné písmeno (AC4): nic se nebere, dlaždice zůstane v nabídce a jde na
 * ni ťuknout znovu. Po 2 chybách v tomtéž políčku správná dlaždice
 * pulzuje (`tileStates` = 'hinted'), dokud na ni dítě neťukne. Zatřesení
 * a pulzování jako animace jsou ruční kontrola. Hlas po chybě hlídá
 * `crosswordVoice.test.ts`.
 */

const LINE_MS = 500;

function settled(language: 'cs' | 'en' = 'cs', seed?: number): TestCrossword {
  const test = openCrossword({ language, lineMs: LINE_MS, seed });
  test.timers.advance(4 * LINE_MS);
  return test;
}

/** Dojde na řádek `row` (od 0) bez chyb. */
function goToRow(test: TestCrossword, row: number): void {
  while (test.session.row() < row) {
    solveWord(test);
  }
}

/** Kde v nabídce je dlaždice s písmenem `letter`. */
function tileOf(test: TestCrossword, letter: string): number {
  return test.session.offer().findIndex((tile) => tile === letter);
}

function wordOf(test: TestCrossword): string {
  return (test.session.puzzle().rows[test.session.row()]?.letters ?? []).join('');
}

describe('#220 AC2: hra vede řádek po řádku a políčko po políčku', () => {
  it('na začátku je zvýrazněný 1. řádek a jeho 1. políčko a všechna políčka jsou prázdná', () => {
    for (const language of LANGUAGES) {
      const test = openCrossword({ language });
      expect(test.session.row(), language).toBe(0);
      expect(test.session.cell(), language).toBe(0);
      expect(
        test.session
          .filled()
          .flat()
          .every((cell) => cell === null),
        language,
      ).toBe(true);
      expect(test.session.phase(), language).toBe('waiting');
    }
  });

  it('potřebné písmeno je vždy písmeno zvýrazněného políčka', () => {
    for (const language of LANGUAGES) {
      const test = settled(language);
      for (let row = 0; row < 4; row += 1) {
        const letters = test.session.puzzle().rows[row]?.letters ?? [];
        for (let cell = 0; cell < letters.length; cell += 1) {
          const label = `${language}, řádek ${row + 1}, políčko ${cell + 1}`;
          expect(test.session.row(), label).toBe(row);
          expect(test.session.cell(), label).toBe(cell);
          expect(test.session.needed(), label).toBe(letters[cell]);
          tapTile(test, neededTile(test));
        }
        if (row < 3) {
          waitUntil(test, () => test.session.row() === row + 1);
        }
      }
    }
  });

  it('po správném písmenu se písmeno objeví v políčku a zvýraznění přejde na další políčko', () => {
    const test = settled();
    const letters = test.session.puzzle().rows[0]?.letters ?? [];
    expect(tapTile(test, neededTile(test))).toBe('correct');
    expect(test.session.filled()[0]?.[0]).toBe(letters[0]);
    expect(test.session.filled()[0]?.slice(1)).toEqual([null, null, null]);
    expect(test.session.cell()).toBe(1);
    expect(test.session.row()).toBe(0);
  });

  it('po posledním písmenu slova začne další řádek shora dolů, vyplněné řádky zůstanou', () => {
    for (const language of LANGUAGES) {
      const test = settled(language);
      const rows = test.session.puzzle().rows;
      for (let row = 0; row < rows.length - 1; row += 1) {
        solveWord(test);
        const label = `${language}, po řádku ${row + 1}`;
        expect(test.session.row(), label).toBe(row + 1);
        expect(test.session.cell(), label).toBe(0);
        for (let done = 0; done <= row; done += 1) {
          expect(test.session.filled()[done], `${label}, řádek ${done + 1}`).toEqual(
            rows[done]?.letters,
          );
        }
        expect(
          test.session.filled()[row + 1]?.every((cell) => cell === null),
          `${label}: další řádek je prázdný`,
        ).toBe(true);
      }
    }
  });
});

describe('#220 AC2: nabídka písmen během slova', () => {
  it('nabídka má každé písmeno slova jednou a 2 navíc, které ve slově nejsou', () => {
    for (const language of LANGUAGES) {
      const test = settled(language);
      for (let row = 0; row < 4; row += 1) {
        goToRow(test, row);
        const word = new Set(test.session.puzzle().rows[row]?.letters ?? []);
        const offer = test.session.offer();
        const label = `${language} ${wordOf(test)}`;
        expect(offer.length, label).toBe(word.size + 2);
        expect(new Set(offer).size, label).toBe(offer.length);
        expect(
          offer.filter((tile) => !word.has(tile)),
          label,
        ).toHaveLength(2);
        expect(
          test.session.tileStates().every((state) => state === 'open'),
          label,
        ).toBe(true);
      }
    }
  });

  it('ohlášení nového řádku nese nabídku, kterou dítě vidí', () => {
    const test = settled();
    for (let row = 0; row < 3; row += 1) {
      const started = test.changes.filter((change) => change.kind === 'rowStarted').at(-1);
      expect(started, `řádek ${row + 1}`).toEqual(
        expect.objectContaining({ row, offer: test.session.offer() }),
      );
      solveWord(test);
    }
  });

  it('během slova se pořadí nabídky nemění, ani po chybě', () => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const test = settled('cs', seed);
      for (let row = 0; row < 4; row += 1) {
        const offer = [...test.session.offer()];
        const length = test.session.puzzle().rows[row]?.letters.length ?? 0;
        for (let cell = 0; cell < length; cell += 1) {
          const wrong = wrongTiles(test)[0];
          if (wrong !== undefined) {
            tapTile(test, wrong);
            expect([...test.session.offer()], `seed ${seed}, řádek ${row + 1}, po chybě`).toEqual(
              offer,
            );
          }
          tapTile(test, neededTile(test));
          expect([...test.session.offer()], `seed ${seed}, řádek ${row + 1}`).toEqual(offer);
        }
        if (row < 3) {
          waitUntil(test, () => test.session.row() === row + 1);
        }
      }
    }
  });

  it('KOLO: dlaždice O zmizí až po druhém O, K a L hned po svém písmenu', () => {
    const test = settled('cs');
    goToRow(test, 1);
    expect(wordOf(test)).toBe('KOLO');
    const state = (letter: string) => test.session.tileStates()[tileOf(test, letter)];

    tapTile(test, neededTile(test));
    expect(state('K'), 'po K').toBe('gone');
    tapTile(test, neededTile(test));
    expect(state('O'), 'po prvním O').toBe('open');
    tapTile(test, neededTile(test));
    expect(state('L'), 'po L').toBe('gone');
    expect(state('O'), 'O je potřeba znovu').toBe('open');
    expect(test.session.needed()).toBe('O');
    tapTile(test, neededTile(test));
    expect(state('O'), 'po druhém O').toBe('gone');
  });

  it('EGG: dlaždice G zmizí až po druhém G', () => {
    const test = settled('en');
    goToRow(test, 3);
    expect(wordOf(test)).toBe('EGG');
    const gTile = tileOf(test, 'G');
    tapTile(test, neededTile(test));
    tapTile(test, neededTile(test));
    expect(test.session.tileStates()[gTile], 'po prvním G').toBe('open');
    expect(test.session.needed()).toBe('G');
    tapTile(test, neededTile(test));
    expect(test.session.tileStates()[gTile], 'po druhém G').toBe('gone');
  });

  it('po posledním písmenu slova zmizí z nabídky všechna písmena, i ta navíc, a během tajenky nic nezůstane', () => {
    for (const language of LANGUAGES) {
      const test = settled(language);
      for (let row = 0; row < 4; row += 1) {
        fillWord(test);
        expect(
          test.session.tileStates().every((state) => state === 'gone'),
          `${language} po ${row + 1}. slově`,
        ).toBe(true);
        if (row < 3) {
          waitUntil(test, () => test.session.row() === row + 1);
        }
      }
      waitUntil(test, () => secretPictureShown(test));
      expect(
        test.session.tileStates().every((state) => state === 'gone'),
        `${language} při dortu z tajenky`,
      ).toBe(true);
    }
  });

  it('dlaždice písmene, které slovo už nepotřebuje, zmizí; ostatní zůstanou na svých místech', () => {
    for (const language of LANGUAGES) {
      const test = settled(language);
      for (let row = 0; row < 4; row += 1) {
        const letters = test.session.puzzle().rows[row]?.letters ?? [];
        const offer = [...test.session.offer()];
        for (let cell = 0; cell < letters.length; cell += 1) {
          tapTile(test, neededTile(test));
          const rest = letters.slice(cell + 1);
          offer.forEach((letter, index) => {
            const label = `${language} ${letters.join('')}, po ${cell + 1}. písmenu, ${letter}`;
            // Po posledním písmenu zmizí celá nabídka (i písmena navíc).
            const usedUp =
              rest.length === 0 || (letters.includes(letter) && !rest.includes(letter));
            expect(test.session.tileStates()[index], label).toBe(usedUp ? 'gone' : 'open');
            expect(test.session.offer()[index], label).toBe(letter);
          });
        }
        if (row < 3) {
          waitUntil(test, () => test.session.row() === row + 1);
        }
      }
    }
  });

  it('ťuknutí na zmizelou dlaždici nic neudělá a nepočítá se jako chyba', () => {
    const test = settled();
    const first = neededTile(test);
    tapTile(test, first);
    expect(test.session.tileStates()[first]).toBe('gone');
    expect(tapTile(test, first)).toBe('ignored');
    expect(test.changes.filter((change) => change.kind === 'tileWrong')).toEqual([]);
    expect(test.session.cell()).toBe(1);
  });
});

describe('#220 AC4: špatné písmeno nic nebere', () => {
  it('špatné písmeno se nezapíše, zvýraznění zůstane a dlaždice zůstane v nabídce', () => {
    const test = settled();
    const wrong = wrongTiles(test)[0] ?? 0;
    expect(tapTile(test, wrong)).toBe('wrong');
    expect(test.session.filled()[0]).toEqual([null, null, null, null]);
    expect(test.session.cell()).toBe(0);
    expect(test.session.tileStates()[wrong]).toBe('open');
    expect(test.session.starCount()).toBe(0);
    expect(test.changes.filter((change) => change.kind === 'tileWrong')).toEqual([
      expect.objectContaining({ tile: wrong }),
    ]);
  });

  it('na stejnou špatnou dlaždici jde ťuknout znovu a je to zase chyba', () => {
    const test = settled();
    const wrong = wrongTiles(test)[0] ?? 0;
    expect(tapTile(test, wrong)).toBe('wrong');
    test.timers.advance(3 * LINE_MS);
    expect(tapTile(test, wrong)).toBe('wrong');
    expect(test.session.tileStates()[wrong]).toBe('open');
  });

  it('písmeno, které slovo potřebuje až později, je teď špatné a jeho dlaždice zůstane', () => {
    const test = settled('cs');
    goToRow(test, 1);
    // KOLO: na 1. políčku je potřeba K, L přijde na řadu až ve 3. políčku.
    const lTile = tileOf(test, 'L');
    expect(tapTile(test, lTile)).toBe('wrong');
    expect(test.session.tileStates()[lTile]).toBe('open');
    expect(test.session.cell()).toBe(0);
  });

  it('po chybách přijde správné písmeno, hvězdička za slovo i další řádek', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length; cell += 1) {
      for (const wrong of wrongTiles(test).slice(0, 2)) {
        tapTile(test, wrong);
      }
      expect(tapTile(test, neededTile(test)), `políčko ${cell + 1}`).toBe('correct');
    }
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });

  it('po chybě nezazní žádný tón (ani trestající), jen hlas', () => {
    const test = settled();
    const tones = test.sounds.played.length;
    tapTile(test, wrongTiles(test)[0] ?? 0);
    test.timers.advance(5 * LINE_MS);
    expect(test.sounds.played.slice(tones)).toEqual([]);
  });
});

describe('#220 AC4: po 2 chybách v tomtéž políčku správná dlaždice pulzuje', () => {
  it('po 1 chybě nic nepulzuje, po 2. chybě pulzuje správná dlaždice', () => {
    const test = settled();
    const wrong = wrongTiles(test);
    tapTile(test, wrong[0] ?? 0);
    expect(test.session.tileStates().includes('hinted'), 'po 1 chybě').toBe(false);
    tapTile(test, wrong[1] ?? 0);
    const states = test.session.tileStates();
    expect(states[neededTile(test)], 'po 2 chybách').toBe('hinted');
    expect(
      states.filter((state) => state === 'hinted'),
      'pulzuje jen jedna',
    ).toHaveLength(1);
  });

  it('2 chyby na stejné špatné dlaždici se počítají taky', () => {
    const test = settled();
    const wrong = wrongTiles(test)[0] ?? 0;
    tapTile(test, wrong);
    tapTile(test, wrong);
    expect(test.session.tileStates()[neededTile(test)]).toBe('hinted');
  });

  it('dlaždice pulzuje, dokud na ni dítě neťukne, i po dlouhé době a dalších chybách', () => {
    const test = settled();
    const wrong = wrongTiles(test);
    tapTile(test, wrong[0] ?? 0);
    tapTile(test, wrong[1] ?? 0);
    const hinted = neededTile(test);
    test.timers.advance(60_000);
    tapTile(test, wrong[0] ?? 0);
    expect(test.session.tileStates()[hinted]).toBe('hinted');
    expect(tapTile(test, hinted)).toBe('correct');
    expect(test.session.tileStates().includes('hinted'), 'po ťuknutí už nepulzuje').toBe(false);
  });

  it('chyby v různých políčkách se nesčítají: po 1 chybě v 1. a 1 chybě v 2. políčku nic nepulzuje', () => {
    const test = settled();
    tapTile(test, wrongTiles(test)[0] ?? 0);
    tapTile(test, neededTile(test));
    tapTile(test, wrongTiles(test)[0] ?? 0);
    expect(test.session.tileStates().includes('hinted')).toBe(false);
  });

  it('v dalším políčku se chyby počítají znovu od nuly', () => {
    const test = settled();
    const wrong = wrongTiles(test);
    tapTile(test, wrong[0] ?? 0);
    tapTile(test, wrong[1] ?? 0);
    tapTile(test, neededTile(test));
    tapTile(test, wrongTiles(test)[0] ?? 0);
    expect(test.session.tileStates().includes('hinted'), 'po 1 chybě v novém políčku').toBe(false);
    tapTile(test, wrongTiles(test)[0] ?? 0);
    expect(test.session.tileStates()[neededTile(test)]).toBe('hinted');
  });

  it('hvězdička za slovo přijde i po chybách a s pulzující nápovědou', () => {
    const test = settled();
    const wrong = wrongTiles(test);
    tapTile(test, wrong[0] ?? 0);
    tapTile(test, wrong[1] ?? 0);
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });
});
