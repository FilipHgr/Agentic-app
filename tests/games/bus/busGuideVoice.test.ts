import { describe, expect, it } from 'vitest';

import {
  GUIDE_LINE_IDS,
  LAST_GUIDE_STEP,
  guideVoiceUrl,
  lineOfStep,
  voiceSentences,
} from '../../../src/games/bus/logic/busGuide';
import type { BusGuideLineId } from '../../../src/games/bus/logic/busGuide';
import {
  createGuideVoice,
  handleGuideVoice,
  speakerPulses,
} from '../../../src/games/bus/logic/busGuideVoice';
import type {
  GuideVoiceCommand,
  GuideVoiceEvent,
  GuideVoiceState,
} from '../../../src/games/bus/logic/busGuideVoice';
import { busTexts } from '../../../src/games/bus/texts/busTexts';
import type { Language } from '../../../src/shared/texts/languages';

/**
 * Testy k #207 AC3: hlas průvodce nastavením Autobusu jako v Počítání
 * (#51). Nahrávky se stahují postupně (věta kroku a přednačtení další),
 * stažená se znovu nestahuje a bez nahrávek průvodce funguje, jen mlčí.
 * Síť je napodobená: test sám rozhodne, jestli se nahrávka stáhla.
 */

/** Hlas průvodce s pamětí všech příkazů; stahování se dokončí `finishLoads`. */
class Voice {
  state: GuideVoiceState;
  readonly loads: BusGuideLineId[] = [];
  readonly plays: BusGuideLineId[] = [];
  private pending: BusGuideLineId[] = [];

  constructor(audioUnlocked = true) {
    this.state = createGuideVoice({ audioUnlocked });
  }

  send(event: GuideVoiceEvent): void {
    const result = handleGuideVoice(this.state, event);
    this.state = result.state;
    result.commands.forEach((command) => this.run(command));
  }

  /** Doběhne stahování: `available` říká, které nahrávky na serveru jsou. */
  finishLoads(available: (id: BusGuideLineId) => boolean = () => true): void {
    while (this.pending.length > 0) {
      const id = this.pending.shift() as BusGuideLineId;
      this.send(available(id) ? { kind: 'loaded', id } : { kind: 'loadFailed', id });
    }
  }

  next(): void {
    this.send({
      kind: 'tapped',
      target: 'next',
      step: Math.min(this.state.step + 1, LAST_GUIDE_STEP),
    });
  }

  private run(command: GuideVoiceCommand): void {
    if (command.kind === 'load') {
      this.loads.push(command.id);
      this.pending.push(command.id);
    } else if (command.kind === 'play') {
      this.plays.push(command.id);
    }
  }
}

describe('#207 AC3: průvodce mluví a nahrávky načítá postupně', () => {
  it('než se průvodce otevře, nestáhne se nic', () => {
    const voice = new Voice();
    expect(voice.loads).toEqual([]);
  });

  it('po otevření se stáhne jen věta 1. kroku a přednačte věta 2. kroku', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    expect(voice.loads).toEqual([lineOfStep(1), lineOfStep(2)]);
  });

  it('se zvukem odemčeným v menu věta 1. kroku zazní hned po načtení', () => {
    const voice = new Voice(true);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    expect(voice.plays).toEqual(['maxNumber']);
  });

  it('bez odemčeného zvuku 1. krok mlčí, reproduktor pulzuje a po „Další“ věta zazní', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    expect(voice.plays).toEqual([]);
    expect(speakerPulses(voice.state)).toBe(true);
    voice.next();
    voice.finishLoads();
    expect(voice.plays).toEqual(['answerInput']);
    expect(speakerPulses(voice.state)).toBe(false);
  });

  it('v každém kroku zazní jeho věta, každá jednou a v pořadí kroků', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    for (let step = 2; step <= LAST_GUIDE_STEP; step += 1) {
      voice.next();
      voice.finishLoads();
    }
    expect(voice.plays).toEqual([...GUIDE_LINE_IDS]);
    expect(voice.loads).toEqual([...GUIDE_LINE_IDS]);
  });

  it('návrat „Zpět“ přehraje větu kroku znovu, ale nic znovu nestahuje', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.next();
    voice.finishLoads();
    const loadsBefore = voice.loads.length;
    voice.send({ kind: 'tapped', target: 'back', step: 1 });
    expect(voice.plays.at(-1)).toBe('maxNumber');
    expect(voice.loads).toHaveLength(loadsBefore);
  });

  it('reproduktor přehraje větu aktuálního kroku znovu', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.send({ kind: 'tapped', target: 'speaker', step: 1 });
    expect(voice.plays).toEqual(['maxNumber', 'maxNumber']);
  });

  it('pozdě načtená věta už nezazní, když je rodič na jiném kroku', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.next();
    voice.finishLoads();
    expect(voice.plays).toEqual(['answerInput']);
  });

  it('se stránkou v pozadí věta nezazní a po zavření průvodce hlas mlčí', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.send({ kind: 'hidden' });
    voice.finishLoads();
    expect(voice.plays).toEqual([]);
    voice.send({ kind: 'closed' });
    voice.send({ kind: 'tapped', target: 'speaker', step: 1 });
    expect(voice.plays).toEqual([]);
  });

  it('bez jediné nahrávky projde průvodce všemi kroky, nic nezazní a nic nespadne', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.finishLoads(() => false);
    for (let step = 2; step <= LAST_GUIDE_STEP; step += 1) {
      expect(() => voice.next()).not.toThrow();
      voice.finishLoads(() => false);
    }
    voice.send({ kind: 'tapped', target: 'speaker', step: LAST_GUIDE_STEP });
    voice.finishLoads(() => false);
    expect(voice.state.step).toBe(LAST_GUIDE_STEP);
    expect(voice.plays).toEqual([]);
  });

  it('nepovedená nahrávka se zkusí znovu reproduktorem a pak zazní', () => {
    const voice = new Voice();
    voice.send({ kind: 'opened' });
    voice.finishLoads((id) => id !== 'maxNumber');
    voice.send({ kind: 'tapped', target: 'speaker', step: 1 });
    voice.finishLoads();
    expect(voice.loads.filter((id) => id === 'maxNumber')).toHaveLength(2);
    expect(voice.plays).toEqual(['maxNumber']);
  });
});

