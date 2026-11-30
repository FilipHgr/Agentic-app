import Phaser from 'phaser';

import { PAGE_BACKGROUND, colorNumber, FONT_FAMILY } from '../../../shared/logic/theme';
import type { Passenger, Seats, StopPlan } from '../logic/busPassengers';
import { takenSeats } from '../logic/busPassengers';
import {
  BUS_IMAGE,
  DOUBLE_DECK,
  PASSENGER_IMAGES,
  busImageHeight,
  standingHeightOf,
} from '../logic/busStage';
import type { Point, Rect, StageLayout } from '../logic/busStage';
import {
  ARRIVE_MS,
  DEPART_MS,
  DOOR_MS,
  GET_OFF_HOP_MS,
  GET_OFF_PAUSE_MS,
  GET_OFF_WALK_MS,
  GET_ON_REACH_DOOR_MS,
  SEAT_FADE_MS,
  stopTimeline,
} from '../logic/busTimeline';
import type { StopTimeline } from '../logic/busTimeline';
import { BADGE_STYLE, PASSENGER_VARIANT_TINTS, STAGE_STYLE } from '../logic/theme';
import {
  BUS_TEXTURE,
  BUS_WHOLE_FRAME,
  DOOR_LEFT_FRAME,
  DOOR_RIGHT_FRAME,
  STREET_TEXTURE,
  passengerTexture,
} from './busTextures';

/** Jak dlouho se nový čekající objeví na zastávce. */
const APPEAR_MS = 250;
/** Jedno pohoupnutí při chůzi (nahoru a zpět). */
const STEP_MS = 170;
/** Sedící se pohupují pomalu, každý jinak rychle (ms jednoho pohybu). */
const IDLE_BOB_MIN_MS = 900;
const IDLE_BOB_SPREAD_MS = 500;
/** Výška pohoupnutí jako díl výšky postavy. */
const IDLE_BOB_SHARE = 0.012;
const WALK_BOB_SHARE = 0.03;
/** Vystupující v okně poskočí o tento díl výšky okna. */
const HOP_SHARE = 0.22;
/** Kolik oken má jedno patro patrového autobusu (nejdřív horní, pak dolní patro). */
const WINDOWS_PER_DECK = 5;
/** Po kolika ms se v nápovědě rozsvítí další cestující. */
export const HINT_STEP_MS = 450;
/** Číslo v odznaku jako díl jeho průměru. */
const BADGE_DIGIT_SHARE = 0.6;
/** Zaoblení okna řidiče jako díl jeho šířky. */
const DRIVER_CORNER_SHARE = 0.1;

/** Co scéna s autobusem potřebuje od hry. */
export interface BusStageHooks {
  /** Dveře se otevřely. */
  onDoorOpened(): void;
  /** V nápovědě se rozsvítil další cestující. */
  onHintStep(): void;
}

/**
 * Scéna s autobusem (#202): ulice se zastávkou, autobus s cestujícími
 * v oknech, dveře, čekající a chodící lidé. Všechno se jen jednou vytvoří
 * a pak hýbe tweeny (žádné překreslování každý snímek), aby animace běžela
 * plynule 60 snímků/s. Autobus je kontejner: interiér, sedící cestující,
 * obrázek autobusu, ztmavené okno řidiče, otvor dveří a křídla dveří,
 * odznaky nápovědy. Lidé venku jsou před autobusem.
 *
 * Patrový autobus (do 20, #206) má nad dolním patrem (obrázek autobusu
 * bez střechy) horní patro z horní části téhož obrázku; v něm jsou dveře
 * zakryté žlutou a okno nad řidičem tmavou plochou. Cestujícím v horním
 * patře se obrázek ořízne kousek pod oknem, aby jejich nohy nebyly vidět
 * v oknech dolního patra.
 *
 * Místo masky (stencil každý snímek) je nad scénou jednou nakreslený rám
 * v barvě stránky: zaoblené rohy a pruhy vlevo a vpravo od scény, za
 * kterými autobus zajede při příjezdu a odjezdu. Číselník a symboly nad
 * autobusem se kreslí až po scéně, takže jsou nad rámem.
 */
