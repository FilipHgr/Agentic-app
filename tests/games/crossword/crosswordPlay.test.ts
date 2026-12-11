import { describe, expect, it } from 'vitest';

import { letterLine } from '../../../src/games/crossword/logic/crosswordLines';
import {
  ACCEPT_ANY_AFTER_REJECTIONS,
  TRACE_HINT_AFTER_REJECTIONS,
} from '../../../src/games/crossword/logic/crosswordSession';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import {
  drawStroke,
  fillWord,
  lineStroke,
  openCrossword,
  rejections,
  rowsStarted,
  solveWord,
  waitUntil,
  writeLetter,
  writeNeeded,
  writeWrong,
  wrongLetter,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC2 (hra vede řádek po řádku a políčko po políčku) a k #222
 * AC4 a AC5 (psaní písmene prstem místo nabídky dlaždic).
 *
 * #222 AC4: přijaté písmeno se objeví ve zvýrazněném políčku (změna
 * `letterPlaced`), čára zmizí (`ink()` je prázdné), zazní tón správně
 * a hlas řekne další potřebné písmeno (`crosswordVoice.test.ts`).
 *
 * #222 AC5: nepřijatý zápis (špatné písmeno i čmáranice) nic nebere: nic
 * se nezapíše, zvýraznění zůstane, nezazní žádný tón (změna
 * `writingRejected` nese tahy, které se zatřesou a vyblednou; animace je
 * ruční kontrola). Po 2 nepřijatých zápisech v tomtéž políčku se ukáže
 * obrys potřebného písmene na obtažení (`traceHint()`, změna
 * `traceHintShown`; vzhled je ruční kontrola) a zůstane, dokud se písmeno
 * nezapíše. Po 4 nepřijatých zápisech se přijme jakýkoli další zápis.
 * Nahrazuje nabídku dlaždic z #220 AC2 a AC4 (pořadí nabídky, mizení
 * dlaždic a pulzování správné dlaždice už nejsou).
 */

const LINE_MS = 500;

function settled(language: 'cs' | 'en' = 'cs'): TestCrossword {
  const test = openCrossword({ language, lineMs: LINE_MS });
  test.timers.advance(4 * LINE_MS);
  return test;
}

/** Dojde na řádek `row` (od 0) bez chyb. */
function goToRow(test: TestCrossword, row: number): void {
  while (test.session.row() < row) {
    solveWord(test);
  }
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
      expect(test.session.ink(), `${language}: nic není napsané`).toEqual([]);
      expect(test.session.traceHint(), `${language}: žádný obrys`).toBeNull();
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
          expect(writeNeeded(test), label).toBe('accepted');
        }
        if (row < 3) {
          waitUntil(test, () => test.session.row() === row + 1);
        }
      }
    }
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

  it('ohlášení nového řádku nese jeho číslo', () => {
    const test = settled();
    for (let row = 0; row < 3; row += 1) {
      const started = test.changes.filter((change) => change.kind === 'rowStarted').at(-1);
      expect(started, `řádek ${row + 1}`).toEqual(expect.objectContaining({ row }));
      solveWord(test);
    }
  });
});

describe('#222 AC4: správně napsané písmeno se objeví ve zvýrazněném políčku', () => {
  it('po správném písmenu se písmeno objeví v políčku, čára zmizí a zvýraznění přejde dál', () => {
    const test = settled();
    const letters = test.session.puzzle().rows[0]?.letters ?? [];
    expect(writeNeeded(test)).toBe('accepted');
    expect(test.session.filled()[0]?.[0]).toBe(letters[0]);
    expect(test.session.filled()[0]?.slice(1)).toEqual([null, null, null]);
    expect(test.session.ink(), 'čára zmizí').toEqual([]);
    expect(test.session.cell()).toBe(1);
    expect(test.session.row()).toBe(0);
    expect(test.changes.filter((change) => change.kind === 'letterPlaced')).toEqual([
      expect.objectContaining({ row: 0, cell: 0, strokes: [lineStroke(0)] }),
    ]);
  });

  it('po správném písmenu zazní tón správně', () => {
    const test = settled();
    const tones = test.sounds.played.length;
    writeNeeded(test);
    expect(test.sounds.names().slice(tones)).toEqual(['correct']);
  });

  it('písmeno patří vždy do zvýrazněného políčka, i KOLO se dvěma O a EGG se dvěma G', () => {
    for (const [language, row, word] of [
      ['cs', 1, 'KOLO'],
      ['en', 3, 'EGG'],
    ] as const) {
      const test = settled(language);
      goToRow(test, row);
      expect(wordOf(test), language).toBe(word);
      for (let cell = 0; cell < word.length; cell += 1) {
        writeNeeded(test);
        expect(
          test.session
            .filled()
            [row]?.slice(0, cell + 1)
            .join(''),
          `${word} ${cell + 1}`,
        ).toBe(word.slice(0, cell + 1));
      }
    }
  });

  it('písmeno, které slovo potřebuje až později, se teď nepřijme', () => {
    const test = settled('cs');
    goToRow(test, 1);
    // KOLO: na 1. políčku je potřeba K, L přijde na řadu až ve 3. políčku.
    expect(writeLetter(test, 'L')).toBe('rejected');
    expect(test.session.cell()).toBe(0);
    expect(test.session.filled()[1]).toEqual([null, null, null, null]);
  });
});

