/** České texty hry Křížovka (#220): slova křížovky a názvy písmen. */

import type { CrosswordTexts } from './crosswordTexts';

export default {
  title: 'Křížovka',
  lines: {
    intro: 'Poslouchej a skládej písmenka do křížovky.',
    words: {
      duha: 'Duha.',
      kolo: 'Kolo.',
      ryba: 'Ryba.',
      auto: 'Auto.',
      dort: 'Dort.',
    },
    letters: {
      D: 'Dé.',
      U: 'Ú.',
      H: 'Há.',
      A: 'Á.',
      K: 'Ká.',
      O: 'Ó.',
      L: 'El.',
      R: 'Er.',
      Y: 'Ypsilon.',
      B: 'Bé.',
      T: 'Té.',
    },
  },
} satisfies CrosswordTexts;
