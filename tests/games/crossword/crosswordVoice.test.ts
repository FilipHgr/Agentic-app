import { describe, expect, it } from 'vitest';

import { letterLine, wordLine } from '../../../src/games/crossword/logic/crosswordLines';
import { IDLE_REPEAT_MS } from '../../../src/games/crossword/logic/crosswordSession';
import { STARS_PER_SET } from '../../../src/shared/logic/stars';
import {
  FakeRudy,
  drawStroke,
  fillWord,
  newPointer,
  openCrossword,
  rowsStarted,
  solveWord,
  tapElsewhere,
  tapPicture,
  waitUntil,
  writeLetter,
  writeNeeded,
  writeWrong,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #220 AC3 a hlasu z AC4: diktování.
 * - Při otevření hry zazní úvodní věta, pak slovo 1. řádku a název písmene
 *   prvního prázdného políčka (`intro`, `word-duha`, `letter-d`).
 * - Na začátku každého dalšího řádku slovo a jeho 1. písmeno.
 * - Po každém správném písmenu další potřebné písmeno; po posledním znovu
 *   celé slovo, přibude hvězdička a začne další řádek.
 * - Ťuknutí na velký obrázek slova kdykoli zopakuje slovo i potřebné
 *   písmeno; nové ťuknutí přeruší hlas, hlasy se nepřekrývají.
 * - Po 10 s bez dotyku (od konce diktátu nebo od posledního dotyku, co
 *   bylo později) hlas jednou zopakuje slovo a písmeno, v jednom políčku
 *   nejvýš jednou.
 * - #222 AC5: po nepřijatém zápisu (špatné písmeno i čmáranice) hlas
 *   řekne jen znovu potřebné písmeno, bez názvu napsaného písmene
 *   (nahrazuje #220 AC4 „hlas řekne, které písmeno to je“).
 * - #222 AC6: tah i ťuknutí na obrázek zastaví odpočet nečinnosti, ten se
 *   znovu rozběhne až po doznění hlasu. Psaní (každý tah) se počítá jako
 *   dotyk dítěte.
 *
 * Diktát říká název písmene („ká“, „er“), ne hlásku; texty vět hlídá
 * `crosswordMenu.test.ts`.
 */

const LINE_MS = 1000;

function settled(language: 'cs' | 'en' = 'cs'): TestCrossword {
  const test = openCrossword({ language, lineMs: LINE_MS });
  test.timers.advance(3 * LINE_MS);
  return test;
}

/** Slovo a potřebné písmeno, jak je hlas říká teď. */
function dictation(test: TestCrossword): string[] {
  const row = test.session.puzzle().rows[test.session.row()];
  const needed = test.session.needed();
  if (row === undefined || needed === null) {
    throw new Error('není co diktovat');
  }
  return [wordLine(row.word), letterLine(needed)];
}

/** Kolikrát zaznělo slovo aktuálního řádku. */
function wordCount(test: TestCrossword): number {
  const row = test.session.puzzle().rows[test.session.row()];
  return test.voice.lines().filter((line) => row !== undefined && line === wordLine(row.word))
    .length;
}

describe('#220 AC3: diktování na začátku řádku', () => {
  it('po otevření zazní úvodní věta, pak slovo „duha“ a písmeno „dé“', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    expect(test.voice.lines()).toEqual(['intro']);
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.lines()).toEqual(['intro', wordLine('duha'), letterLine('D')]);
  });

  it('anglicky zazní úvodní věta, „cat“ a „cee“', () => {
    const test = openCrossword({ language: 'en', lineMs: LINE_MS });
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.lines()).toEqual(['intro', wordLine('cat'), letterLine('C')]);
  });

  it('každý další řádek začne slovem a písmenem jeho 1. políčka (KOLO, RYBA, AUTO)', () => {
    const test = settled();
    for (const [word, first] of [
      ['kolo', 'K'],
      ['ryba', 'R'],
      ['auto', 'A'],
    ] as const) {
      const before = rowsStarted(test);
      fillWord(test);
      waitUntil(test, () => rowsStarted(test) > before);
      test.timers.advance(2 * LINE_MS);
      expect(test.voice.lines().slice(-2), word).toEqual([wordLine(word), letterLine(first)]);
    }
  });

  it('úvodní věta zazní jen při otevření hry, ne na začátku dalších řádků', () => {
    const test = settled();
    for (let row = 0; row < 3; row += 1) {
      solveWord(test);
      test.timers.advance(2 * LINE_MS);
    }
    expect(test.voice.lines().filter((line) => line === 'intro')).toHaveLength(1);
  });
});

