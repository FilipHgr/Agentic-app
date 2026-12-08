/**
 * Rozložení obrazovky Písmenek (#214 AC7) podle herní plochy: nahoře řada
 * hvězdiček mezi domečkem a volným pravým rohem (na výšku 2 řady po 5),
 * pod ní velké tlačítko s reproduktorem a 3 karty s písmeny. Rozložení
 * zkusí tři uspořádání a vybere to s největšími kartami:
 * - reproduktor nad řadou karet (iPad),
 * - reproduktor vlevo vedle řady karet (nízký telefon na šířku),
 * - reproduktor nad sloupcem karet (telefon na výšku).
 *
 * Míry se počítají v CSS px okna: karty i reproduktor aspoň 64 × 64 px,
 * mezi nimi aspoň 8 px. Čistý TypeScript bez Phaseru.
 */

import { gearSizingFor } from '../../../shared/logic/settingsGear';
import { isPhoneMode } from '../../../shared/logic/viewportLayout';
import type { GameArea, GameAreaFit } from '../../../shared/logic/viewportLayout';
import { CHOICE_COUNT } from './letterSet';

/** Hra přes celou volnou plochu okna, i na iPadu. */
export const LETTERS_GAME_AREA_FIT: GameAreaFit = 'fullWindow';

/** Obdélník v herních jednotkách: levý horní roh a velikost. */
export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface LettersScreenLayout {
  readonly stars: {
    readonly stars: readonly Point[];
    readonly starSize: number;
    readonly detailScale: number;
  };
  /** Ťukací plochy (karty) písmen zleva, na výšku shora. */
  readonly letters: readonly Rect[];
  /** Ťukací plocha (kulaté tlačítko) reproduktoru. */
  readonly speaker: Rect;
  /** Herní jednotky na 1 CSS px: tloušťka čar, konfety, posuny animací. */
  readonly unitsPerCssPx: number;
}

/** Míry podle zařízení v CSS px. */
interface Sizes {
  /** Okraj volné plochy vlevo, vpravo a dole. */
  readonly margin: number;
  readonly maxCard: number;
  readonly maxSpeaker: number;
  /** Mezera mezi kartami. */
  readonly cardGap: number;
  /** Mezera mezi reproduktorem a kartami. */
  readonly groupGap: number;
}

const PHONE: Sizes = { margin: 8, maxCard: 230, maxSpeaker: 112, cardGap: 16, groupGap: 20 };
const TABLET: Sizes = { margin: 24, maxCard: 290, maxSpeaker: 150, cardGap: 32, groupGap: 40 };

/** Nejmenší ťukací plocha pro dětský prst (CSS px). */
const MIN_TAP = 64;
/** Reproduktor je asi takhle velký díl karty. */
const SPEAKER_TO_CARD = 0.55;

const STARS_PER_ROW_LANDSCAPE = 10;
const STARS_PER_ROW_PORTRAIT = 5;
const STAR_COUNT = 10;
const STAR_SLOT_FILL = 0.8;
/** Na výšku jsou 2 řady hvězdiček v rohu, menší, aby zůstaly 4 px od okraje. */
const STAR_ROW_FILL = 0.76;
const MAX_STAR_CSS = 48;
/** Mezera mezi rohovým tlačítkem a hrou v CSS px. */
const CORNER_GAP_CSS = 4;

/** Obdélník v CSS px vůči levému hornímu rohu herní plochy. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

type Arrangement = 'speakerAboveRow' | 'speakerBesideRow' | 'speakerAboveColumn';

/** Pořadí, ve kterém se uspořádání zkouší; při stejně velkých kartách vyhraje dřívější. */
const ARRANGEMENTS: readonly Arrangement[] = [
  'speakerAboveRow',
  'speakerBesideRow',
  'speakerAboveColumn',
];

interface Group {
  readonly cards: readonly Box[];
  readonly speaker: Box;
}

function speakerFor(sizes: Sizes, card: number): number {
  return Math.min(sizes.maxSpeaker, Math.max(MIN_TAP, card * SPEAKER_TO_CARD));
}

/** Šířka a výška skupiny (reproduktor a karty) pro kartu o straně `card`. */
function groupSize(arrangement: Arrangement, sizes: Sizes, card: number) {
  const speaker = speakerFor(sizes, card);
  const run = CHOICE_COUNT * card + (CHOICE_COUNT - 1) * sizes.cardGap;
  switch (arrangement) {
    case 'speakerAboveRow':
      return { width: Math.max(run, speaker), height: speaker + sizes.groupGap + card };
    case 'speakerBesideRow':
      return { width: speaker + sizes.groupGap + run, height: Math.max(card, speaker) };
    case 'speakerAboveColumn':
      return { width: Math.max(card, speaker), height: speaker + sizes.groupGap + run };
  }
}

/** Největší karta (celé CSS px), se kterou se uspořádání vejde do `play`, nebo 0. */
function largestCard(arrangement: Arrangement, sizes: Sizes, play: Box): number {
  for (let card = Math.floor(sizes.maxCard); card >= MIN_TAP; card -= 1) {
    const size = groupSize(arrangement, sizes, card);
    if (size.width <= play.width && size.height <= play.height) {
      return card;
    }
  }
  return 0;
}

