/**
 * Kde co je na scéně s autobusem v Autobusu (#202): ulice se zastávkou
 * v pozadí, autobus na silnici, cestující v oknech, dveře, čekající na
 * chodníku u zastávky a kudy kdo jde. Všechno se počítá z obdélníku scény
 * (herní jednotky), takže stejná scéna funguje na iPadu i telefonu na
 * šířku i na výšku. Míry obrázků jsou v px zdrojových obrázků ve složce
 * `images/`. Čistý TypeScript bez Phaseru.
 *
 * Čekající stojí na zastávce dřív, než se otevřou dveře, takže dítě vidí,
 * kdo nastoupí (#202). Na iPadu stojí autobus vpravo a čekající vlevo od
 * něj; na telefonu je autobus přes skoro celou šířku scény (aby byli
 * cestující v oknech dost velcí) a čekající stojí vpředu na chodníku před
 * zadní částí autobusu, hlavou pod okny. Cestující v autobuse se kreslí za
 * autobus a jsou vidět průsvitnými okny; za nimi je tlumená výplň
 * interiéru, aby okny nebyla vidět ulice. Vystupující odcházejí doprava,
 * nastupující přicházejí zleva, takže se nepotkají. Křídla dveří se při
 * otevření jen složí do úzkých pruhů u kraje dveří a nezakryjí žádné okno.
 *
 * Při rozsahu do 20 (#206) je autobus patrový: nad dolním patrem (celý
 * obrázek autobusu bez střechy) je horní patro z horní části téhož obrázku
 * (střecha a okna), místo dveří a okna řidiče je v něm zakryté. Každé
 * patro má 5 oken po 2 místech, celkem 20 míst; cestující mají stejnou
 * velikost jako v malém autobuse a nepřekrývají se.
 */

import { MAX_CHANGE } from './busStops';
import type { PassengerKind } from './busPassengers';

/** Obdélník v herních jednotkách nebo v px obrázku: levý horní roh a velikost. */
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

/** Autobus z boku (`images/bus.webp`) v px obrázku. */
export const BUS_IMAGE = { width: 1000, height: 379 } as const;

/**
 * Patrový autobus (#206), v px obrázku autobusu: horní patro je výřez
 * obrázku od horního okraje po `upperCropBottom` (střecha a okna), dolní
 * patro je obrázek od `lowerCropTop` dolů (bez střechy). Řádek
 * `upperCropBottom` horního patra navazuje na řádek `lowerCropTop` dolního.
 */
export const DOUBLE_DECK = {
  upperCropBottom: 192,
  lowerCropTop: 40,
} as const;

/** O kolik px obrázku je dolní patro patrového autobusu níž než v malém autobuse. */
export const DECK_OFFSET_PX = DOUBLE_DECK.upperCropBottom - DOUBLE_DECK.lowerCropTop;

/** Kolik pater má autobus: 1 (do 10), nebo 2 (do 20, #206). */
export type BusDecks = 1 | 2;

/**
 * V horním patře se zakryje horní část dveří (žlutou barvou autobusu)
 * a okno řidiče (tmavě, bez řidiče), v px obrázku autobusu.
 */
export const UPPER_DECK_DOOR_COVER: Rect = {
  left: 541,
  top: 58,
  width: 133,
  height: DOUBLE_DECK.upperCropBottom - 58,
};
export const UPPER_DECK_DRIVER_COVER: Rect = {
  left: 844,
  top: 66,
  width: 106,
  height: DOUBLE_DECK.upperCropBottom - 66,
};

/** Pět průsvitných oken pro cestující zleva (bez okna řidiče), v px obrázku autobusu. */
export const BUS_WINDOWS: readonly Rect[] = [
  { left: 52, top: 70, width: 103, height: 110 },
  { left: 179, top: 70, width: 103, height: 110 },
  { left: 306, top: 70, width: 103, height: 110 },
  { left: 433, top: 70, width: 102, height: 110 },
  { left: 682, top: 70, width: 134, height: 110 },
];

/** Dvojité dveře uprostřed autobusu (obě křídla), v px obrázku autobusu. */
export const BUS_DOOR: Rect = { left: 548, top: 62, width: 118, height: 266 };

