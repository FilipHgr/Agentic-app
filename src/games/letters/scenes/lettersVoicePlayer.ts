/**
 * Hlas Písmenek (#214) přes Web Audio ve společném zvukovém kontextu stránky
 * (`sharedAudio.ts`), který odemklo ťuknutí v menu. Všech 23 krátkých
 * nahrávek v jazyce zvoleném v menu se stáhne po otevření hry. Věta
 * nezazní a `play` vrátí `false`, dokud Safari zvuk nepovolil; hledané
 * písmeno pak dítě pustí reproduktorem. Nahrávka, která se nestáhla, je ticho
 * a `onEnded` přijde hned. Dvě věty nikdy nehrají přes sebe.
 */

import { isSharedAudioUnlocked, sharedAudioContext } from '../../../shared/audio/sharedAudio';
import { LETTERS_LINE_IDS, lettersVoiceUrl } from '../logic/lettersLines';
import type { LettersLineId } from '../logic/lettersLines';
import type { LettersVoice } from '../logic/lettersSession';

type Loading = Promise<AudioBuffer | null>;

export interface LettersVoicePlayer extends LettersVoice {
  /** Hra skončila: hlas ztichne a nic dalšího nezazní. */
  destroy(): void;
}

/**
 * @param defer Zavolá funkci v příštím snímku hry (konec věty bez nahrávky
 *   nesmí přijít uprostřed volání `play`).
 */
export function createLettersVoicePlayer(
  defer: (callback: () => void) => void,
): LettersVoicePlayer {
  const loads = new Map<LettersLineId, Loading>();
  let source: AudioBufferSourceNode | null = null;
  /** Číslo poslední žádosti; starší (přerušená) věta už nic neohlásí. */
  let request = 0;
  let destroyed = false;

  const load = (line: LettersLineId): Loading => {
    const known = loads.get(line);
    if (known !== undefined) {
      return known;
    }
    const context = sharedAudioContext();
    if (context === undefined) {
      // Zvukový kontext ještě není (třeba po obnovení stránky): nic se
      // neuloží a nahrávka se stáhne, až ho první dotyk odemkne.
      return Promise.resolve(null);
    }
    const loading = fetchBuffer(context, line).then((buffer) => {
      if (buffer === null) {
        // Výpadek sítě: nahrávka se zkusí stáhnout znovu při dalším přehrání.
        loads.delete(line);
      }
      return buffer;
    });
    loads.set(line, loading);
    return loading;
  };

  const stopSource = (): void => {
    const playing = source;
    source = null;
    if (playing === null) {
      return;
    }
    playing.onended = null;
    try {
      playing.stop();
    } catch {
      // Zdroj už dohrál sám, není co zastavovat.
      return;
    }
  };

  const start = (buffer: AudioBuffer | null, id: number, onEnded: () => void): void => {
    if (destroyed || id !== request) {
      return;
    }
    const context = sharedAudioContext();
    if (buffer === null || context === undefined) {
      defer(onEnded);
      return;
    }
    try {
      const next = context.createBufferSource();
      next.buffer = buffer;
      next.connect(context.destination);
      next.onended = () => {
        if (source === next) {
          source = null;
          onEnded();
        }
      };
      next.start();
      source = next;
    } catch {
      // Větu nešlo spustit: hlas mlčí a hra jde dál.
      source = null;
      defer(onEnded);
    }
  };

  // Krátké nahrávky se stáhnou hned po otevření hry (nebo po odemčení zvuku),
  // aby hlas mluvil bez čekání.
  const loadAll = (): void => {
    for (const line of LETTERS_LINE_IDS) {
      void load(line);
    }
  };
  loadAll();

  return {
    play: (line, onEnded) => {
      if (destroyed || !isSharedAudioUnlocked()) {
        return false;
      }
      loadAll();
      request += 1;
      const id = request;
      stopSource();
      void load(line).then((buffer) => start(buffer, id, onEnded));
      return true;
    },
    stop: () => {
      request += 1;
      stopSource();
    },
    destroy: () => {
      destroyed = true;
      request += 1;
      stopSource();
    },
  };
}

/** Stáhne a rozbalí nahrávku; chybějící soubor nebo výpadek je `null` (ticho). */
async function fetchBuffer(
  context: AudioContext,
  line: LettersLineId,
): Promise<AudioBuffer | null> {
  try {
    const response = await window.fetch(lettersVoiceUrl(line));
    if (!response.ok) {
      return null;
    }
    return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    // Výpadek sítě nebo poškozená nahrávka: věta bude ticho.
    return null;
  }
}