describe('#222 AC5: špatné nebo nerozpoznané písmeno nic nebere', () => {
  it('špatné písmeno ani čmáranice se nezapíše, zvýraznění zůstane a hvězdička se nevezme', () => {
    for (const [label, letter] of [
      ['špatné písmeno', 'K'],
      ['čmáranice', null],
    ] as const) {
      const test = settled();
      expect(writeLetter(test, letter), label).toBe('rejected');
      expect(test.session.filled()[0], label).toEqual([null, null, null, null]);
      expect(test.session.cell(), label).toBe(0);
      expect(test.session.starCount(), label).toBe(0);
      expect(test.session.phase(), label).toBe('waiting');
    }
  });

  it('nepřijatý zápis se ohlásí s tahy, které dítě napsalo (zatřesou se a vyblednou), a z plochy zmizí', () => {
    const test = settled();
    drawStroke(test);
    const written = test.session.ink();
    expect(written, 'tah je vidět').toHaveLength(1);
    test.recognizer.written = null;
    waitUntil(test, () => rejections(test) > 0, 2000);
    const rejected = test.changes.find((change) => change.kind === 'writingRejected');
    expect(rejected).toEqual(expect.objectContaining({ strokes: written }));
    expect(test.session.ink(), 'po vyblednutí nic nezůstane k dalšímu zápisu').toEqual([]);
  });

  it('po nepřijatém zápisu nezazní žádný tón (ani trestající), jen hlas', () => {
    for (const letter of ['K', null] as const) {
      const test = settled();
      const tones = test.sounds.played.length;
      writeLetter(test, letter);
      test.timers.advance(5 * LINE_MS);
      expect(test.sounds.played.slice(tones), `${letter ?? 'čmáranice'}`).toEqual([]);
    }
  });

  it('hlas po nepřijatém zápisu řekne jen potřebné písmeno, ne napsané', () => {
    for (const language of LANGUAGES) {
      for (const letter of [null, 'wrong'] as const) {
        const test = settled(language);
        const needed = test.session.needed();
        if (needed === null) {
          throw new Error('chybí potřebné písmeno');
        }
        const written = letter === null ? null : wrongLetter(test);
        const before = test.voice.lines().length;
        writeLetter(test, written);
        test.timers.advance(3 * LINE_MS);
        expect(test.voice.linesSince(before), `${language}, ${written ?? 'čmáranice'}`).toEqual([
          letterLine(needed),
        ]);
      }
    }
  });

  it('po chybě jde psát znovu a po správném písmenu přijde hvězdička za slovo i další řádek', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length; cell += 1) {
      expect(writeWrong(test), `políčko ${cell + 1}, špatně`).toBe('rejected');
      expect(writeLetter(test, null), `políčko ${cell + 1}, čmáranice`).toBe('rejected');
      expect(writeNeeded(test), `políčko ${cell + 1}, správně`).toBe('accepted');
    }
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#222 AC5: po 2 nepřijatých zápisech obrys písmene na obtažení', () => {
  it('obrys se ukáže po 2 nepřijatých zápisech', () => {
    expect(TRACE_HINT_AFTER_REJECTIONS).toBe(2);
  });

  it('po 1 nepřijatém zápisu obrys není, po 2. se ukáže obrys potřebného písmene v políčku', () => {
    for (const [label, second] of [
      ['špatné a čmáranice', null],
      ['dvakrát stejné špatné písmeno', 'K'],
    ] as const) {
      const test = settled();
      writeLetter(test, 'K');
      expect(test.session.traceHint(), `${label}: po 1. zápisu`).toBeNull();
      writeLetter(test, second);
      expect(test.session.traceHint(), `${label}: po 2. zápisu`).toBe('D');
      expect(
        test.changes.filter((change) => change.kind === 'traceHintShown'),
        label,
      ).toEqual([expect.objectContaining({ row: 0, cell: 0, letter: 'D' })]);
    }
  });

  it('obrys zůstane i po dlouhé době a dalších chybách, dokud se písmeno nezapíše', () => {
    const test = settled();
    writeWrong(test);
    writeWrong(test);
    test.timers.advance(60_000);
    writeLetter(test, null);
    expect(test.session.traceHint()).toBe('D');
    expect(
      test.changes.filter((change) => change.kind === 'traceHintShown'),
      'obrys se ohlásí jen jednou',
    ).toHaveLength(1);
    expect(writeNeeded(test)).toBe('accepted');
    expect(test.session.traceHint(), 'po zapsání písmene obrys zmizí').toBeNull();
  });

  it('nepřijaté zápisy v různých políčkách se nesčítají', () => {
    const test = settled();
    writeWrong(test);
    writeNeeded(test);
    writeWrong(test);
    expect(test.session.traceHint()).toBeNull();
  });

  it('v dalším políčku se nepřijaté zápisy počítají znovu od nuly', () => {
    const test = settled();
    writeWrong(test);
    writeWrong(test);
    writeNeeded(test);
    writeWrong(test);
    expect(test.session.traceHint(), 'po 1 zápisu v novém políčku').toBeNull();
    writeLetter(test, null);
    expect(test.session.traceHint()).toBe('U');
  });

  it('nedopsaný zápis, který vyprší, se počítá jako nepřijatý', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 2);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      test.recognizer.written = null;
      drawStroke(test);
      test.timers.advance(5000);
    }
    expect(rejections(test)).toBe(2);
    expect(test.session.traceHint()).toBe('D');
  });
});

