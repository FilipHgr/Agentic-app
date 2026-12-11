import { describe, expect, it } from 'vitest';

import { createCrosswordSession } from '../../../src/games/crossword/logic/crosswordSession';
import type { CrosswordSession } from '../../../src/games/crossword/logic/crosswordSession';
import { crosswordFor, crosswordsFor } from '../../../src/games/crossword/logic/crosswordPuzzle';
import { CROSSWORD_META } from '../../../src/games/crossword/meta';
import {
  CROSSWORD_PUZZLE_KEY,
  CROSSWORD_RESUME_KEY,
} from '../../../src/games/crossword/storage/progressStorage';
import { PROFILE_COLORS } from '../../../src/shared/logic/profiles';
import { isHoldLongEnough } from '../../../src/shared/logic/settingsGear';
import { openProfiles } from '../../../src/shared/storage/profileStorage';
import { startGameSession } from '../../../src/shared/ui/gameSession';
import { LANGUAGES } from '../../../src/shared/texts/languages';
import { DeviceStorage } from '../../shared/profileFixtures';
import {
  FakeSounds,
  FakeTimers,
  FakeVoice,
  MemoryStorage,
  allEmpty,
  fillWord,
  openCrossword,
  puzzlesStarted,
  secretPictureShown,
  solvePuzzle,
  solveWord,
  touchEverything,
  waitUntil,
  writeNeeded,
} from './crosswordFakes';
import type { TestCrossword } from './crosswordFakes';

/**
 * Testy k #228: rodič v nastavení Křížovky vybere, kterou křížovku dítě
 * bude luštit.
 * - AC1: kolečko nastavení jako v ostatních hrách, otevře se podržením
 *   1 s, samo nikdy (ani při prvním spuštění),
 * - AC2: nastavení ukazuje křížovky jazyka, rozdělaná nebo právě luštěná
 *   je zvýrazněná (rozložení karet je v `crosswordSettingsLayout.test.ts`),
 * - AC3: ťuknutí na kartu vybere křížovku a zavře nastavení; jiná začne
 *   od začátku a rozdělaná se zahodí, stejná zůstane, po vyluštění
 *   vybrané pokračuje další v pořadí (#225 AC3),
 * - AC4: zavření bez výběru nechá hru beze změny,
 * - AC5: volba se uloží podle profilu jen v zařízení.
 *
 * Navržené rozhraní sezení: `attachSettingsGear` v možnostech (jako
 * Autobus), `settingsOpen()`, `puzzleIndex()` (rozdělaná nebo právě
 * luštěná křížovka), `choosePuzzle(index)` a `closeSettings()`; změny
 * `settingsOpened` a `settingsClosed`.
 */

const LINE_MS = 500;

/** Písmena v políčkách jako text po řádcích („DUHA“, „KO“, „“…). */
function written(test: TestCrossword): string[] {
  return test.session.filled().map((row) => row.filter((letter) => letter !== null).join(''));
}

function open(storage = new MemoryStorage(), language: 'cs' | 'en' = 'cs'): TestCrossword {
  return openCrossword({ storage, language, lineMs: LINE_MS });
}

/** Dítě napíše `count` správných písmen za sebou (v jednom řádku). */
function writeLetters(test: TestCrossword, count: number): void {
  for (let index = 0; index < count; index += 1) {
    expect(writeNeeded(test)).toBe('accepted');
  }
}

function settingsChanges(test: TestCrossword): string[] {
  return test.changes
    .map((change) => change.kind)
    .filter((kind) => kind === 'settingsOpened' || kind === 'settingsClosed');
}

