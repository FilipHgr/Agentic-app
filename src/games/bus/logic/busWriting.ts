/**
 * Odpověď psaná prstem v Autobusu (#206 AC4) do dvou okének jako
 * v Počítání: vlevo desítky, vpravo jednotky. Každé okénko je sdílené
 * okénko na psaní (`src/shared/logic/writingBox.ts`): 1 s po zvednutí prstu
 * se číslice rozpozná (sdílené rozpoznávání číslic, stahuje se až když je
 * potřeba), ukáže se v okénku a dítě ji potvrdí ✓, nebo přepíše dalším
 * tahem. Nerozpoznaný zápis vybledne a nic se nepočítá. Dokud je prst na
 * kterémkoli okénku, nic se nerozpozná. Číslo se skládá z okének: „1“ a „5“
 * je 15, jediná číslice v kterémkoli okénku je jednociferné číslo. Čistý
 * TypeScript bez Phaseru.
 */

import type { AnswerOutcome } from '../../../shared/logic/stars';
import type { Stroke, WritingAreaSize } from '../../../shared/logic/strokes';
import {
  RECOGNITION_DELAY_MS,
  canConfirmWritingBox,
  clearWritingBox,
  createWritingBox,
  finishWritingStroke,
  resizeWritingBox,
  startWritingStroke,
  updateWritingBox,
} from '../../../shared/logic/writingBox';
import type { StrokeRecognizer, WritingBoxState } from '../../../shared/logic/writingBox';

/** Rozpoznání jedné číslice; dokud se nestáhne, `null` a zápis čeká. */
export type DigitRecognizer = StrokeRecognizer<number>;

/** Okénko desítek (0, vlevo) a jednotek (1, vpravo). */
export type BusWritingBox = 0 | 1;

export interface BusWriting {
  readonly boxes: readonly [WritingBoxState<number>, WritingBoxState<number>];
  /** Okénko, ve kterém má dítě právě prst; `null`, když prst nikde není. */
  readonly activeBox: BusWritingBox | null;
}

export interface BusWritingConfirm {
  readonly outcome: AnswerOutcome;
  readonly writing: BusWriting;
}

/** Prázdná okénka velikosti `area`. */
export function createBusWriting(area: WritingAreaSize): BusWriting {
  return { boxes: [createWritingBox(area), createWritingBox(area)], activeBox: null };
}

/** Po otočení zařízení: zápis se přepočte na novou velikost okének. */
export function resizeBusWriting(writing: BusWriting, area: WritingAreaSize): BusWriting {
  return {
    ...writing,
    boxes: [resizeWritingBox(writing.boxes[0], area), resizeWritingBox(writing.boxes[1], area)],
  };
}

/** Prst se dotkl okénka `box`: jeho číslice zmizí, druhé okénko zůstane. */
export function startBusStroke(writing: BusWriting, box: BusWritingBox, nowMs: number): BusWriting {
  return {
    boxes: withBox(writing, box, startWritingStroke(writing.boxes[box], nowMs)),
    activeBox: box,
  };
}

/**
 * Prst se zvedl: tah patří okénku, ve kterém začal. Druhé okénko, které
 * mělo být rozpoznané už během tahu, počká 1 s od teď.
 */
export function finishBusStroke(writing: BusWriting, stroke: Stroke, nowMs: number): BusWriting {
  const box = writing.activeBox;
  if (box === null) {
    return writing;
  }
  const other: BusWritingBox = box === 0 ? 1 : 0;
  const finished = withBox(writing, box, finishWritingStroke(writing.boxes[box], stroke, nowMs));
  const boxes = withBox(
    { boxes: finished, activeBox: null },
    other,
    postponeWaiting(writing.boxes[other], nowMs),
  );
  return { boxes, activeBox: null };
}

/**
 * Posune okénka v čase. Bez staženého rozpoznávání (`recognize` je `null`)
 * zápis čeká; dokud je prst na kterémkoli okénku, nic se nerozpozná.
 */
export function updateBusWriting(
  writing: BusWriting,
  nowMs: number,
  recognize: DigitRecognizer | null,
): BusWriting {
  const fingerSomewhere = writing.activeBox !== null;
  const update = (box: WritingBoxState<number>): WritingBoxState<number> => {
    if (recognize !== null && !fingerSomewhere) {
      return updateWritingBox(box, nowMs, recognize);
    }
    // Okénko se tváří, jako by mělo prst: nerozpozná se, ale vybledlý zápis zmizí.
    const held = updateWritingBox({ ...box, fingerDown: true }, nowMs, recognizeNothing);
    return { ...held, fingerDown: box.fingerDown };
  };
  return { ...writing, boxes: [update(writing.boxes[0]), update(writing.boxes[1])] };
}

/** Smazání vyprázdní obě okénka. Není to chyba. */
export function clearBusWriting(writing: BusWriting): BusWriting {
  return {
    boxes: [clearWritingBox(writing.boxes[0]), clearWritingBox(writing.boxes[1])],
    activeBox: null,
  };
}

/** Číslo z okének, nebo `null`, když v nich žádná rozpoznaná číslice není. */
export function writtenNumber(writing: BusWriting): number | null {
  const [tens, ones] = writing.boxes.map((box) => box.value);
  if (tens !== null && tens !== undefined && ones !== null && ones !== undefined) {
    return tens * 10 + ones;
  }
  return tens ?? ones ?? null;
}

/** Jde ťuknout na ✓? Aspoň jedna číslice, nic nečeká a prst nikde. */
export function canConfirmBusWriting(writing: BusWriting): boolean {
  if (writing.activeBox !== null || writtenNumber(writing) === null) {
    return false;
  }
  return writing.boxes.every(
    (box) => canConfirmWritingBox(box) || (box.value === null && isIdle(box)),
  );
}

/**
 * ✓: napsané číslo se vyhodnotí stejně jako ťuknutí na číselník
 * (`answer`, sezení hry). Po chybě se okénka vyprázdní, aby dítě psalo
 * znovu; po správné odpovědi zůstanou, než autobus odjede.
 */
export function confirmBusWriting(
  writing: BusWriting,
  answer: (value: number) => AnswerOutcome,
): BusWritingConfirm {
  const number = writtenNumber(writing);
  if (number === null || !canConfirmBusWriting(writing)) {
    return { outcome: 'ignored', writing };
  }
  const outcome = answer(number);
  return { outcome, writing: outcome === 'wrong' ? clearBusWriting(writing) : writing };
}

function isIdle(box: WritingBoxState<number>): boolean {
  return !box.fingerDown && box.waitingSinceMs === null;
}

function withBox(
  writing: BusWriting,
  box: BusWritingBox,
  state: WritingBoxState<number>,
): readonly [WritingBoxState<number>, WritingBoxState<number>] {
  return box === 0 ? [state, writing.boxes[1]] : [writing.boxes[0], state];
}

/** Okénko, které už mělo být rozpoznané, začne odpočítávat 1 s znovu od `nowMs`. */
function postponeWaiting(box: WritingBoxState<number>, nowMs: number): WritingBoxState<number> {
  const since = box.waitingSinceMs;
  if (since === null || since + RECOGNITION_DELAY_MS > nowMs) {
    return box;
  }
  return { ...box, waitingSinceMs: nowMs };
}

/** Rozpoznávání, které nic nepozná: okénko s prstem na ploše jen nechá dobladnout zápis. */
function recognizeNothing(): null {
  return null;
}