/** Skupina na středu plochy `play`. */
function placeGroup(arrangement: Arrangement, sizes: Sizes, play: Box, card: number): Group {
  const size = groupSize(arrangement, sizes, card);
  const speakerSide = speakerFor(sizes, card);
  const left = play.left + (play.width - size.width) / 2;
  const top = play.top + (play.height - size.height) / 2;
  const step = card + sizes.cardGap;
  const square = (x: number, y: number, side: number): Box => ({
    left: x,
    top: y,
    width: side,
    height: side,
  });
  switch (arrangement) {
    case 'speakerAboveRow': {
      const run = CHOICE_COUNT * card + (CHOICE_COUNT - 1) * sizes.cardGap;
      const rowLeft = left + (size.width - run) / 2;
      const rowTop = top + speakerSide + sizes.groupGap;
      return {
        speaker: square(left + (size.width - speakerSide) / 2, top, speakerSide),
        cards: Array.from({ length: CHOICE_COUNT }, (_, index) =>
          square(rowLeft + index * step, rowTop, card),
        ),
      };
    }
    case 'speakerBesideRow': {
      const rowLeft = left + speakerSide + sizes.groupGap;
      const rowTop = top + (size.height - card) / 2;
      return {
        speaker: square(left, top + (size.height - speakerSide) / 2, speakerSide),
        cards: Array.from({ length: CHOICE_COUNT }, (_, index) =>
          square(rowLeft + index * step, rowTop, card),
        ),
      };
    }
    case 'speakerAboveColumn': {
      const columnLeft = left + (size.width - card) / 2;
      const columnTop = top + speakerSide + sizes.groupGap;
      return {
        speaker: square(left + (size.width - speakerSide) / 2, top, speakerSide),
        cards: Array.from({ length: CHOICE_COUNT }, (_, index) =>
          square(columnLeft, columnTop + index * step, card),
        ),
      };
    }
  }
}

/** Uspořádání s největšími kartami; v nesmyslně malém okně aspoň něco. */
function bestGroup(sizes: Sizes, play: Box): Group {
  let best: { arrangement: Arrangement; card: number } = {
    arrangement: 'speakerBesideRow',
    card: 0,
  };
  for (const arrangement of ARRANGEMENTS) {
    const card = largestCard(arrangement, sizes, play);
    if (card > best.card) {
      best = { arrangement, card };
    }
  }
  return placeGroup(best.arrangement, sizes, play, Math.max(MIN_TAP, best.card));
}

/** Strana čtverce v horních rozích (domeček) i s mezerou, v CSS px. */
function cornerSizeCss(phone: boolean): number {
  const { sizes, inset } = gearSizingFor(phone);
  return inset + sizes.hitSize + CORNER_GAP_CSS;
}

/** Řada hvězdiček mezi rohy (na výšku 2 řady po 5), v herních jednotkách. */
function starRow(width: number, corner: number, unit: number, portrait: boolean) {
  const available = width - 2 * corner;
  const perRow = portrait ? STARS_PER_ROW_PORTRAIT : STARS_PER_ROW_LANDSCAPE;
  const rows = portrait ? 2 : 1;
  const slot = available / perRow;
  const rowHeight = corner / rows;
  const starSize = Math.min(slot * STAR_SLOT_FILL, rowHeight * STAR_ROW_FILL, MAX_STAR_CSS * unit);
  const stars: Point[] = [];
  for (let index = 0; index < STAR_COUNT; index += 1) {
    const row = Math.floor(index / perRow);
    const column = index % perRow;
    stars.push({ x: corner + (column + 0.5) * slot, y: (row + 0.5) * rowHeight });
  }
  return { stars, starSize, detailScale: unit };
}

/** Rozložení obrazovky pro herní plochu `area`. */
export function layoutLettersScreen(area: GameArea): LettersScreenLayout {
  const fullWindow = area.mode !== 'scaled';
  // Ve zmenšeném zobrazení se kreslí jako na iPadu v herních jednotkách.
  const unit = fullWindow ? 1 / area.scale : 1;
  const phone = isPhoneMode(area.mode);
  const sizes = phone ? PHONE : TABLET;
  const width = area.width / unit;
  const height = area.height / unit;
  const portrait = height > width;
  const corner = cornerSizeCss(phone);
  const play: Box = {
    left: sizes.margin,
    top: corner + CORNER_GAP_CSS,
    width: width - 2 * sizes.margin,
    height: height - corner - CORNER_GAP_CSS - sizes.margin,
  };
  const group = bestGroup(sizes, play);
  const toUnits = (box: Box): Rect => ({
    left: box.left * unit,
    top: box.top * unit,
    width: box.width * unit,
    height: box.height * unit,
  });
  return {
    stars: starRow(area.width, corner * unit, unit, portrait),
    letters: group.cards.map(toUnits),
    speaker: toUnits(group.speaker),
    unitsPerCssPx: unit,
  };
}
