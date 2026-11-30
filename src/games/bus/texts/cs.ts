/** České texty hry Autobus (#202, #206, #207). */

import type { BusTexts } from './busTexts';

export default {
  title: 'Autobus',
  rowLabels: {
    maxNumber: 'Do kolika',
    answerInput: 'Odpověď',
  },
  guideButtons: {
    back: 'Zpět',
    next: 'Další',
    startPlaying: 'Začít hrát',
  },
  guideLines: {
    maxNumber: [
      'Do kolika dítě počítá lidi v autobuse.',
      'Začněte desítkou, dvacítku zvolte, až to dítě zvládá.',
    ],
    answerInput: [
      'S číselníkem dítě ťuká na čísla, s tužkou píše prstem.',
      'Tužku zvolte, až dítě umí psát všechny číslice.',
    ],
    summary: [
      'Hotovo. Volby můžete ještě změnit ťuknutím.',
      'Později je změníte podržením kolečka vpravo nahoře.',
    ],
  },
} satisfies BusTexts;
