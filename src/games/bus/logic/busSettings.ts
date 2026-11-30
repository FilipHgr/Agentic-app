/**
 * Nastavení hry Autobus pro rodiče (#206): do kolika jsou čísla (do 10,
 * nebo do 20, tolik míst má autobus) a jak dítě odpovídá (číselníkem,
 * nebo psaním prstem do okének jako v Počítání). Řady nastavení jsou tu
 * jako data (`BUS_SETTINGS_ROWS`), aby je panel i budoucí průvodce
 * nastavením (#207) procházely stejně. Čistý TypeScript bez Phaseru i bez
 * prohlížeče; uložení řeší `src/games/bus/storage/settingsStorage.ts`.
 */

/** Rozsahy, ze kterých rodič vybírá: počet míst v autobuse a největší odpověď. */
export const MAX_NUMBER_OPTIONS = [10, 20] as const;

export type MaxNumber = (typeof MAX_NUMBER_OPTIONS)[number];

/** Jak dítě odpovídá: číselníkem, nebo psaním prstem. */
export const ANSWER_INPUT_OPTIONS = ['keypad', 'writing'] as const;

export type AnswerInput = (typeof ANSWER_INPUT_OPTIONS)[number];

export interface BusSettings {
  readonly maxNumber: MaxNumber;
  readonly answerInput: AnswerInput;
}

/** Výchozí nastavení: autobus do 10 a číselník. */
export const DEFAULT_BUS_SETTINGS: BusSettings = {
  maxNumber: 10,
  answerInput: 'keypad',
};

/** Řada nastavení: „Do kolika“, nebo „Odpověď“. */
export type BusSettingsRowKind = keyof BusSettings;

/** Řady nastavení shora dolů s jejich volbami (panel i průvodce #207 je berou odtud). */
export const BUS_SETTINGS_ROWS: readonly {
  readonly kind: BusSettingsRowKind;
  readonly values: readonly (MaxNumber | AnswerInput)[];
}[] = [
  { kind: 'maxNumber', values: MAX_NUMBER_OPTIONS },
  { kind: 'answerInput', values: ANSWER_INPUT_OPTIONS },
];

/** Je hodnota jeden z rozsahů nastavení? */
export function isMaxNumber(value: unknown): value is MaxNumber {
  return MAX_NUMBER_OPTIONS.some((option) => option === value);
}

/** Je hodnota jeden ze způsobů odpovědi? */
export function isAnswerInput(value: unknown): value is AnswerInput {
  return ANSWER_INPUT_OPTIONS.some((option) => option === value);
}

/**
 * Co ťuknutí na volbu `value` v řadě `kind` změní; hodnota, která do řady
 * nepatří, dá `null`.
 */
export function settingsChange(
  kind: BusSettingsRowKind,
  value: unknown,
): Partial<BusSettings> | null {
  switch (kind) {
    case 'maxNumber':
      return isMaxNumber(value) ? { maxNumber: value } : null;
    case 'answerInput':
      return isAnswerInput(value) ? { answerInput: value } : null;
  }
}

/** Jsou dvě nastavení stejná? */
export function isSameSettings(first: BusSettings, second: BusSettings): boolean {
  return first.maxNumber === second.maxNumber && first.answerInput === second.answerInput;
}

/** Převede nastavení na text pro uložení v zařízení. */
export function serializeBusSettings(settings: BusSettings): string {
  return JSON.stringify({ maxNumber: settings.maxNumber, answerInput: settings.answerInput });
}

/** Uložený záznam jako objekt; chybějící, poškozený nebo jiný údaj dá `null`. */
function savedRecord(saved: string | null | undefined): Record<string, unknown> | null {
  if (typeof saved !== 'string' || saved === '') {
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(saved);
  } catch {
    // Poškozený záznam je stejný případ jako chybějící.
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null;
  }
  return data as Record<string, unknown>;
}

/**
 * Je uložené nastavení platné (obě řady se známou hodnotou)? Jen platné
 * nastavení znamená, že průvodce nastavením už proběhl (#207, jako
 * `isFirstLaunch` v Počítání); poškozený záznam je první spuštění.
 */
export function isValidSavedBusSettings(saved: string | null | undefined): boolean {
  const record = savedRecord(saved);
  return record !== null && isMaxNumber(record.maxNumber) && isAnswerInput(record.answerInput);
}

/**
 * Přečte uložené nastavení. Chybějící, poškozený nebo neznámý údaj se
 * nahradí výchozí hodnotou, takže hráč nikdy neuvidí chybu.
 */
export function parseBusSettings(saved: string | null | undefined): BusSettings {
  const record = savedRecord(saved);
  if (record === null) {
    return DEFAULT_BUS_SETTINGS;
  }
  return {
    maxNumber: isMaxNumber(record.maxNumber) ? record.maxNumber : DEFAULT_BUS_SETTINGS.maxNumber,
    answerInput: isAnswerInput(record.answerInput)
      ? record.answerInput
      : DEFAULT_BUS_SETTINGS.answerInput,
  };
}