describe('#222 AC5: po 4 nepřijatých zápisech se přijme cokoli', () => {
  it('cokoli se přijme po 4 nepřijatých zápisech', () => {
    expect(ACCEPT_ANY_AFTER_REJECTIONS).toBe(4);
  });

  it('po 3 nepřijatých zápisech se čmáranice ještě nepřijme, po 4 ano a zapíše se potřebné písmeno', () => {
    const test = settled();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(writeLetter(test, null), `${attempt + 1}. čmáranice`).toBe('rejected');
    }
    expect(writeLetter(test, 'K'), '4. zápis').toBe('rejected');
    expect(writeLetter(test, null), '5. zápis').toBe('accepted');
    expect(test.session.filled()[0]?.[0], 'v políčku je potřebné písmeno').toBe('D');
    expect(test.session.cell()).toBe(1);
  });

  it('po 4 nepřijatých zápisech se přijme i zápis s méně tahy hned po 1 s, bez čekání na další tah', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 3);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      writeLetter(test, null);
      test.timers.advance(5000);
    }
    expect(rejections(test)).toBe(4);
    expect(writeLetter(test, null, 1)).toBe('accepted');
  });

  it('v dalším políčku se zase rozpoznává: čmáranice se nepřijme', () => {
    const test = settled();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      writeLetter(test, null);
    }
    writeLetter(test, null);
    expect(test.session.cell()).toBe(1);
    expect(writeLetter(test, null)).toBe('rejected');
  });

  it('hvězdička za slovo přijde i po chybách a s obrysem na obtažení', () => {
    const test = settled();
    writeWrong(test);
    writeWrong(test);
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });

  it('hvězdička za slovo přijde, i když se každé písmeno přijalo až po 4 chybách', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length; cell += 1) {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        writeLetter(test, null);
      }
      expect(writeLetter(test, null), `políčko ${cell + 1}`).toBe('accepted');
    }
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });
});