describe('#220 AC3: po každém správném písmenu další potřebné písmeno', () => {
  it('DUHA: po D zazní „u“, po U „há“, po H „á“', () => {
    const test = settled();
    for (const next of ['U', 'H', 'A'] as const) {
      writeNeeded(test);
      test.timers.advance(LINE_MS);
      expect(test.voice.lines().at(-1), `po písmenu před ${next}`).toBe(letterLine(next));
    }
  });

  it('po posledním písmenu zazní znovu celé slovo, pak přibude hvězdička a začne další řádek', () => {
    const test = settled();
    fillWord(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
    test.timers.advance(2 * LINE_MS);
    expect(test.voice.lines().slice(-3)).toEqual([
      wordLine('duha'),
      wordLine('kolo'),
      letterLine('K'),
    ]);
  });

  it('po posledním písmenu se nevysloví poslední písmeno, ale slovo', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length - 1; cell += 1) {
      writeNeeded(test);
    }
    const before = test.voice.lines().length;
    writeNeeded(test);
    waitUntil(test, () => test.voice.lines().length > before);
    expect(test.voice.linesSince(before)[0]).toBe(wordLine('duha'));
  });

  it('hvězdička nepřijde dřív, než je slovo celé', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length - 1; cell += 1) {
      writeNeeded(test);
      test.timers.advance(5 * LINE_MS);
      expect(test.session.starCount(), `po ${cell + 1}. písmenu`).toBe(0);
    }
    writeNeeded(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    expect(test.session.starCount()).toBe(1);
  });
});

describe('#220 AC3: ťuknutí na velký obrázek zopakuje slovo i písmeno', () => {
  it('ťuknutí na obrázek po dohraném diktátu řekne slovo a potřebné písmeno', () => {
    const test = settled();
    writeNeeded(test);
    test.timers.advance(2 * LINE_MS);
    const before = test.voice.lines().length;
    expect(tapPicture(test)).toBe('repeated');
    test.timers.advance(3 * LINE_MS);
    expect(test.voice.linesSince(before)).toEqual(dictation(test));
    expect(test.session.cell()).toBe(1);
  });

  it('ťuknutí na obrázek během hlasu ho přeruší a hlasy se nepřekrývají', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    const stops = test.voice.stopped;
    tapPicture(test);
    expect(test.voice.stopped).toBeGreaterThan(stops);
    expect(test.voice.lines().at(-1)).toBe(wordLine('duha'));
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });

  it('rychlé opakované ťukání na obrázek: každé přeruší předchozí hlas, nikdy dva naráz', () => {
    const test = settled();
    for (let tap = 0; tap < 6; tap += 1) {
      tapPicture(test);
      test.timers.advance(150);
    }
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
    expect(test.voice.lines().slice(-2)).toEqual(dictation(test));
  });

  it('obrázek jde použít opakovaně a nic se tím nemění (řádek, políčko, hvězdičky)', () => {
    const test = settled();
    for (let tap = 0; tap < 4; tap += 1) {
      tapPicture(test);
      test.timers.advance(3 * LINE_MS);
    }
    expect(test.session.row()).toBe(0);
    expect(test.session.cell()).toBe(0);
    expect(test.session.starCount()).toBe(0);
  });
});

describe('#222 AC5: hlas po nepřijatém zápisu', () => {
  it('hlas řekne jen znovu potřebné písmeno, ne napsané (rozpoznání se může splést)', () => {
    for (const language of ['cs', 'en'] as const) {
      for (const kind of ['špatné písmeno', 'čmáranice'] as const) {
        const test = settled(language);
        const needed = test.session.needed();
        if (needed === null) {
          throw new Error('chybí písmeno');
        }
        const before = test.voice.lines().length;
        if (kind === 'čmáranice') {
          writeLetter(test, null);
        } else {
          writeWrong(test);
        }
        test.timers.advance(3 * LINE_MS);
        expect(test.voice.linesSince(before), `${language}, ${kind}`).toEqual([letterLine(needed)]);
      }
    }
  });

  it('nepřijatý zápis během diktátu ho přeruší, hlasy se nepřekrývají', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(LINE_MS / 2);
    writeWrong(test);
    test.timers.advance(5 * LINE_MS);
    expect(test.voice.overlaps).toEqual([]);
  });
});