/**
 * Okno řidiče v px obrázku autobusu. Ztmaví se, aby dítě řidiče
 * nepočítalo mezi cestující.
 */
export const DRIVER_WINDOW: Rect = { left: 844, top: 66, width: 106, height: 128 };

/** Ulice se zastávkou (`images/street.webp`) v px obrázku. */
export const STREET_IMAGE = {
  width: 1280,
  height: 720,
  /** Střed přístřešku zastávky. */
  shelterX: 600,
  /** Výška přístřešku (od střechy po chodník). */
  shelterHeight: 190,
  /** Kde na silnici stojí kola autobusu (kousek pod obrubníkem). */
  busWheelsY: 525,
} as const;

/** Kolečko značky zastávky (modré s autobusem) v obrázku ulice, v px obrázku. */
export const STOP_SIGN: Rect = { left: 742, top: 230, width: 62, height: 64 };

/** Mezera mezi značkou zastávky a symboly nad autobusem v CSS px. */
const SIGN_CLEARANCE_CSS = 8;

/** Velikost obrázků cestujících v px (stojí celí, průhledné pozadí). */
export const PASSENGER_IMAGES: Readonly<Record<PassengerKind, { width: number; height: number }>> =
  {
    girl: { width: 112, height: 248 },
    boy: { width: 87, height: 266 },
    grandma: { width: 95, height: 290 },
    dad: { width: 102, height: 320 },
    mum: { width: 100, height: 299 },
    teen: { width: 98, height: 307 },
  };

/** Nejvyšší cestující: stojící dospělý; děti jsou proti němu menší. */
export const TALLEST_PASSENGER_PX = 320;
/** Nejširší cestující v px obrázku (podle něj je místo pro jednoho čekajícího). */
const WIDEST_PASSENGER_PX = 112;

/** Výška chodníku vpředu jako díl výšky scény. */
const CURB_SHARE = 0.1;
/** Čekající vedle autobusu (iPad): autobus zabere nejvýš tolik výšky nad chodníkem a šířky scény. */
const SIDE_BUS_HEIGHT_SHARE = 0.78;
const SIDE_BUS_WIDTH_SHARE = 0.68;
/** Čekající před autobusem (telefon): autobus přes skoro celou šířku scény. */
const FRONT_BUS_HEIGHT_SHARE = 0.95;
const FRONT_BUS_WIDTH_SHARE = 0.94;
/** Odstup autobusu a čekajících od okraje scény jako díl šířky scény. */
const SIDE_SHARE = 0.03;
/** Stojící dospělý je nejvýš tak vysoký jako díl výšky autobusu (dveře jsou asi 0,7). */
const STANDING_SHARE = 0.62;
/** Mezera mezi čekajícími v CSS px. */
const WAITING_GAP_CSS = 4;
/** Sedící cestující: výška celé postavy jako násobek výšky okna (nohy schová karoserie). */
const SEATED_HEIGHT_PER_WINDOW = 1.55;
/** Hlava sedícího je kousek pod horním okrajem okna (díl výšky okna). */
const SEATED_HEAD_GAP_SHARE = 0.08;
/** Dvě místa v okně: středy jako díl šířky okna. */
const SEAT_X_SHARES = [0.3, 0.7] as const;
/** Kde stojí nohy lidí na chodníku jako díl výšky chodníku od spodního okraje scény. */
const FEET_FROM_BOTTOM_SHARE = 0.35;
/** Odznak s číslem v nápovědě: díl výšky okna, aspoň 22 CSS px, nejvýš skoro šířka okna. */
const BADGE_SHARE = 0.46;
const MIN_BADGE_CSS = 22;
const MAX_BADGE_PER_WINDOW_WIDTH = 0.92;
/** Mezera mezi odznaky v jedné řadě v CSS px. */
const BADGE_GAP_CSS = 4;
/**
 * Mezera mezi dveřmi a sousedním oknem v px obrázku autobusu: vlevo
 * (4. okno končí na 535) a vpravo (5. okno začíná na 682). Do ní se
 * křídlo při otevření nejvýš posune.
 */
const DOOR_GAP_LEFT_PX = 13;
const DOOR_GAP_RIGHT_PX = 16;
/** Otevřené křídlo je složené na tento díl své šířky. */
export const OPEN_DOOR_PANEL_SHARE = 0.3;

