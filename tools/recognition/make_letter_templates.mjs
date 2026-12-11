/* global console */
/**
 * Vyrobí vzory velkých písmen pro psaní prstem v Křížovce (#222) ze sady
 * UJI Pen Characters (data/ujipenchars, 11 pisatelů × 2 vzory).
 *
 * Každý vzor se zmenší na 32 bodů rozdělených mezi tahy podle jejich délky
 * (každý tah aspoň 2 body). Souřadnice se vztáhnou k delší straně zápisu
 * (poměr stran zůstane), zápis se vycentruje a každá souřadnice je jeden
 * znak 0–63 z abecedy `ALPHABET` (osa y dolů jako na obrazovce).
 *
 * Spuštění: node tools/recognition/make_letter_templates.mjs
 * Výstup: src/shared/logic/letterTemplates.ts
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = 'data/ujipenchars';
const TARGET = 'src/shared/logic/letterTemplates.ts';
const POINTS_PER_SAMPLE = 32;
const LEVELS = 64;
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

/** Velká písmena jednoho souboru pisatele: [{ letter, strokes }]. */
function readWriter(text) {
  const samples = [];
  const lines = text.split(/\r?\n/);
  let current = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (line.startsWith('.SEGMENT CHARACTER')) {
      const letter = line.split('"')[1];
      current = { letter, strokes: [] };
      samples.push(current);
    } else if (line.startsWith('.PEN_DOWN') && current !== null) {
      const stroke = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith('.PEN_UP')) {
        const [x, y] = lines[index].trim().split(/\s+/).map(Number);
        const last = stroke[stroke.length - 1];
        if (Number.isFinite(x) && Number.isFinite(y) && (!last || last[0] !== x || last[1] !== y)) {
          stroke.push([x, y]);
        }
        index += 1;
      }
      if (stroke.length > 0) {
        current.strokes.push(stroke);
      }
    }
  }
  return samples.filter((sample) => /^[A-Z]$/.test(sample.letter) && sample.strokes.length > 0);
}

function strokeLength(stroke) {
  let length = 0;
  for (let index = 1; index < stroke.length; index += 1) {
    length += Math.hypot(
      stroke[index][0] - stroke[index - 1][0],
      stroke[index][1] - stroke[index - 1][1],
    );
  }
  return length;
}

/** Rovnoměrně po délce tahu `count` bodů. */
function resampleStroke(stroke, count) {
  const points = stroke.length === 1 ? [stroke[0], stroke[0]] : stroke;
  const cumulative = [0];
  for (let index = 1; index < points.length; index += 1) {
    cumulative.push(
      cumulative[index - 1] +
        Math.hypot(
          points[index][0] - points[index - 1][0],
          points[index][1] - points[index - 1][1],
        ),
    );
  }
  const total = cumulative[cumulative.length - 1];
  const result = [];
  let segment = 1;
  for (let step = 0; step < count; step += 1) {
    const target = total === 0 ? 0 : (total * step) / (count - 1);
    while (segment < points.length - 1 && cumulative[segment] < target) {
      segment += 1;
    }
    const start = cumulative[segment - 1];
    const span = cumulative[segment] - start;
    const share = span === 0 ? 0 : (target - start) / span;
    const a = points[segment - 1];
    const b = points[segment];
    result.push([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
  }
  return result;
}

function encodeSample(strokes) {
  const all = strokes.flat();
  const xs = all.map((point) => point[0]);
  const ys = all.map((point) => point[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX;
  const height = Math.max(...ys) - minY;
  const size = Math.max(width, height) || 1;
  const offsetX = (size - width) / 2;
  const offsetY = (size - height) / 2;
  const lengths = strokes.map(strokeLength);
  const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
  const encode = (value) => ALPHABET[Math.min(LEVELS - 1, Math.max(0, Math.round(value)))];
  return strokes
    .map((stroke, index) => {
      const count = Math.max(2, Math.round((POINTS_PER_SAMPLE * lengths[index]) / total));
      return resampleStroke(stroke, count)
        .map(
          ([x, y]) =>
            encode(((x - minX + offsetX) / size) * (LEVELS - 1)) +
            encode(((y - minY + offsetY) / size) * (LEVELS - 1)),
        )
        .join('');
    })
    .join(' ');
}

const files = readdirSync(SOURCE)
  .filter((name) => /^UJIpenchars-w\d\d$/.test(name))
  .sort();
const rows = [];
for (const name of files) {
  const writer = Number(name.slice(-2));
  for (const sample of readWriter(readFileSync(join(SOURCE, name), 'latin1'))) {
    rows.push(`  ['${sample.letter}', ${writer}, '${encodeSample(sample.strokes)}'],`);
  }
}

const header = `/**
 * Vzory velkých písmen pro rozpoznávání psaní prstem (#222). SOUBOR JE
 * GENEROVANÝ, neupravuj ho ručně: node tools/recognition/make_letter_templates.mjs
 *
 * Upraveno z: D. Llorens, F. Prat, A. Marzal, J. M. Vilar, UJI Pen Characters,
 * Universitat Jaume I, UCI Machine Learning Repository, licence CC BY 4.0.
 * Atribuce pro nasazenou hru je v public/licence.txt.
 *
 * Každý řádek: písmeno, číslo pisatele (1–11) a tahy oddělené mezerou. Tah je
 * řada bodů, bod jsou dva znaky (x, y) z abecedy LETTER_TEMPLATE_ALPHABET,
 * hodnoty 0–${LEVELS - 1}, osa y dolů, zápis vycentrovaný ve čtverci.
 */

export const LETTER_TEMPLATE_ALPHABET = '${ALPHABET}';

export const LETTER_TEMPLATE_LEVELS = ${LEVELS};

export const LETTER_TEMPLATES: readonly (readonly [string, number, string])[] = [
`;
writeFileSync(TARGET, `${header}${rows.join('\n')}\n];\n`);
console.log(`${rows.length} vzorů → ${TARGET}`);
