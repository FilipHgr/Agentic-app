/**
 * Stahování rozpoznávání psaných číslic v Autobusu (#206 AC4).
 * Rozpoznávání a jeho vzory jsou velké a jsou ve sdílené části
 * (`src/shared/logic/digitRecognition.ts`, #208); stáhnou se jako
 * samostatný soubor až tehdy, když rodič zvolí psaní. Dokud se stahují,
 * zápis v okénkách počká. Když stahování selže, dítě odpovídá číselníkem
 * a u další zastávky se stahování zkusí znovu. Uložené nastavení se
 * nemění. Čistý TypeScript bez Phaseru.
 */

import type { AnswerInput, BusSettings } from './busSettings';
import type { DigitRecognizer } from './busWriting';

/** Kde je stahování: nezačalo, běží, hotovo, nebo naposledy selhalo. */
export type RecognizerLoadStatus = 'notStarted' | 'loading' | 'ready' | 'failed';

/** Stáhne rozpoznávání; ve hře dynamický import, v testech podvržené. */
export type LoadRecognizer = () => Promise<DigitRecognizer>;

/** Dynamický import: Vite z rozpoznávání a vzorů udělá samostatný soubor. */
export const loadDigitRecognizer: LoadRecognizer = () =>
  import('../../../shared/logic/digitRecognition').then((module) => module.recognizeDigit);

export interface RecognizerLoading {
  status(): RecognizerLoadStatus;
  /** Stažené rozpoznávání, nebo `null`, dokud není. */
  recognizer(): DigitRecognizer | null;
  /**
   * Začala zastávka nebo se změnilo nastavení: s psaním se stahování
   * spustí, po selhání se zkusí znovu.
   */
  stopStarted(settings: BusSettings): void;
  /** Čím dítě odpovídá: psaní, jen když se rozpoznávání stáhlo nebo stahuje. */
  answerInput(settings: BusSettings): AnswerInput;
  /** Zavolá se při každé změně stavu stahování. */
  onChange(listener: () => void): void;
}

/** Stahování rozpoznávání; `load` se zavolá nejvýš jednou na každý pokus. */
export function createRecognizerLoading(load: LoadRecognizer): RecognizerLoading {
  let status: RecognizerLoadStatus = 'notStarted';
  let recognizer: DigitRecognizer | null = null;
  let listener: () => void = () => undefined;

  const setStatus = (next: RecognizerLoadStatus): void => {
    status = next;
    listener();
  };

  const start = (): void => {
    setStatus('loading');
    let loading: Promise<DigitRecognizer>;
    try {
      loading = load();
    } catch {
      // Import selhal hned při spuštění: hra pokračuje s číselníkem.
      setStatus('failed');
      return;
    }
    loading.then(
      (loaded) => {
        recognizer = loaded;
        setStatus('ready');
      },
      () => setStatus('failed'),
    );
  };

  return {
    status: () => status,
    recognizer: () => recognizer,
    stopStarted: (settings) => {
      if (settings.answerInput === 'writing' && (status === 'notStarted' || status === 'failed')) {
        start();
      }
    },
    answerInput: (settings) =>
      settings.answerInput === 'writing' && status !== 'failed' ? 'writing' : 'keypad',
    onChange: (next) => {
      listener = next;
    },
  };
}
