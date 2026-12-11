/** České texty hry Křížovka (#220): slova křížovky a názvy písmen. */

import type { CrosswordTexts } from './crosswordTexts';

export default {
  title: 'Křížovka',
  lines: {
    intro: 'Poslouchej a piš písmenka do křížovky.',
    words: {
      duha: 'Duha.',
      kolo: 'Kolo.',
      ryba: 'Ryba.',
      auto: 'Auto.',
      dort: 'Dort.',
    },
    letters: {
      D: 'Písmeno dé.',
      U: 'Písmeno ú.',
      H: 'Písmeno há.',
      A: 'Písmeno á.',
      K: 'Písmeno ká.',
      O: 'Písmeno ó.',
      L: 'Písmeno el.',
      R: 'Písmeno er.',
      Y: 'Písmeno ypsilon.',
      B: 'Písmeno bé.',
      T: 'Písmeno té.',
    },
  },
} satisfies CrosswordTexts;