/** Umístění obrázku ulice: levý horní roh, zvětšení a výřez v px obrázku, který kryje scénu. */
export interface BackgroundPlacement {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly crop: Rect;
}

/** Kde jsou křídla dveří (vůči rohu autobusu) zavřená a otevřená. */
export interface DoorPanels {
  readonly closed: readonly [Rect, Rect];
  readonly open: readonly [Rect, Rect];
}

/** Kde čekají lidé: vedle autobusu (iPad), nebo před ním na chodníku (telefon). */
export type WaitingPlace = 'beside' | 'inFront';

export interface StageLayout {
  readonly scene: Rect;
  /** Malý autobus (1 patro, 10 míst), nebo patrový (2 patra, 20 míst, #206). */
  readonly decks: BusDecks;
  /** O kolik je dolní patro níž od horního okraje autobusu (0 u malého autobusu). */
  readonly deckShift: number;
  /**
   * Zakrytí dveří a okna řidiče v horním patře vůči rohu autobusu; jen
   * u patrového autobusu.
   */
  readonly upperDeckCovers: { readonly door: Rect; readonly driver: Rect } | null;
  readonly waitingPlace: WaitingPlace;
  readonly background: BackgroundPlacement;
  /** Chodník vpředu, na kterém stojí čekající. */
  readonly curb: Rect;
  /** Autobus na zastávce. */
  readonly bus: Rect;
  /** Levý okraj autobusu, když přijíždí (celý vlevo mimo scénu). */
  readonly arriveFromLeft: number;
  /** Levý okraj autobusu, když odjel (celý vpravo mimo scénu). */
  readonly departToLeft: number;
  /**
   * Okna, dveře, křídla dveří a okno řidiče vůči levému hornímu rohu
   * autobusu. U patrového autobusu jsou okna nejdřív horního, pak dolního patra.
   */
  readonly windows: readonly Rect[];
  readonly door: Rect;
  readonly doorPanels: DoorPanels;
  readonly driverWindow: Rect;
  /**
   * Místa v autobuse zleva (u patrového nejdřív horní patro): kde je hlava
   * a střed sedícího, vůči rohu autobusu. Okno místa `i` je `windows[⌊i / 2⌋]`.
   */
  readonly seats: readonly Point[];
  /** Výška celé postavy sedícího (nohy schová karoserie). */
  readonly seatedHeight: number;
  /** Výška stojícího dospělého; děti jsou menší podle svého obrázku. */
  readonly standingHeight: number;
  /** Šířka nejširšího stojícího (místo pro jednoho čekajícího bez mezery). */
  readonly standingWidth: number;
  /** Kde stojí nohy čekajících na zastávce, první je nejblíž dveřím. */
  readonly waiting: readonly Point[];
  /** Kde stojí nohy u dveří (nastupování a vystupování). */
  readonly doorFeet: Point;
  /** Kam dojdou vystupující (vpravo za okrajem scény). */
  readonly walkAwayFeet: Point;
  /** Průměr odznaku s číslem u cestujícího v nápovědě. */
  readonly badgeSize: number;
  /**
   * Středy odznaků nápovědy podle místa, vůči rohu autobusu: v jedné řadě
   * na hlavách, kde se vejdou, jinak levé místo okna nad oknem a pravé pod
   * oknem, aby se odznaky nepřekrývaly ani v malém autobusu.
   */
  readonly badges: readonly Point[];
}

