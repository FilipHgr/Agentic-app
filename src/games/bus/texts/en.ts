/** Anglické texty hry Autobus (#202, #206, #207). */

import type { BusTexts } from './busTexts';

export default {
  title: 'Bus',
  rowLabels: {
    maxNumber: 'Up to',
    answerInput: 'Answer',
  },
  guideButtons: {
    back: 'Back',
    next: 'Next',
    startPlaying: "Let's play",
  },
  guideLines: {
    maxNumber: [
      'How far your child counts the people on the bus.',
      'Start with ten and choose twenty once that is easy.',
    ],
    answerInput: [
      'Your child taps the keypad or writes with the pencil.',
      'Choose the pencil once your child can write every digit.',
    ],
    summary: [
      'All done. You can still change any choice with a tap.',
      'Later, change them by holding the gear in the top right.',
    ],
  },
} satisfies BusTexts;
