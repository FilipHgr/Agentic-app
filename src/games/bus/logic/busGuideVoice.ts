/**
 * Hlas průvodce nastavením Autobusu (#207) podle pravidel hlasu průvodce
 * Počítání (#51): kdy která věta zazní a co se stáhne. Čistý stavový
 * automat bez prohlížeče: dostává události a vrací příkazy pro přehrávač.
 *
 * - Nahrávky se stahují postupně: při příchodu na krok jeho věta a
 *   přednačte se věta dalšího kroku; při startu hry nic.
 * - Zvuk odemyká ťuknutí (v Safari až dotyk). Když ho odemklo už ťuknutí
 *   v menu, věta 1. kroku zazní hned po otevření, jinak až po „Další“,
 *   „Zpět“ nebo reproduktoru.
 * - Stažená nahrávka se znovu nestahuje, nepovedená (chybí soubor, výpadek)
 *   se zkusí znovu jen při příchodu na její krok nebo reproduktorem.
 *   Bez nahrávek průvodce funguje, jen mlčí.
 * - Pozdě načtená věta zazní, jen když je rodič pořád na jejím kroku
 *   a stránka je vidět.
 */

import { GUIDE_LINE_IDS, LAST_GUIDE_STEP, lineOfStep } from './busGuide';
import type { BusGuideLineId, BusGuideStep } from './busGuide';

export type GuideVoiceTapTarget =
  'speaker' | 'next' | 'back' | 'option' | 'startPlaying' | 'elsewhere';

export type GuideVoiceEvent =
  | { readonly kind: 'opened' }
  /** `step` je krok průvodce po zpracování ťuknutí. */
  | { readonly kind: 'tapped'; readonly target: GuideVoiceTapTarget; readonly step: BusGuideStep }
  /** „Začít hrát“ prošlo a průvodce se zavřel. */
  | { readonly kind: 'closed' }
  | { readonly kind: 'loaded'; readonly id: BusGuideLineId }
  | { readonly kind: 'loadFailed'; readonly id: BusGuideLineId }
  /**
   * Zvuk se odemkl bez ťuknutí do průvodce (Safari ho pustí až chvíli po
   * ťuknutí v menu). Scéna ho hlásí, dokud hlas nemá zvuk za odemčený.
   */
  | { readonly kind: 'audioUnlocked' }
  | { readonly kind: 'hidden' }
  | { readonly kind: 'shown' };

export type GuideVoiceCommand =
  | { readonly kind: 'load'; readonly id: BusGuideLineId }
  | { readonly kind: 'play'; readonly id: BusGuideLineId }
  | { readonly kind: 'stop' };

type LoadStatus = 'none' | 'loading' | 'loaded' | 'failed';

export interface GuideVoiceState {
  readonly phase: 'beforeOpen' | 'open' | 'closed';
  readonly step: BusGuideStep;
  readonly unlocked: boolean;
  readonly tappedOnce: boolean;
  readonly hidden: boolean;
  readonly loads: Readonly<Record<BusGuideLineId, LoadStatus>>;
  /** Věta, která má zaznít, až se načte; `null`, když se na nic nečeká. */
  readonly waitingFor: BusGuideLineId | null;
}

export interface GuideVoiceResult {
  readonly state: GuideVoiceState;
  readonly commands: readonly GuideVoiceCommand[];
}

/** Hlas před otevřením průvodce: nic nestahuje, nic nehraje. */
export function createGuideVoice(options: { audioUnlocked?: boolean } = {}): GuideVoiceState {
  const loads = Object.fromEntries(GUIDE_LINE_IDS.map((id) => [id, 'none'])) as Record<
    BusGuideLineId,
    LoadStatus
  >;
  return {
    phase: 'beforeOpen',
    step: 1,
    unlocked: options.audioUnlocked ?? false,
    tappedOnce: false,
    hidden: false,
    loads,
    waitingFor: null,
  };
}

/** Reproduktor pulzuje, dokud rodič v otevřeném průvodci poprvé neťukne. */
export function speakerPulses(state: GuideVoiceState): boolean {
  return state.phase === 'open' && !state.tappedOnce;
}