describe('#207 AC3: nahrávky jsou vlastní soubory hry v jazyce průvodce', () => {
  it('adresa nahrávky vede do public/voice/<jazyk>/bus/guide/<věta>.mp3', () => {
    expect(guideVoiceUrl('maxNumber', 'cs')).toBe('voice/cs/bus/guide/maxNumber.mp3');
    expect(guideVoiceUrl('summary', 'en')).toBe('voice/en/bus/guide/summary.mp3');
    expect(guideVoiceUrl('answerInput', 'xx' as string as Language)).toBe(
      'voice/xx/bus/guide/answerInput.mp3',
    );
  });

  it('bez zadaného jazyka se stahují české nahrávky (aktuální jazyk)', () => {
    expect(guideVoiceUrl('summary')).toBe('voice/cs/bus/guide/summary.mp3');
  });

  it('k namluvení je v každém jazyce věta každého kroku: obě věty kroku za sebou', () => {
    for (const language of ['cs', 'en'] as const) {
      const texts = busTexts(language);
      expect(voiceSentences(texts)).toEqual(
        GUIDE_LINE_IDS.map((id) => ({ id, text: texts.guideLines[id].join(' ') })),
      );
    }
  });

  it('mluvené věty jsou bez číslic, aby je hlas přečetl správně', () => {
    for (const language of ['cs', 'en'] as const) {
      for (const sentence of voiceSentences(busTexts(language))) {
        expect(sentence.text, `${language} ${sentence.id}`).not.toMatch(/[0-9]/);
      }
    }
  });
});

/**
 * Testy k #216 AC2 a AC3: Safari odemkne zvuk až chvíli po otevření
 * průvodce. Scéna pak ohlásí `audioUnlocked` a věta aktuálního kroku
 * zazní sama, bez ťuknutí; nic se neopakuje.
 */
describe('#216 AC2: průvodce Autobusu promluví sám po pozdním odemčení', () => {
  it('když se zvuk odemkne až po otevření průvodce, věta 1. kroku zazní sama', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    voice.finishLoads();
    expect(voice.plays).toEqual(['maxNumber']);
  });

  it('odemčení před doběhnutím stahování: věta zazní, až se nahrávka stáhne', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'opened' });
    voice.send({ kind: 'audioUnlocked' });
    expect(voice.plays).toEqual([]);
    voice.finishLoads();
    expect(voice.plays).toEqual(['maxNumber']);
  });

  it('opakované ohlášení odemčení větu nezopakuje', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    voice.send({ kind: 'audioUnlocked' });
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    expect(voice.plays).toEqual(['maxNumber']);
  });

  it('když už věta zazněla po ťuknutí, odemčení ji nezopakuje', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.next();
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    expect(voice.plays).toEqual(['answerInput']);
  });

  it('odemčení před otevřením průvodce: věta 1. kroku zazní při otevření jednou', () => {
    const voice = new Voice(false);
    voice.send({ kind: 'audioUnlocked' });
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    expect(voice.plays).toEqual(['maxNumber']);
  });

  it('se stránkou v pozadí odemčení nic nepřehraje a po zavření průvodce taky ne', () => {
    const hidden = new Voice(false);
    hidden.send({ kind: 'opened' });
    hidden.finishLoads();
    hidden.send({ kind: 'hidden' });
    hidden.send({ kind: 'audioUnlocked' });
    expect(hidden.plays).toEqual([]);
    const closed = new Voice(false);
    closed.send({ kind: 'opened' });
    closed.finishLoads();
    closed.send({ kind: 'closed' });
    closed.send({ kind: 'audioUnlocked' });
    expect(closed.plays).toEqual([]);
  });
});

describe('#216 AC3: průvodce Autobusu se zvukem odemčeným už při otevření', () => {
  it('ohlášení odemčení nic nezopakuje', () => {
    const voice = new Voice(true);
    voice.send({ kind: 'opened' });
    voice.finishLoads();
    voice.send({ kind: 'audioUnlocked' });
    expect(voice.plays).toEqual(['maxNumber']);
  });
});