describe('#228 AC1: kolečko nastavení se otevře podržením 1 s, samo nikdy', () => {
  it('krátké ťuknutí na kolečko nastavení neotevře, podržení 1 s ano', () => {
    expect(isHoldLongEnough(150)).toBe(false);
    expect(isHoldLongEnough(1000)).toBe(true);
  });

  it('ve hře je kolečko vidět a jeho podržení otevře nastavení Křížovky', () => {
    const settingsButton = { hidden: true };
    let crossword: CrosswordSession | null = null;
    const timers = new FakeTimers();
    const page = startGameSession({
      homeButton: { hidden: true },
      settingsButton,
      startScenes: (running) => {
        crossword = createCrosswordSession({
          language: 'cs',
          voice: new FakeVoice(timers),
          sounds: new FakeSounds(timers),
          timers,
          attachSettingsGear: (openSettings) => running.host.attachSettingsGear(openSettings),
        });
        crossword.start();
        return () => undefined;
      },
      onLeft: () => undefined,
    });
    expect(settingsButton.hidden, 'kolečko ve hře').toBe(false);
    expect(crossword!.settingsOpen(), 'před podržením').toBe(false);
    page.openSettings();
    expect(crossword!.settingsOpen(), 'po podržení').toBe(true);
  });

  it('při prvním spuštění ani později se nastavení samo neotevře', () => {
    const test = open();
    test.timers.advance(60_000);
    solveWord(test);
    expect(test.session.settingsOpen()).toBe(false);
    expect(settingsChanges(test)).toEqual([]);
  });

  it('při otevřeném nastavení se nepíše, hlas mlčí a nic se samo nezopakuje', () => {
    const test = open();
    test.timers.advance(5000);
    test.gear.hold();
    expect(test.changes.at(-1)?.kind).toBe('settingsOpened');
    const spoken = test.voice.played.length;
    touchEverything(test, 'otevřené nastavení');
    test.timers.advance(60_000);
    expect(test.voice.played.length, 'hlas nic neříká').toBe(spoken);
    expect(written(test)).toEqual(['', '', '', '']);
  });

  it('podržení kolečka uprostřed psaní rozepsaný tah zahodí', () => {
    const test = open();
    test.session.pointerDown(1, { kind: 'writing', at: { x: 10, y: 10 } });
    test.session.pointerMove(1, { x: 10, y: 80 });
    test.gear.hold();
    expect(test.session.ink()).toEqual([]);
  });

  it('po odchodu z hry se hra od kolečka odpojí', () => {
    const test = open();
    expect(test.gear.attached).toBe(1);
    test.session.leave();
    expect(test.gear.detached).toBe(1);
    test.gear.hold();
    expect(test.session.settingsOpen()).toBe(false);
  });
});

describe('#228 AC2: zvýrazněná je rozdělaná nebo právě luštěná křížovka', () => {
  it('na začátku je zvýrazněná první křížovka, po vyluštění ta další', () => {
    const test = open();
    expect(test.session.puzzleIndex()).toBe(0);
    solvePuzzle(test);
    expect(test.session.puzzleIndex()).toBe(1);
  });

  it('po znovuotevření je zvýrazněná křížovka, kterou dítě rozdělalo', () => {
    const storage = new MemoryStorage();
    const first = open(storage);
    solvePuzzle(first);
    writeLetters(first, 2);
    first.session.leave();
    const again = open(storage);
    again.gear.hold();
    expect(again.session.puzzleIndex()).toBe(1);
  });

  it('během obrázku tajenky je zvýrazněná právě vyluštěná křížovka', () => {
    const test = open();
    for (let row = 0; row < 4; row += 1) {
      solveWord(test);
    }
    expect(secretPictureShown(test)).toBe(true);
    test.gear.hold();
    expect(test.session.puzzleIndex()).toBe(0);
  });
});