describe('#220 AC3: po 10 s bez dotyku hlas jednou zopakuje slovo a písmeno', () => {
  it('10 s po dohraném diktátu bez dotyku zazní slovo a písmeno znovu, o chvilku dřív ne', () => {
    const test = openCrossword({ lineMs: LINE_MS });
    test.timers.advance(3 * LINE_MS + IDLE_REPEAT_MS - 1);
    expect(wordCount(test)).toBe(1);
    test.timers.advance(1);
    expect(wordCount(test)).toBe(2);
    test.timers.advance(2 * LINE_MS);
    expect(test.voice.lines().slice(-2)).toEqual(dictation(test));
  });

  it('opakování je po 10 s', () => {
    expect(IDLE_REPEAT_MS).toBe(10_000);
  });

  it('odpočet běží od posledního dotyku, když byl později než konec diktátu', () => {
    const test = settled();
    test.timers.advance(6_000);
    tapElsewhere(test);
    test.timers.advance(IDLE_REPEAT_MS - 1);
    expect(wordCount(test)).toBe(1);
    test.timers.advance(1);
    expect(wordCount(test)).toBe(2);
  });

  it('ťuknutí na obrázek těsně před koncem odpočtu hlas nepřeruší a opakování přijde až 10 s po něm', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS - 100);
    tapPicture(test);
    expect(wordCount(test)).toBe(2);
    test.timers.advance(LINE_MS * 2 + IDLE_REPEAT_MS - 1);
    expect(wordCount(test)).toBe(2);
    test.timers.advance(1);
    expect(wordCount(test)).toBe(3);
  });

  it('špatné písmeno napsané těsně před koncem odpočtu nespustí opakování, odpočet běží až po hlasu', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS - 100);
    // Tah zastaví odpočet, zápis se vyhodnotí za 1 s a hlas řekne potřebné písmeno.
    writeWrong(test);
    test.timers.advance(LINE_MS + IDLE_REPEAT_MS - 1);
    expect(wordCount(test)).toBe(1);
    test.timers.advance(1);
    expect(wordCount(test)).toBe(2);
  });

  it('dokud dítě píše (prst na ploše), hlas se sám neopakuje', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS - 100);
    const pointer = newPointer();
    test.session.pointerDown(pointer, { kind: 'writing', at: { x: 300, y: 300 } });
    for (let step = 1; step <= 30; step += 1) {
      test.session.pointerMove(pointer, { x: 300, y: 300 + step });
      test.timers.advance(1000);
    }
    expect(wordCount(test)).toBe(1);
  });

  it('tah zastaví odpočet i během čekání na vyhodnocení a nedopsaný zápis', () => {
    const test = settled();
    test.recognizer.strokeCounts.set('D', 2);
    test.timers.advance(IDLE_REPEAT_MS - 100);
    test.recognizer.written = null;
    drawStroke(test);
    // Nedopsaný zápis čeká 3 s, pak se nepřijme a hlas řekne písmeno.
    test.timers.advance(3000 + LINE_MS + IDLE_REPEAT_MS - 1);
    expect(wordCount(test)).toBe(1);
    test.timers.advance(1);
    expect(wordCount(test)).toBe(2);
  });

  it('v tomtéž políčku se hlas sám zopakuje nejvýš jednou', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS + 2 * LINE_MS);
    expect(wordCount(test)).toBe(2);
    test.timers.advance(120_000);
    expect(wordCount(test)).toBe(2);
  });

  it('ani po chybě nebo ťuknutí na obrázek se v tomtéž políčku hlas sám nezopakuje podruhé', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS + 2 * LINE_MS);
    writeWrong(test);
    test.timers.advance(60_000);
    tapPicture(test);
    test.timers.advance(60_000);
    // 1× diktát, 1× samo po 10 s, 1× po ťuknutí na obrázek.
    expect(wordCount(test)).toBe(3);
  });

  it('v dalším políčku se hlas po 10 s bez dotyku zase jednou zopakuje', () => {
    const test = settled();
    test.timers.advance(IDLE_REPEAT_MS + 2 * LINE_MS);
    writeNeeded(test);
    test.timers.advance(LINE_MS + IDLE_REPEAT_MS + 2 * LINE_MS);
    expect(wordCount(test)).toBe(3);
    expect(test.voice.lines().slice(-2)).toEqual(dictation(test));
    test.timers.advance(60_000);
    expect(wordCount(test)).toBe(3);
  });

  it('nečinnost nic nebere ani nemění: po 10 minutách je hra ve stejném stavu', () => {
    const test = settled();
    writeNeeded(test);
    const filled = test.session.filled();
    test.timers.advance(10 * 60 * 1000);
    expect(test.session.filled()).toEqual(filled);
    expect(test.session.cell()).toBe(1);
    expect(test.session.phase()).toBe('waiting');
  });

  it('během přechodu na další řádek se staré slovo samo neopakuje', () => {
    const test = settled();
    const length = test.session.puzzle().rows[0]?.letters.length ?? 0;
    for (let cell = 0; cell < length - 1; cell += 1) {
      writeNeeded(test);
    }
    // Dlouho nic, poslední písmeno těsně před koncem odpočtu (bez jiného dotyku).
    test.timers.advance(LINE_MS + IDLE_REPEAT_MS - 200);
    const spokenBefore = test.voice.lines().length;
    writeNeeded(test);
    waitUntil(test, () => rowsStarted(test) > 1);
    test.timers.advance(2 * LINE_MS);
    expect(test.voice.linesSince(spokenBefore)).toEqual([
      wordLine('duha'),
      wordLine('kolo'),
      letterLine('K'),
    ]);
  });

  it('během oslavy s Rudym se slovo samo neopakuje', () => {
    const rudy = new FakeRudy();
    const test = openCrossword({ lineMs: LINE_MS, rudy });
    for (let word = 0; word < STARS_PER_SET - 1; word += 1) {
      solveWord(test);
      waitUntil(test, () => test.session.phase() === 'waiting');
    }
    fillWord(test);
    waitUntil(test, () => rudy.requested > 0);
    rudy.openPending();
    const attempts = test.voice.attempts();
    test.timers.advance(60_000);
    expect(test.voice.attempts()).toBe(attempts);
  });
});