export class BusStageView {
  private readonly root: Phaser.GameObjects.Container;
  private readonly bus: Phaser.GameObjects.Container;
  private readonly seatLayer: Phaser.GameObjects.Container;
  private readonly badgeLayer: Phaser.GameObjects.Container;
  private readonly outside: Phaser.GameObjects.Container;
  private readonly doorway: Phaser.GameObjects.Graphics;
  private readonly doorLeft: Phaser.GameObjects.Image;
  private readonly doorRight: Phaser.GameObjects.Image;
  /** Sedící cestující podle místa. */
  private seatImages: (Phaser.GameObjects.Image | null)[] = [];
  /** Čekající na zastávce v pořadí nastupování. */
  private waitingImages: Phaser.GameObjects.Image[] = [];
  private timers: Phaser.Time.TimerEvent[] = [];
  private readonly busScale: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layout: StageLayout,
    private readonly unit: number,
    private readonly hooks: BusStageHooks,
  ) {
    this.busScale = layout.bus.height / busImageHeight(layout.decks);
    this.root = scene.add.container(0, 0);

    const background = scene.add
      .image(layout.background.x, layout.background.y, STREET_TEXTURE)
      .setOrigin(0, 0)
      .setScale(layout.background.scale);
    const crop = layout.background.crop;
    background.setCrop(crop.left, crop.top, crop.width, crop.height);

    const curb = scene.add
      .graphics()
      .fillStyle(colorNumber(STAGE_STYLE.curb), 1)
      .fillRect(layout.curb.left, layout.curb.top, layout.curb.width, layout.curb.height)
      .fillStyle(colorNumber(STAGE_STYLE.curbEdge), 1)
      .fillRect(layout.curb.left, layout.curb.top, layout.curb.width, 3 * unit);

    this.seatLayer = scene.add.container(0, 0);
    const interior = scene.add.graphics().fillStyle(colorNumber(STAGE_STYLE.interior), 1);
    for (const window of layout.windows) {
      interior.fillRect(window.left, window.top, window.width, window.height);
    }
    const busImage = scene.add
      .image(0, layout.deckShift, BUS_TEXTURE, BUS_WHOLE_FRAME)
      .setOrigin(0, 0)
      .setScale(this.busScale);
    const upperDeck = this.createUpperDeck(busImage);
    const driver = layout.driverWindow;
    const driverShade = scene.add
      .graphics()
      .fillStyle(colorNumber(STAGE_STYLE.driverShade), STAGE_STYLE.driverShadeAlpha)
      .fillRoundedRect(
        driver.left,
        driver.top,
        driver.width,
        driver.height,
        driver.width * DRIVER_CORNER_SHARE,
      );
    const door = layout.door;
    this.doorway = scene.add
      .graphics()
      .fillStyle(colorNumber(STAGE_STYLE.doorway), 1)
      .fillRect(door.left, door.top, door.width, door.height)
      .setAlpha(0);
    const [leftClosed, rightClosed] = layout.doorPanels.closed;
    this.doorLeft = scene.add
      .image(leftClosed.left, leftClosed.top, BUS_TEXTURE, DOOR_LEFT_FRAME)
      .setOrigin(0, 0);
    // Pravé křídlo se skládá k pravému kraji dveří.
    this.doorRight = scene.add
      .image(rightClosed.left + rightClosed.width, rightClosed.top, BUS_TEXTURE, DOOR_RIGHT_FRAME)
      .setOrigin(1, 0);
    this.badgeLayer = scene.add.container(0, 0);
    this.bus = scene.add.container(layout.bus.left, layout.bus.top, [
      interior,
      this.seatLayer,
      busImage,
      ...upperDeck,
      driverShade,
      this.doorway,
      this.doorLeft,
      this.doorRight,
      this.badgeLayer,
    ]);
    this.outside = scene.add.container(0, 0);
    this.root.add([background, curb, this.bus, this.outside, this.createFrame()]);
    this.closeDoorNow();
  }

  destroy(): void {
    this.clearTimers();
    this.scene.tweens.killTweensOf(this.allMoving());
    this.root.destroy(true);
  }

  setVisible(visible: boolean): void {
    this.root.setVisible(visible);
  }

  /**
   * Autobus stojí na zastávce se zavřenými dveřmi a cestujícími `seats`
   * (po otočení zařízení nebo když scéna vzniká uprostřed kola).
   */
  showParked(seats: Seats): void {
    this.reset(seats);
    this.bus.x = this.layout.bus.left;
  }

  /** Autobus je pryč (odjel); po otočení během odjezdu. */
  showGone(seats: Seats): void {
    this.reset(seats);
    this.bus.x = this.layout.departToLeft;
  }

  /**
   * Celá zastávka podle plánu: autobus přijede zleva s cestujícími,
   * otevřou se dveře, vystupující poskočí v okně, vystoupí, postojí
   * a odejdou doprava, čekající nastoupí a dveře se zavřou. Časy jsou
   * stejné jako v sezení (`busTimeline.ts`).
   */
  playStop(plan: StopPlan): void {
    this.reset(plan.arriving);
    const timeline = stopTimeline({
      before: takenSeats(plan.arriving).length,
      off: plan.gettingOff.length,
      on: plan.gettingOn.length,
    });
    this.showWaiting(plan.gettingOn.map((boarder) => boarder.passenger));
    this.bus.x = this.layout.arriveFromLeft;
    this.scene.tweens.add({
      targets: this.bus,
      x: this.layout.bus.left,
      duration: ARRIVE_MS,
      ease: 'Cubic.easeOut',
    });
    this.later(timeline.doorOpensMs, () => {
      this.moveDoor(true);
      this.hooks.onDoorOpened();
    });
    this.scheduleGettingOff(plan, timeline);
    this.scheduleGettingOn(plan, timeline);
    this.later(timeline.doorClosesMs, () => this.moveDoor(false));
  }

  /** Autobus odjede doprava s cestujícími. */
  depart(): void {
    this.clearTimers();
    this.hideHint();
    this.scene.tweens.add({
      targets: this.bus,
      x: this.layout.departToLeft,
      duration: DEPART_MS,
      ease: 'Cubic.easeIn',
    });
  }

  /**
   * Nápověda (#202 AC3): cestující v autobuse se zleva jeden po druhém
   * rozsvítí s čísly 1, 2, 3… S `animate` postupně, jinak hned (po otočení).
   */
  showHint(animate: boolean): void {
    this.hideHint();
    const seated = this.seatImages.flatMap((image, seat) => (image === null ? [] : [seat]));
    seated.forEach((seat, index) => {
      const show = (): void => {
        this.addBadge(seat, index + 1, animate);
        if (animate) {
          this.hooks.onHintStep();
        }
      };
      if (animate) {
        this.later(index * HINT_STEP_MS, show);
      } else {
        show();
      }
    });
  }

  hideHint(): void {
    this.badgeLayer.each((badge: Phaser.GameObjects.GameObject) => {
      this.scene.tweens.killTweensOf(badge);
    });
    this.badgeLayer.removeAll(true);
  }

  // -------------------------------------------------------------------------

  /**
   * Horní patro patrového autobusu (#206): horní část obrázku autobusu
   * nad dolním patrem, dveře a okno nad řidičem zakryté. Dolní patro se
   * ořízne o střechu. U malého autobusu nic.
   */
  private createUpperDeck(lowerDeck: Phaser.GameObjects.Image): Phaser.GameObjects.GameObject[] {
    const covers = this.layout.upperDeckCovers;
    if (covers === null) {
      return [];
    }
    const { upperCropBottom, lowerCropTop } = DOUBLE_DECK;
    lowerDeck.setCrop(0, lowerCropTop, BUS_IMAGE.width, BUS_IMAGE.height - lowerCropTop);
    const upper = this.scene.add
      .image(0, 0, BUS_TEXTURE, BUS_WHOLE_FRAME)
      .setOrigin(0, 0)
      .setScale(this.busScale)
      .setCrop(0, 0, BUS_IMAGE.width, upperCropBottom);
    const { door, driver } = covers;
    const corner = driver.width * DRIVER_CORNER_SHARE;
    const cover = this.scene.add
      .graphics()
      .fillStyle(colorNumber(STAGE_STYLE.bodyYellow), 1)
      .fillRect(door.left, door.top, door.width, door.height)
      .fillStyle(colorNumber(STAGE_STYLE.driverShade), 1)
      .fillRoundedRect(driver.left, driver.top, driver.width, driver.height, {
        tl: corner,
        tr: corner,
        bl: 0,
        br: 0,
      });
    return [upper, cover];
  }

  /**
   * Rám v barvě stránky kolem scény: zaoblené rohy a pruhy vlevo a vpravo,
   * široké jako autobus, aby přijíždějící a odjíždějící autobus nebyl vidět
   * mimo scénu. Kreslí se jednou.
   */
  private createFrame(): Phaser.GameObjects.Graphics {
    const { scene: rect, bus } = this.layout;
    const radius = STAGE_STYLE.cornerRadius * this.unit;
    const right = rect.left + rect.width;
    const bottom = rect.top + rect.height;
    const strip = bus.width + this.layout.standingWidth;
    const frame = this.scene.add.graphics().fillStyle(colorNumber(PAGE_BACKGROUND), 1);
    frame.fillRect(rect.left - strip, rect.top, strip, rect.height);
    frame.fillRect(right, rect.top, strip, rect.height);
    const corners: Array<{ x: number; y: number; cx: number; cy: number; start: number }> = [
      { x: rect.left, y: rect.top, cx: rect.left + radius, cy: rect.top + radius, start: 180 },
      { x: right, y: rect.top, cx: right - radius, cy: rect.top + radius, start: 270 },
      { x: right, y: bottom, cx: right - radius, cy: bottom - radius, start: 0 },
      { x: rect.left, y: bottom, cx: rect.left + radius, cy: bottom - radius, start: 90 },
    ];
    for (const corner of corners) {
      frame.beginPath();
      frame.moveTo(corner.x, corner.y);
      frame.arc(
        corner.cx,
        corner.cy,
        radius,
        Phaser.Math.DegToRad(corner.start),
        Phaser.Math.DegToRad(corner.start + 90),
      );
      frame.closePath();
      frame.fillPath();
    }
    return frame;
  }

  private allMoving(): Phaser.GameObjects.GameObject[] {
    return [
      this.bus,
      this.doorLeft,
      this.doorRight,
      this.doorway,
      ...this.seatLayer.list,
      ...this.outside.list,
      ...this.badgeLayer.list,
    ];
  }

  /** Zastaví všechno rozběhnuté a posadí cestující `seats`, dveře zavřené. */
  private reset(seats: Seats): void {
    this.clearTimers();
    this.scene.tweens.killTweensOf(this.allMoving());
    this.hideHint();
    this.seatLayer.removeAll(true);
    this.outside.removeAll(true);
    this.waitingImages = [];
    this.seatImages = seats.map((passenger, seat) =>
      passenger === null ? null : this.seatPassenger(seat, passenger),
    );
    this.closeDoorNow();
  }

  private later(ms: number, callback: () => void): void {
    this.timers.push(this.scene.time.delayedCall(ms, callback));
  }

  private clearTimers(): void {
    for (const timer of this.timers) {
      timer.remove(false);
    }
    this.timers = [];
  }

  /** Obrázek cestujícího v jeho obměně (přebarvení). */
  private passengerImage(passenger: Passenger, x: number, y: number): Phaser.GameObjects.Image {
    const image = this.scene.add.image(x, y, passengerTexture(passenger.kind));
    const tint = PASSENGER_VARIANT_TINTS[passenger.variant] ?? null;
    if (tint !== null) {
      image.setTint(colorNumber(tint));
    }
    return image;
  }

  /** Stojící cestující s nohama v `feet`; děti jsou menší než dospělí. */
  private standing(passenger: Passenger, feet: Point): Phaser.GameObjects.Image {
    const height = standingHeightOf(this.layout, passenger.kind);
    return this.passengerImage(passenger, feet.x, feet.y)
      .setOrigin(0.5, 1)
      .setScale(height / PASSENGER_IMAGES[passenger.kind].height);
  }

  /** Cestující na místě `seat`: hlava u horního okraje okna, nohy schová karoserie. */
  private seatPassenger(seat: number, passenger: Passenger): Phaser.GameObjects.Image {
    const point = this.layout.seats[seat] ?? { x: 0, y: 0 };
    const scale = this.layout.seatedHeight / PASSENGER_IMAGES[passenger.kind].height;
    const image = this.passengerImage(passenger, point.x, point.y)
      .setOrigin(0.5, 0)
      .setScale(scale);
    const window = this.layout.windows[Math.floor(seat / 2)];
    if (this.layout.decks === 2 && seat < 2 * WINDOWS_PER_DECK && window) {
      // Horní patro: nohy by byly vidět v oknech dolního patra. Ořízne se
      // pod oknem i s poskočením, zbytek schová karoserie mezi patry.
      const visible = window.top + window.height * (1 + HOP_SHARE) - point.y;
      image.setCrop(0, 0, image.frame.width, visible / scale);
    }
    this.seatLayer.add(image);
    this.idleBob(image, this.layout.seatedHeight, seat);
    return image;
  }

  /** Sedící se jemně pohupuje, každý svým tempem. */
  private idleBob(image: Phaser.GameObjects.Image, height: number, seed: number): void {
    this.scene.tweens.add({
      targets: image,
      y: image.y - height * IDLE_BOB_SHARE,
      duration: IDLE_BOB_MIN_MS + ((seed * 137) % IDLE_BOB_SPREAD_MS),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Čekající stojí na zastávce dřív, než autobus otevře dveře. */
  private showWaiting(passengers: readonly Passenger[]): void {
    this.waitingImages = passengers.map((passenger, index) => {
      const spot = this.layout.waiting[index] ?? this.layout.doorFeet;
      const image = this.standing(passenger, spot).setAlpha(0);
      this.outside.add(image);
      this.scene.tweens.add({ targets: image, alpha: 1, duration: APPEAR_MS });
      return image;
    });
  }

  private closeDoorNow(): void {
    const [left, right] = this.layout.doorPanels.closed;
    this.placePanel(this.doorLeft, left, left.left);
    this.placePanel(this.doorRight, right, right.left + right.width);
    this.doorway.setAlpha(0);
  }

  /** Křídlo dveří v obdélníku `rect` (šířka přes `scaleX`), ukotvené v `x`. */
  private placePanel(panel: Phaser.GameObjects.Image, rect: Rect, x: number): void {
    panel.x = x;
    panel.y = rect.top;
    panel.setScale(rect.width / panel.frame.width, rect.height / panel.frame.height);
  }

  /**
   * Křídla dveří se složí do úzkých pruhů v mezeře u sousedních oken (nebo
   * se zase roztáhnou) a otvor ztmavne. Žádné okno nezakryjí.
   */
  private moveDoor(open: boolean): void {
    const panels = open ? this.layout.doorPanels.open : this.layout.doorPanels.closed;
    const [left, right] = panels;
    this.scene.tweens.add({
      targets: this.doorLeft,
      x: left.left,
      scaleX: left.width / this.doorLeft.frame.width,
      duration: DOOR_MS,
      ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({
      targets: this.doorRight,
      x: right.left + right.width,
      scaleX: right.width / this.doorRight.frame.width,
      duration: DOOR_MS,
      ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({ targets: this.doorway, alpha: open ? 1 : 0, duration: DOOR_MS });
  }

  /**
   * Kdo vystupuje: poskočí v okně, zmizí z něj, objeví se ve dveřích,
   * chvíli postojí na chodníku a odejde doprava.
   */
  private scheduleGettingOff(plan: StopPlan, timeline: StopTimeline): void {
    plan.gettingOff.forEach((seat, index) => {
      const start = timeline.getOffMs[index] ?? 0;
      this.later(start, () => this.hopInWindow(seat));
      this.later(start + GET_OFF_HOP_MS, () => {
        const passenger = plan.arriving[seat];
        const image = this.seatImages[seat];
        this.seatImages[seat] = null;
        if (image) {
          this.fadeOutAndDestroy(image);
        }
        if (passenger) {
          this.walkAway(passenger);
        }
      });
    });
  }

  private hopInWindow(seat: number): void {
    const image = this.seatImages[seat];
    const window = this.layout.windows[Math.floor(seat / 2)];
    if (!image || !window) {
      return;
    }
    this.scene.tweens.add({
      targets: image,
      y: image.y - window.height * HOP_SHARE,
      duration: GET_OFF_HOP_MS / 2,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  /** Kdo nastupuje: dojde od zastávky ke dveřím, zmizí v nich a objeví se v okně. */
  private scheduleGettingOn(plan: StopPlan, timeline: StopTimeline): void {
    plan.gettingOn.forEach((boarder, index) => {
      this.later(timeline.getOnMs[index] ?? 0, () => {
        const walker = this.waitingImages[index];
        if (walker) {
          this.walkIn(walker, boarder.seat, boarder.passenger);
        }
      });
    });
  }

  private fadeOutAndDestroy(image: Phaser.GameObjects.Image): void {
    this.scene.tweens.killTweensOf(image);
    this.scene.tweens.add({
      targets: image,
      alpha: 0,
      duration: SEAT_FADE_MS,
      onComplete: () => image.destroy(),
    });
  }

  private walkAway(passenger: Passenger): void {
    const { doorFeet, walkAwayFeet } = this.layout;
    const walker = this.standing(passenger, doorFeet).setAlpha(0);
    this.outside.add(walker);
    this.scene.tweens.add({ targets: walker, alpha: 1, duration: SEAT_FADE_MS });
    const walkMs = GET_OFF_WALK_MS - GET_OFF_HOP_MS - GET_OFF_PAUSE_MS;
    this.later(GET_OFF_PAUSE_MS, () =>
      this.walkTo(walker, walkAwayFeet.x, walkMs, () => walker.destroy()),
    );
  }

  private walkIn(walker: Phaser.GameObjects.Image, seat: number, passenger: Passenger): void {
    const { doorFeet } = this.layout;
    // Ke dveřím dojde přesně, když zazní tón nastupujícího (#205, #209).
    this.walkTo(walker, doorFeet.x, GET_ON_REACH_DOOR_MS, () => {
      this.fadeOutAndDestroy(walker);
      const image = this.seatPassenger(seat, passenger).setAlpha(0);
      this.seatImages[seat] = image;
      this.scene.tweens.add({ targets: image, alpha: 1, duration: SEAT_FADE_MS });
    });
  }

  /** Chůze vodorovně do `x` za `ms` s pohupováním. */
  private walkTo(
    walker: Phaser.GameObjects.Image,
    x: number,
    ms: number,
    onArrived: () => void,
  ): void {
    const bob = this.layout.standingHeight * WALK_BOB_SHARE;
    this.scene.tweens.add({
      targets: walker,
      y: walker.y - bob,
      duration: STEP_MS,
      yoyo: true,
      repeat: Math.max(0, Math.round(ms / (2 * STEP_MS)) - 1),
      ease: 'Sine.easeInOut',
    });
    // Při chůzi doleva se postava otočí čelem ke směru chůze.
    walker.setFlipX(x < walker.x);
    this.scene.tweens.add({
      targets: walker,
      x,
      duration: ms,
      ease: 'Linear',
      onComplete: onArrived,
    });
  }

  private addBadge(seat: number, number: number, animate: boolean): void {
    const point = this.layout.badges[seat];
    if (!point) {
      return;
    }
    const size = this.layout.badgeSize;
    const circle = this.scene.add
      .graphics()
      .fillStyle(colorNumber(BADGE_STYLE.border), 1)
      .fillCircle(0, 0, size / 2)
      .fillStyle(colorNumber(BADGE_STYLE.fill), 1)
      .fillCircle(0, 0, size / 2 - 2 * this.unit);
    const label = this.scene.add
      .text(0, 0, String(number), {
        fontFamily: FONT_FAMILY,
        fontSize: `${Math.round(size * BADGE_DIGIT_SHARE)}px`,
        fontStyle: BADGE_STYLE.fontWeight,
        color: BADGE_STYLE.digit,
      })
      .setOrigin(0.5);
    const badge = this.scene.add.container(point.x, point.y, [circle, label]);
    this.badgeLayer.add(badge);
    if (animate) {
      badge.setScale(0.3);
      this.scene.tweens.add({ targets: badge, scale: 1, duration: 220, ease: 'Back.easeOut' });
    }
  }
}
