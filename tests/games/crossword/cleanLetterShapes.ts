import type { Stroke } from '../../../src/shared/logic/strokes';

/**
 * Čistě napsaná velká písmena křížovek (#222): rovné čáry a oblouky, jak je
 * píše dítě podle předlohy, i s jiným počtem tahů než vzory (E ze 4 čar,
 * M ze 4 čar, A a K ze 3 čar). Klíč je písmeno, případně s číslem varianty
 * (D1, A3, K3). Používá je rychlý test čistých písmen a pomalé testy
 * dětského písma (#224), které je zkreslují.
 */

type P = { x: number; y: number };
const line = (a: [number, number], b: [number, number], n = 12): P[] =>
  Array.from({ length: n }, (_, i) => ({
    x: a[0] + ((b[0] - a[0]) * i) / (n - 1),
    y: a[1] + ((b[1] - a[1]) * i) / (n - 1),
  }));
const arc = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 24): P[] =>
  Array.from({ length: n }, (_, i) => {
    const t = a0 + ((a1 - a0) * i) / (n - 1);
    return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) };
  });
const PI = Math.PI;

export const CLEAN_LETTERS: Readonly<Record<string, readonly Stroke[]>> = {
  D: [line([0, 0], [0, 200]), [...arc(0, 100, 120, 100, -PI / 2, PI / 2)]],
  D1: [[...line([0, 200], [0, 0]), ...arc(0, 100, 120, 100, -PI / 2, PI / 2)]],
  O: [arc(100, 100, 80, 100, -PI / 2, 1.5 * PI + 0.2)],
  U: [
    [...line([0, 0], [0, 130]), ...arc(60, 130, 60, 70, PI, 0, 16), ...line([120, 130], [120, 0])],
  ],
  H: [line([0, 0], [0, 200]), line([120, 0], [120, 200]), line([0, 100], [120, 100])],
  A: [[...line([0, 200], [60, 0]), ...line([60, 0], [120, 200])], line([25, 120], [95, 120])],
  K: [line([0, 0], [0, 200]), [...line([110, 0], [0, 110]), ...line([0, 110], [110, 200])]],
  L: [[...line([0, 0], [0, 200]), ...line([0, 200], [110, 200])]],
  R: [
    line([0, 0], [0, 200]),
    [
      ...line([0, 0], [60, 0], 4),
      ...arc(60, 50, 50, 50, -PI / 2, PI / 2),
      ...line([60, 100], [0, 100], 4),
      ...line([30, 100], [110, 200]),
    ],
  ],
  Y: [line([0, 0], [60, 100]), line([120, 0], [60, 100]), line([60, 100], [60, 200])],
  B: [
    line([0, 0], [0, 200]),
    [...arc(0, 50, 90, 50, -PI / 2, PI / 2), ...arc(0, 150, 110, 50, -PI / 2, PI / 2)],
  ],
  T: [line([0, 0], [140, 0]), line([70, 0], [70, 200])],
  C: [arc(100, 100, 90, 100, -PI / 4, -1.75 * PI)],
  E: [
    line([0, 0], [0, 200]),
    line([0, 0], [110, 0]),
    line([0, 100], [90, 100]),
    line([0, 200], [110, 200]),
  ],
  M: [
    line([0, 200], [0, 0]),
    line([0, 0], [60, 120]),
    line([60, 120], [120, 0]),
    line([120, 0], [120, 200]),
  ],
  A3: [line([0, 200], [60, 0]), line([60, 0], [120, 200]), line([25, 120], [95, 120])],
  K3: [line([0, 0], [0, 200]), line([110, 0], [0, 110]), line([20, 95], [110, 200])],
  I: [line([50, 0], [50, 200])],
  G: [[...arc(100, 100, 90, 100, -PI / 4, -2 * PI + 0.1), ...line([190, 100], [110, 100], 6)]],
  // Písmena dalších křížovek (#225 AC7).
  S: [[...arc(60, 50, 55, 50, -PI / 6, -1.5 * PI), ...arc(60, 150, 55, 50, -PI / 2, (5 * PI) / 6)]],
  N: [[...line([0, 200], [0, 0]), ...line([0, 0], [120, 200]), ...line([120, 200], [120, 0])]],
  P: [
    line([0, 0], [0, 200]),
    [
      ...line([0, 0], [60, 0], 4),
      ...arc(60, 50, 50, 50, -PI / 2, PI / 2),
      ...line([60, 100], [0, 100], 4),
    ],
  ],
  V: [[...line([0, 0], [60, 200]), ...line([60, 200], [120, 0])]],
  Z: [[...line([0, 0], [120, 0]), ...line([120, 0], [0, 200]), ...line([0, 200], [120, 200])]],
  F: [line([0, 0], [0, 200]), line([0, 0], [110, 0]), line([0, 100], [90, 100])],
  X: [line([0, 0], [120, 200]), line([120, 0], [0, 200])],
};
