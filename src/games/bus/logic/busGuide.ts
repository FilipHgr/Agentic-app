/**
 * Průvodce nastavením Autobusu pro rodiče při prvním spuštění (#207), jako
 * průvodce Počítání (#49, #50): jeden krok na každou řadu nastavení
 * z `BUS_SETTINGS_ROWS` („Do kolika“, „Odpověď“) s vysvětlením a jednou
 * radou a nakonec shrnutí se „Začít hrát“. Předvyplněné je výchozí
 * nastavení, Přeskočit není. Věty jsou v textech hry (`texts/`) a stejné
 * věty zazní v nahrávkách dospělého hlasu průvodce
 * (`public/voice/<jazyk>/bus/guide/<věta>.mp3`). Čistý TypeScript bez
 * Phaseru; čas se předává jako číslo v ms.
 */

import { currentLanguage } from '../../../shared/texts/languages';
import type { Language } from '../../../shared/texts/languages';
import { busTexts } from '../texts/busTexts';
import type { BusTexts } from '../texts/busTexts';
import { BUS_SETTINGS_ROWS, DEFAULT_BUS_SETTINGS } from './busSettings';
import type { BusSettings, BusSettingsRowKind } from './busSettings';

/** Věta průvodce: jedna ke každé řadě nastavení a shrnutí. */
export type BusGuideLineId = BusSettingsRowKind | 'summary';

/** Kroky průvodce: řady nastavení shora dolů, za nimi shrnutí. */
export const GUIDE_LINE_IDS: readonly BusGuideLineId[] = [
  ...BUS_SETTINGS_ROWS.map((row) => row.kind),
  'summary',
];

/** Číslo kroku od 1; poslední je shrnutí. */
export type BusGuideStep = number;

export const LAST_GUIDE_STEP: BusGuideStep = GUIDE_LINE_IDS.length;

/** Pojistka: „Začít hrát“ po zobrazení shrnutí chvíli nereaguje (dvojí ťuknutí na „Další“). */
export const START_PLAYING_GUARD_MS = 500;

export interface BusGuideState {
  readonly step: BusGuideStep;
  readonly choice: BusSettings;
  /** Kdy se naposledy zobrazilo shrnutí (pro pojistku „Začít hrát“). */
  readonly summaryShownAtMs: number | null;
}

/** Začátek průvodce: řada „Do kolika“, předvyplněné výchozí nastavení. */
export function startBusGuide(): BusGuideState {
  return { step: 1, choice: DEFAULT_BUS_SETTINGS, summaryShownAtMs: null };
}

/** Věta kroku `step`. */
export function lineOfStep(step: BusGuideStep): BusGuideLineId {
  return GUIDE_LINE_IDS[step - 1] ?? 'summary';
}

/** Řada nastavení, kterou krok zvýrazní; na shrnutí žádná. */
export function rowOfStep(step: BusGuideStep): BusSettingsRowKind | null {
  const line = lineOfStep(step);
  return line === 'summary' ? null : line;
}

/** „Další“: o jeden krok, nejdál na shrnutí. */
export function nextStep(state: BusGuideState, nowMs: number): BusGuideState {
  if (state.step >= LAST_GUIDE_STEP) {
    return state;
  }
  const step = state.step + 1;
  const summaryShownAtMs = step === LAST_GUIDE_STEP ? nowMs : state.summaryShownAtMs;
  return { ...state, step, summaryShownAtMs };
}

/** „Zpět“: o krok zpět; na 1. kroku nic. */
export function previousStep(state: BusGuideState): BusGuideState {
  return state.step <= 1 ? state : { ...state, step: state.step - 1 };
}

/** Ťuknutí na volbu: v krocích řad jen ve zvýrazněné řadě, na shrnutí kdekoli. */
export function chooseGuideOption(
  state: BusGuideState,
  change: Partial<BusSettings>,
): BusGuideState {
  const row = rowOfStep(state.step);
  if (row === null) {
    return { ...state, choice: { ...state.choice, ...change } };
  }
  const value = change[row];
  if (value === undefined) {
    return state;
  }
  return { ...state, choice: { ...state.choice, [row]: value } };
}

/** Ukazatel kroku „1 / 3“. */
export function stepIndicatorText(state: BusGuideState): string {
  return `${state.step} / ${LAST_GUIDE_STEP}`;
}

/** Pravé tlačítko: „Začít hrát“ na shrnutí, jinak „Další“. */
export function rightButton(state: BusGuideState): 'next' | 'startPlaying' {
  return state.step === LAST_GUIDE_STEP ? 'startPlaying' : 'next';
}

/** Zpět je až od 2. kroku. */
export function hasBackButton(state: BusGuideState): boolean {
  return state.step !== 1;
}

export interface BusGuideRowStyle {
  readonly opacity: number;
  readonly framed: boolean;
  readonly tappable: boolean;
}

/** Ztlumená řada v krocích jiných řad (jako v Počítání). */
export const DIMMED_ROW_OPACITY = 0.5;

/** Jak vypadá řada nastavení v kroku průvodce. */
export function guideRowStyle(state: BusGuideState, kind: BusSettingsRowKind): BusGuideRowStyle {
  const focused = rowOfStep(state.step);
  if (focused === null) {
    return { opacity: 1, framed: false, tappable: true };
  }
  const isFocused = focused === kind;
  return { opacity: isFocused ? 1 : DIMMED_ROW_OPACITY, framed: isFocused, tappable: isFocused };
}

/** Jde už ťuknout na „Začít hrát“? */
export function canStartPlaying(state: BusGuideState, nowMs: number): boolean {
  return (
    state.step === LAST_GUIDE_STEP &&
    state.summaryShownAtMs !== null &&
    nowMs - state.summaryShownAtMs >= START_PLAYING_GUARD_MS
  );
}

/** „Začít hrát“: nastavení k uložení, nebo `null`, když ještě nejde. */
export function finishBusGuide(state: BusGuideState, nowMs: number): BusSettings | null {
  return canStartPlaying(state, nowMs) ? { ...state.choice } : null;
}

// ---------------------------------------------------------------------------
// Věty a nahrávky
// ---------------------------------------------------------------------------

/** Dvě věty kroku na obrazovce, z textů jazyka (bez zadání aktuálního). */
export function stepSentences(
  step: BusGuideStep,
  texts: BusTexts = busTexts(),
): readonly [string, string] {
  return texts.guideLines[lineOfStep(step)];
}

/** Co zazní v nahrávce věty: obě věty za sebou. */
export function spokenText(id: BusGuideLineId, texts: BusTexts = busTexts()): string {
  const [first, second] = texts.guideLines[id];
  return `${first} ${second}`;
}

/** Věty k namluvení v jazyce textů `texts`, v pořadí kroků. */
export function voiceSentences(texts: BusTexts = busTexts()): { id: string; text: string }[] {
  return GUIDE_LINE_IDS.map((id) => ({ id, text: spokenText(id, texts) }));
}

/** Nahrávka věty jako vlastní soubor hry v jazyce průvodce. */
export function guideVoiceUrl(id: BusGuideLineId, language: Language = currentLanguage()): string {
  return `voice/${language}/bus/guide/${id}.mp3`;
}