export function handleGuideVoice(state: GuideVoiceState, event: GuideVoiceEvent): GuideVoiceResult {
  if (state.phase === 'closed') {
    return unchanged(state);
  }
  if (event.kind === 'audioUnlocked') {
    return handleAudioUnlocked(state);
  }
  if (event.kind === 'opened') {
    return state.phase === 'beforeOpen'
      ? arriveAtStep({ ...state, phase: 'open' }, 1, state.unlocked)
      : unchanged(state);
  }
  if (state.phase !== 'open') {
    return unchanged(state);
  }
  switch (event.kind) {
    case 'tapped':
      return handleTap(state, event.target, event.step);
    case 'closed':
      return {
        state: { ...state, phase: 'closed', waitingFor: null },
        commands: [{ kind: 'stop' }],
      };
    case 'loaded':
      return handleLoaded(withLoad(state, event.id, 'loaded'), event.id);
    case 'loadFailed':
      return unchanged({
        ...withLoad(state, event.id, 'failed'),
        waitingFor: state.waitingFor === event.id ? null : state.waitingFor,
      });
    case 'hidden':
      return { state: { ...state, hidden: true, waitingFor: null }, commands: [{ kind: 'stop' }] };
    case 'shown':
      return unchanged({ ...state, hidden: false });
  }
}

/**
 * Pozdní odemčení zvuku (#216): v otevřeném průvodci zazní věta aktuálního
 * kroku, jako by rodič ťukl na reproduktor. Když už byl zvuk odemčený
 * (věta zazněla nebo zazní sama), nic se nezopakuje. Stránka v pozadí
 * odemčení nepřijme, aby věta zazněla až po návratu.
 */
function handleAudioUnlocked(state: GuideVoiceState): GuideVoiceResult {
  if (state.unlocked || state.hidden) {
    return unchanged(state);
  }
  const unlocked: GuideVoiceState = { ...state, unlocked: true };
  if (unlocked.phase !== 'open') {
    return unchanged(unlocked);
  }
  const speaking = requestLine(unlocked, lineOfStep(unlocked.step));
  return { state: speaking.state, commands: speaking.commands };
}

function handleTap(
  state: GuideVoiceState,
  target: GuideVoiceTapTarget,
  step: BusGuideStep,
): GuideVoiceResult {
  const tapped: GuideVoiceState = { ...state, unlocked: true, tappedOnce: true };
  if (target === 'speaker') {
    return requestLine(tapped, lineOfStep(tapped.step));
  }
  if ((target === 'next' || target === 'back') && step !== tapped.step) {
    return arriveAtStep(tapped, step, true);
  }
  // Volba, prázdné místo nebo „Začít hrát“ během pojistky: hlas beze změny.
  return unchanged(tapped);
}

/** Příchod na krok: stáhne jeho větu a přednačte další; s odemčeným zvukem ji přehraje. */
function arriveAtStep(
  state: GuideVoiceState,
  step: BusGuideStep,
  speak: boolean,
): GuideVoiceResult {
  const line = lineOfStep(step);
  const arrived: GuideVoiceState = { ...state, step, waitingFor: null };
  const current = speak ? requestLine(arrived, line) : startLoad(arrived, line);
  if (step >= LAST_GUIDE_STEP) {
    return current;
  }
  const preloading = startLoad(current.state, lineOfStep(step + 1));
  return { state: preloading.state, commands: [...current.commands, ...preloading.commands] };
}

/** Rodič chce slyšet větu: načtená hned zazní, jinak se počká na načtení. */
function requestLine(state: GuideVoiceState, line: BusGuideLineId): GuideVoiceResult {
  if (state.loads[line] === 'loaded') {
    return { state: { ...state, waitingFor: null }, commands: [{ kind: 'play', id: line }] };
  }
  const loading = startLoad({ ...state, waitingFor: line }, line);
  return { state: loading.state, commands: [{ kind: 'stop' }, ...loading.commands] };
}

/** Začne stahovat nahrávku, pokud ještě není stažená ani se nestahuje. */
function startLoad(state: GuideVoiceState, line: BusGuideLineId): GuideVoiceResult {
  const status = state.loads[line];
  if (status === 'loaded' || status === 'loading') {
    return unchanged(state);
  }
  return { state: withLoad(state, line, 'loading'), commands: [{ kind: 'load', id: line }] };
}

function handleLoaded(state: GuideVoiceState, line: BusGuideLineId): GuideVoiceResult {
  const shouldSpeak = state.waitingFor === line && !state.hidden && lineOfStep(state.step) === line;
  if (!shouldSpeak) {
    return unchanged(state);
  }
  return { state: { ...state, waitingFor: null }, commands: [{ kind: 'play', id: line }] };
}

function withLoad(
  state: GuideVoiceState,
  line: BusGuideLineId,
  status: LoadStatus,
): GuideVoiceState {
  return { ...state, loads: { ...state.loads, [line]: status } };
}

function unchanged(state: GuideVoiceState): GuideVoiceResult {
  return { state, commands: [] };
}