function scaledRect(rect: Rect, scale: number, shiftY = 0): Rect {
  return {
    left: rect.left * scale,
    top: rect.top * scale + shiftY,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

/** Hodnota omezená na rozsah `min`..`max` (při `min > max` vyhraje `max`). */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Obrázek ulice tak velký, aby přístřešek byl zhruba stejně vysoký jako
 * autobus, kola autobusu stála na silnici a přístřešek byl za čekajícími.
 * Vždy pokryje celou scénu (jako CSS `cover`).
 */
function placeBackground(scene: Rect, bus: Rect, zoneCenterX: number): BackgroundPlacement {
  const cover = Math.max(scene.width / STREET_IMAGE.width, scene.height / STREET_IMAGE.height);
  const scale = Math.max(cover, bus.height / STREET_IMAGE.shelterHeight);
  const imageWidth = STREET_IMAGE.width * scale;
  const imageHeight = STREET_IMAGE.height * scale;
  const sceneRight = scene.left + scene.width;
  const sceneBottom = scene.top + scene.height;
  const x = clamp(zoneCenterX - STREET_IMAGE.shelterX * scale, sceneRight - imageWidth, scene.left);
  const y = clamp(
    bus.top + bus.height - STREET_IMAGE.busWheelsY * scale,
    sceneBottom - imageHeight,
    scene.top,
  );
  return {
    x,
    y,
    scale,
    crop: {
      left: (scene.left - x) / scale,
      top: (scene.top - y) / scale,
      width: scene.width / scale,
      height: scene.height / scale,
    },
  };
}

/** Místa v autobuse zleva doprava: v každém okně dvě vedle sebe. */
function seatPoints(windows: readonly Rect[]): Point[] {
  return windows.flatMap((window) =>
    SEAT_X_SHARES.map((share) => ({
      x: window.left + window.width * share,
      y: window.top + window.height * SEATED_HEAD_GAP_SHARE,
    })),
  );
}

/** Křídla dveří: zavřená vedle sebe, otevřená složená v mezeře u sousedních oken. */
function doorPanels(scale: number, shiftY: number): DoorPanels {
  const half = BUS_DOOR.width / 2;
  const folded = half * OPEN_DOOR_PANEL_SHARE;
  const right = BUS_DOOR.left + BUS_DOOR.width;
  const panel = (left: number, width: number): Rect =>
    scaledRect({ left, top: BUS_DOOR.top, width, height: BUS_DOOR.height }, scale, shiftY);
  return {
    closed: [panel(BUS_DOOR.left, half), panel(BUS_DOOR.left + half, half)],
    open: [
      panel(BUS_DOOR.left - DOOR_GAP_LEFT_PX, folded),
      panel(right + DOOR_GAP_RIGHT_PX - folded, folded),
    ],
  };
}

/**
 * Odznaky nápovědy: v jedné řadě na hlavách sedících, když se tam vejdou
 * aspoň 22 px velké; jinak levé místo okna nad oknem a pravé pod ním.
 * V dolním patře patrového autobusu (#206) je nad okny horní patro, proto
 * jsou tam oba odznaky pod oknem ve dvou řadách.
 */
function badgeLayout(
  windows: readonly Rect[],
  seats: readonly Point[],
  unit: number,
  decks: BusDecks,
): { readonly size: number; readonly points: Point[] } {
  const windowWidth = Math.min(...windows.map((window) => window.width));
  const windowHeight = windows[0]?.height ?? 0;
  const seatSpacing = windowWidth * (SEAT_X_SHARES[1] - SEAT_X_SHARES[0]);
  const rowSize = Math.min(windowHeight * BADGE_SHARE, seatSpacing - BADGE_GAP_CSS * unit);
  if (rowSize >= MIN_BADGE_CSS * unit) {
    return {
      size: rowSize,
      points: seats.map((seat) => ({ x: seat.x, y: seat.y + rowSize / 2 })),
    };
  }
  const size = Math.min(
    windowWidth * MAX_BADGE_PER_WINDOW_WIDTH,
    Math.max(windowHeight * BADGE_SHARE, MIN_BADGE_CSS * unit),
  );
  const upperWindows = decks === 2 ? BUS_WINDOWS.length : 0;
  const points = seats.map((seat, index) => {
    const windowIndex = Math.floor(index / 2);
    const window = windows[windowIndex] ?? { left: 0, top: 0, width: 0, height: 0 };
    const left = index % 2 === 0;
    const below = window.top + window.height;
    if (decks === 2 && windowIndex >= upperWindows) {
      return { x: seat.x, y: below + size * (left ? 0.55 : 1.65) };
    }
    return { x: seat.x, y: left ? window.top - size * 0.55 : below + size * 0.55 };
  });
  return { size, points };
}

/** Výška celého autobusu v px obrázku: malý, nebo patrový. */
export function busImageHeight(decks: BusDecks): number {
  return BUS_IMAGE.height + (decks - 1) * DECK_OFFSET_PX;
}

/**
 * Rozložení scény s autobusem v obdélníku `scene`; `unit` je herních
 * jednotek na CSS px, `waitingPlace` říká, kde stojí čekající, a `decks`,
 * jestli je autobus patrový (do 20, #206). Nad okny zbyde aspoň
 * `headroom` (herní jednotky) na čísla nad autobusem; vyšší patrový autobus
 * se kvůli tomu zmenší.
 */
export function layoutStage(
  scene: Rect,
  unit: number,
  waitingPlace: WaitingPlace,
  decks: BusDecks = 1,
  headroom = 0,
): StageLayout {
  const inFront = waitingPlace === 'inFront';
  const curbHeight = scene.height * CURB_SHARE;
  const sceneRight = scene.left + scene.width;
  const sceneBottom = scene.top + scene.height;
  const aspect = busImageHeight(decks) / BUS_IMAGE.width;
  const windowsTopShare =
    Math.min(...BUS_WINDOWS.map((window) => window.top)) / busImageHeight(decks);
  const busHeight = Math.min(
    (scene.height - curbHeight) * (inFront ? FRONT_BUS_HEIGHT_SHARE : SIDE_BUS_HEIGHT_SHARE),
    scene.width * (inFront ? FRONT_BUS_WIDTH_SHARE : SIDE_BUS_WIDTH_SHARE) * aspect,
    (scene.height - curbHeight - headroom) / (1 - windowsTopShare),
  );
  const busScale = busHeight / busImageHeight(decks);
  const deckShift = (decks - 1) * DECK_OFFSET_PX * busScale;
  // Jedno patro je vysoké jako malý autobus; podle něj jsou lidé a ulice.
  const deckHeight = BUS_IMAGE.height * busScale;
  const busWidth = BUS_IMAGE.width * busScale;
  const side = scene.width * SIDE_SHARE;
  const bus: Rect = {
    left: sceneRight - side - busWidth,
    top: sceneBottom - curbHeight - busHeight,
    width: busWidth,
    height: busHeight,
  };
  const lowerWindows = BUS_WINDOWS.map((window) => scaledRect(window, busScale, deckShift));
  const upperWindows = decks === 2 ? BUS_WINDOWS.map((window) => scaledRect(window, busScale)) : [];
  const windows = [...upperWindows, ...lowerWindows];
  const door = scaledRect(BUS_DOOR, busScale, deckShift);
  const windowHeight = (BUS_WINDOWS[0]?.height ?? 0) * busScale;
  const seats = seatPoints(windows);
  const badges = badgeLayout(windows, seats, unit, decks);
  const feetY = sceneBottom - curbHeight * FEET_FROM_BOTTOM_SHARE;

  // Čekající stojí od dveří doleva: vedle autobusu, nebo před ním až po dveře.
  const zoneLeft = scene.left + side;
  const zoneRight = inFront ? bus.left + door.left - side / 2 : bus.left - side / 2;
  const slot = (zoneRight - zoneLeft) / MAX_CHANGE;
  const widestShare = WIDEST_PASSENGER_PX / TALLEST_PASSENGER_PX;
  const windowsBottom = bus.top + Math.max(...windows.map((window) => window.top + window.height));
  const standingHeight = Math.min(
    deckHeight * STANDING_SHARE,
    (slot - WAITING_GAP_CSS * unit) / widestShare,
    // Před autobusem je hlava čekajících pod okny, aby nezakryli cestující.
    inFront ? feetY - windowsBottom : Number.POSITIVE_INFINITY,
  );
  const standingWidth = standingHeight * widestShare;
  const waiting = Array.from({ length: MAX_CHANGE }, (_, index) => ({
    x: zoneRight - (index + 0.5) * slot,
    y: feetY,
  }));
  // Ulice se zvětší podle dolního patra, aby přístřešek nebyl obří.
  const lowerDeck: Rect = { ...bus, top: bus.top + deckShift, height: deckHeight };
  return {
    scene,
    decks,
    deckShift,
    upperDeckCovers:
      decks === 2
        ? {
            door: scaledRect(UPPER_DECK_DOOR_COVER, busScale),
            driver: scaledRect(UPPER_DECK_DRIVER_COVER, busScale),
          }
        : null,
    waitingPlace,
    background: placeBackground(scene, lowerDeck, (zoneLeft + zoneRight) / 2),
    curb: {
      left: scene.left,
      top: sceneBottom - curbHeight,
      width: scene.width,
      height: curbHeight,
    },
    bus,
    arriveFromLeft: scene.left - busWidth,
    departToLeft: sceneRight,
    windows,
    door,
    doorPanels: doorPanels(busScale, deckShift),
    driverWindow: scaledRect(DRIVER_WINDOW, busScale, deckShift),
    seats,
    seatedHeight: windowHeight * SEATED_HEIGHT_PER_WINDOW,
    standingHeight,
    standingWidth,
    waiting,
    doorFeet: { x: bus.left + door.left + door.width / 2, y: feetY },
    walkAwayFeet: { x: sceneRight + standingWidth, y: feetY },
    badgeSize: badges.size,
    badges: badges.points,
  };
}

/** Výška stojícího cestujícího `kind`: dospělý `standingHeight`, děti menší podle obrázku. */
export function standingHeightOf(stage: StageLayout, kind: PassengerKind): number {
  return (stage.standingHeight * PASSENGER_IMAGES[kind].height) / TALLEST_PASSENGER_PX;
}

/** Kolik míst je v autobuse (5 oken po 2); musí sedět s `BUS_SEATS`. */
export const STAGE_SEATS = BUS_WINDOWS.length * SEAT_X_SHARES.length;

/** Kde je kolečko značky zastávky ve scéně (herní jednotky). */
export function stopSignBox(background: BackgroundPlacement): Rect {
  return {
    left: background.x + STOP_SIGN.left * background.scale,
    top: background.y + STOP_SIGN.top * background.scale,
    width: STOP_SIGN.width * background.scale,
    height: STOP_SIGN.height * background.scale,
  };
}

function overlapsRect(first: Rect, second: Rect): boolean {
  return (
    first.left < second.left + second.width &&
    second.left < first.left + first.width &&
    first.top < second.top + second.height &&
    second.top < first.top + first.height
  );
}

/** Ulice posunutá vodorovně o `dx`, výřez podle nového místa. */
function shiftedBackground(scene: Rect, background: BackgroundPlacement, dx: number) {
  const x = background.x + dx;
  return {
    ...background,
    x,
    crop: { ...background.crop, left: (scene.left - x) / background.scale },
  };
}

/**
 * Ulice posunutá tak, aby kolečko značky zastávky nebylo pod plochami
 * `boxes` (čísla zastávky „−N“, „+N“ a zelené číslo nad autobusem, #205, #209):
 * značka se posune vlevo nebo vpravo od některé z nich (i do mezery mezi
 * nimi), kam je to nejblíž a kde ulice dál pokryje celou scénu. Když značka plochám nepřekáží, ulice zůstane.
 */
export function keepStopSignClear(
  stage: StageLayout,
  boxes: readonly Rect[],
  unit: number,
): StageLayout {
  const { scene, background } = stage;
  const gap = SIGN_CLEARANCE_CSS * unit;
  const sign = stopSignBox(background);
  const padded = {
    left: sign.left - gap,
    top: sign.top - gap,
    width: sign.width + 2 * gap,
    height: sign.height + 2 * gap,
  };
  const inRow = boxes.filter(
    (box) => box.top < padded.top + padded.height && padded.top < box.top + box.height,
  );
  if (!inRow.some((box) => overlapsRect(box, padded))) {
    return stage;
  }
  const minX = scene.left + scene.width - STREET_IMAGE.width * background.scale;
  const maxX = scene.left;
  // Značka se posune těsně vlevo nebo vpravo od některé plochy, i do mezery
  // mezi plochami (#206: odpověď vlevo a čísla nad dveřmi), kam je to nejblíž.
  const shifts = inRow
    .flatMap((box) => [
      box.left - gap - (sign.left + sign.width),
      box.left + box.width + gap - sign.left,
    ])
    .filter((dx) => background.x + dx >= minX && background.x + dx <= maxX)
    .filter((dx) => !inRow.some((box) => overlapsRect(box, { ...padded, left: padded.left + dx })))
    .sort((first, second) => Math.abs(first) - Math.abs(second));
  const dx = shifts[0];
  return dx === undefined
    ? stage
    : { ...stage, background: shiftedBackground(scene, background, dx) };
}