describe('#228 AC3: ťuknutí na kartu vybere křížovku', () => {
  it('jiná křížovka začne od začátku a nastavení se zavře', () => {
    for (const language of LANGUAGES) {
      const test = open(new MemoryStorage(), language);
      solveWord(test);
      writeLetters(test, 1);
      test.gear.hold();
      test.session.choosePuzzle(2);
      expect(test.session.settingsOpen(), language).toBe(false);
      expect(
        test.changes.some((change) => change.kind === 'settingsClosed'),
        language,
      ).toBe(true);
      expect(test.session.puzzle(), language).toEqual(crosswordFor(language, 2));
      expect(test.session.puzzleIndex(), language).toBe(2);
      expect(allEmpty(test), language).toBe(true);
      expect(test.session.row(), language).toBe(0);
      expect(test.session.cell(), language).toBe(0);
      expect(writeNeeded(test), `${language}: dítě hned píše`).toBe('accepted');
    }
  });

  it('rozdělaný stav předchozí křížovky se zahodí, i po znovuotevření', () => {
    const storage = new MemoryStorage();
    const first = open(storage);
    solveWord(first);
    writeLetters(first, 2);
    first.gear.hold();
    first.session.choosePuzzle(3);
    first.session.leave();
    const again = open(storage);
    expect(again.session.puzzle()).toEqual(crosswordFor('cs', 3));
    expect(allEmpty(again)).toBe(true);
  });

  it('hvězdičky zůstanou, vybírá se jen křížovka', () => {
    const test = open();
    solveWord(test);
    solveWord(test);
    test.gear.hold();
    test.session.choosePuzzle(1);
    expect(test.session.starCount()).toBe(2);
  });

  it('ťuknutí na právě rozdělanou křížovku nic nezahodí', () => {
    const storage = new MemoryStorage();
    const test = open(storage);
    solveWord(test);
    writeLetters(test, 2);
    const started = puzzlesStarted(test);
    test.gear.hold();
    test.session.choosePuzzle(0);
    expect(test.session.settingsOpen()).toBe(false);
    expect(puzzlesStarted(test)).toBe(started);
    expect(written(test)).toEqual(['DUHA', 'KO', '', '']);
    expect(test.session.row()).toBe(1);
    expect(test.session.cell()).toBe(2);
    expect(writeNeeded(test)).toBe('accepted');
    test.session.leave();
    expect(written(open(storage))).toEqual(['DUHA', 'KOL', '', '']);
  });

  it('po vyluštění vybrané křížovky pokračuje další v pořadí', () => {
    const storage = new MemoryStorage();
    const test = open(storage);
    test.gear.hold();
    test.session.choosePuzzle(2);
    solvePuzzle(test);
    expect(test.session.puzzle()).toEqual(crosswordFor('cs', 3));
    expect(test.session.puzzleIndex()).toBe(3);
    test.session.leave();
    expect(open(storage).session.puzzle()).toEqual(crosswordFor('cs', 3));
  });

  it('po vyluštění vybrané poslední křížovky přijde znovu první', () => {
    const test = open();
    const last = crosswordsFor('cs').length - 1;
    test.gear.hold();
    test.session.choosePuzzle(last);
    solvePuzzle(test);
    expect(test.session.puzzleIndex()).toBe(0);
  });

  it('výběr jiné křížovky během obrázku tajenky začne vybranou, ne další v pořadí', () => {
    const test = open();
    for (let row = 0; row < 4; row += 1) {
      solveWord(test);
    }
    test.gear.hold();
    test.session.choosePuzzle(3);
    expect(test.session.puzzle()).toEqual(crosswordFor('cs', 3));
    expect(allEmpty(test)).toBe(true);
    expect(test.session.phase()).toBe('waiting');
  });

  it('výběr křížovky během oslavy 10. hvězdičky: oslava doběhne a pak začne vybraná', () => {
    const test = open();
    solvePuzzle(test);
    solvePuzzle(test);
    solveWord(test);
    fillWord(test);
    expect(test.session.starCount()).toBe(10);
    test.gear.hold();
    test.session.choosePuzzle(3);
    waitUntil(test, () => test.session.puzzleIndex() === 3 && test.session.phase() === 'waiting');
    expect(test.changes.some((change) => change.kind === 'confettiStarted')).toBe(true);
    expect(test.session.starCount()).toBe(0);
    expect(allEmpty(test)).toBe(true);
  });

  it('odchod během oslavy po výběru jiné křížovky: příště začne vybraná prázdná', () => {
    const storage = new MemoryStorage();
    const test = open(storage);
    solvePuzzle(test);
    solvePuzzle(test);
    solveWord(test);
    fillWord(test);
    test.gear.hold();
    test.session.choosePuzzle(3);
    test.session.leave();
    const again = open(storage);
    expect(again.session.puzzleIndex()).toBe(3);
    expect(allEmpty(again)).toBe(true);
    expect(
      storage.getItem(CROSSWORD_RESUME_KEY) ?? '',
      'stará mřížka se pod vybranou křížovku neuloží',
    ).toBe('');
  });

  it('číslo mimo seznam křížovek nic nevybere a nastavení zůstane otevřené', () => {
    const test = open();
    writeLetters(test, 1);
    test.gear.hold();
    test.session.choosePuzzle(99);
    test.session.choosePuzzle(-1);
    expect(test.session.settingsOpen()).toBe(true);
    expect(test.session.puzzleIndex()).toBe(0);
  });
});

