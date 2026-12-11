import { languageLetters } from '../../../src/games/crossword/logic/crosswordPuzzle';
import {
  LETTER_TEMPLATES,
  LETTER_TEMPLATE_ALPHABET,
} from '../../../src/shared/logic/letterTemplates';
import type { Stroke } from '../../../src/shared/logic/strokes';

/**
 * Vzorky pro pomalé testy rozpoznávání písmen (#222 AC3): vzory veřejné
 * sady UJI Pen Characters ze `letterTemplates.ts` převedené na tahy
 * v CSS px (bod vzoru × 5, tedy zápis asi 315 × 315 px), a zápisy, které
 * nejsou písmena (čmáranice a cikcaky přes celou plochu 300 × 300 px).
 * Vše je pevné, aby měření dopadlo pokaždé stejně.
 */

/** Kolik CSS px má jeden krok mřížky vzoru (0–63). */
const PX_PER_TEMPLATE_STEP = 5;

/** Plocha čmáranic a cikcaků (CSS px). */
export const SCRIBBLE_AREA_PX = 300;

export interface LetterSample {
  readonly letter: string;
  /** Pisatel vzoru (1–11); měří se vždy bez vzorů téhož pisatele. */
  readonly writer: number;
  readonly strokes: readonly Stroke[];
  readonly label: string;
}

/**
 * Písmena křížovek (#222 AC3 a): všechna písmena všech křížovek jazyka
 * (#225 AC7), přímo ze seznamu křížovek, aby nové křížovky měření samy
 * rozšířily.
 */
export const CROSSWORD_LETTERS: Readonly<Record<'cs' | 'en', readonly string[]>> = {
  cs: languageLetters('cs'),
  en: languageLetters('en'),
};

function decodeStrokes(code: string): Stroke[] {
  return code.split(' ').map((part) => {
    const points: Array<{ x: number; y: number }> = [];
    for (let index = 0; index + 1 < part.length; index += 2) {
      points.push({
        x: LETTER_TEMPLATE_ALPHABET.indexOf(part.charAt(index)) * PX_PER_TEMPLATE_STEP,
        y: LETTER_TEMPLATE_ALPHABET.indexOf(part.charAt(index + 1)) * PX_PER_TEMPLATE_STEP,
      });
    }
    return points;
  });
}

/** Všechny vzory velkých písmen UJI jako zápisy dítěte. */
export function letterSamples(): LetterSample[] {
  const seen = new Map<string, number>();
  return LETTER_TEMPLATES.map(([letter, writer, code]) => {
    const key = `${letter}${writer}`;
    const index = (seen.get(key) ?? 0) + 1;
    seen.set(key, index);
    return {
      letter,
      writer,
      strokes: decodeStrokes(code),
      label: `${letter} pisatele ${writer} (vzor ${index})`,
    };
  });
}

const LCG_MULTIPLIER = 1103515245n;
const LCG_INCREMENT = 12345n;
const LCG_MODULUS = 2n ** 31n;

/** Generátor čísel [0, 1) s pevným semínkem (LCG jako v issue #222 AC3 c). */
export function lcg(seed: number): () => number {
  let state = BigInt(seed);
  return () => {
    state = (state * LCG_MULTIPLIER + LCG_INCREMENT) % LCG_MODULUS;
    return Number(state) / Number(LCG_MODULUS);
  };
}

/** Náhodná lomená čára z 12 bodů přes celou plochu, semínko `seed`. */
export function scribble(seed: number): Stroke[] {
  const next = lcg(seed);
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 0; index < 12; index += 1) {
    points.push({ x: next() * SCRIBBLE_AREA_PX, y: next() * SCRIBBLE_AREA_PX });
  }
  return [points];
}

/**
 * Cikcak s `teeth` zuby přes celou plochu: vodorovný jde zleva doprava
 * nahoru a dolů přes celou výšku, svislý shora dolů tam a zpět přes celou
 * šířku.
 */
export function zigzag(teeth: number, direction: 'horizontal' | 'vertical'): Stroke[] {
  const points: Array<{ x: number; y: number }> = [];
  for (let index = 0; index <= 2 * teeth; index += 1) {
    const along = (index * SCRIBBLE_AREA_PX) / (2 * teeth);
    const across = index % 2 === 0 ? 0 : SCRIBBLE_AREA_PX;
    points.push(direction === 'horizontal' ? { x: along, y: across } : { x: across, y: along });
  }
  return [points];
}

/** 200 čmáranic (semínka 1–200) a cikcaky 6–10 zubů vodorovně i svisle. */
export function notLetters(): Array<{ label: string; strokes: Stroke[] }> {
  const result: Array<{ label: string; strokes: Stroke[] }> = [];
  for (let seed = 1; seed <= 200; seed += 1) {
    result.push({ label: `čmáranice ${seed}`, strokes: scribble(seed) });
  }
  for (let teeth = 6; teeth <= 10; teeth += 1) {
    for (const direction of ['horizontal', 'vertical'] as const) {
      result.push({
        label: `cikcak ${teeth} zubů ${direction}`,
        strokes: zigzag(teeth, direction),
      });
    }
  }
  return result;
}