describe('#228 AC4: nastavení jde zavřít bez výběru', () => {
  it('hra pak pokračuje beze změny ve stejném políčku a hlas znovu nadiktuje', () => {
    const test = open();
    solveWord(test);
    writeLetters(test, 1);
    test.gear.hold();
    const spoken = test.voice.played.length;
    test.session.closeSettings();
    expect(test.session.settingsOpen()).toBe(false);
    expect(settingsChanges(test)).toEqual(['settingsOpened', 'settingsClosed']);
    expect(test.session.puzzleIndex()).toBe(0);
    expect(written(test)).toEqual(['DUHA', 'K', '', '']);
    expect(test.session.cell()).toBe(1);
    test.timers.advance(LINE_MS * 3);
    expect(test.voice.played.length, 'hlas zopakuje slovo a písmeno').toBeGreaterThan(spoken);
    expect(writeNeeded(test)).toBe('accepted');
  });

  it('zavření během obrázku tajenky: přijde další křížovka jako obvykle', () => {
    const test = open();
    for (let row = 0; row < 4; row += 1) {
      solveWord(test);
    }
    test.gear.hold();
    test.session.closeSettings();
    expect(test.session.puzzleIndex()).toBe(1);
    expect(allEmpty(test)).toBe(true);
  });

  it('zavření po doplněném slově: začne další řádek', () => {
    const test = open();
    fillWord(test);
    test.gear.hold();
    test.session.closeSettings();
    waitUntil(test, () => test.session.row() === 1 && test.session.phase() === 'waiting');
    expect(written(test)).toEqual(['DUHA', '', '', '']);
  });

  it('zavření, když nastavení není otevřené, nic nedělá', () => {
    const test = open();
    test.session.closeSettings();
    test.session.choosePuzzle(2);
    expect(settingsChanges(test)).toEqual([]);
    expect(test.session.puzzleIndex()).toBe(0);
  });
});

describe('#228 AC5: volba se uloží pro profil jen v zařízení', () => {
  it('vybraná křížovka platí i po zavření a novém otevření hry', () => {
    const storage = new MemoryStorage();
    const first = open(storage);
    first.gear.hold();
    first.session.choosePuzzle(2);
    expect(storage.data.get(CROSSWORD_PUZZLE_KEY)).toBe(JSON.stringify({ next: 2 }));
    const again = open(storage);
    expect(again.session.puzzle()).toEqual(crosswordFor('cs', 2));
  });

  it('každý profil má vlastní vybranou křížovku', () => {
    const store = openProfiles(new DeviceStorage());
    const first = store.activeProfile();
    const second = store.createProfile({ nickname: 'EMA', color: PROFILE_COLORS[1] });

    const firstGame = openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) });
    firstGame.gear.hold();
    firstGame.session.choosePuzzle(2);
    firstGame.session.leave();

    store.selectProfile(second.id);
    expect(
      openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.puzzleIndex(),
    ).toBe(0);

    store.selectProfile(first.id);
    expect(
      openCrossword({ storage: store.gameStorage(CROSSWORD_META.id) }).session.puzzleIndex(),
    ).toBe(2);
  });

  it('když úložiště nejde zapsat, vybraná křížovka se hraje bez chyby', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const test = open(storage);
    test.gear.hold();
    expect(() => test.session.choosePuzzle(1)).not.toThrow();
    expect(test.session.puzzle()).toEqual(crosswordFor('cs', 1));
  });
});
