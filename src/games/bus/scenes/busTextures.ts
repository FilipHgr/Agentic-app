import type Phaser from 'phaser';

import { BUS_DOOR } from '../logic/busStage';
import { PASSENGER_KINDS } from '../logic/busPassengers';
import type { PassengerKind } from '../logic/busPassengers';
import busUrl from '../images/bus.webp';
import streetUrl from '../images/street.webp';
import girlUrl from '../images/girl.webp';
import boyUrl from '../images/boy.webp';
import grandmaUrl from '../images/grandma.webp';
import dadUrl from '../images/dad.webp';
import mumUrl from '../images/mum.webp';
import teenUrl from '../images/teen.webp';

/**
 * Obrázky Autobusu (#202 AC6): ulice se zastávkou, autobus a šest
 * cestujících. Jsou ve vstupu hry, takže se stáhnou až po otevření hry
 * (ťuknutí na dlaždici v menu) a načte je `preload` scény.
 */

export const STREET_TEXTURE = 'bus-street';
export const BUS_TEXTURE = 'bus-bus';
/**
 * Celý obrázek autobusu. Phaser po přidání výřezu bere jako výchozí první
 * výřez, proto se celý obrázek musí žádat výslovně.
 */
export const BUS_WHOLE_FRAME = '__BASE';
/** Výřezy obou křídel dveří z obrázku autobusu (posouvají se při otevření). */
export const DOOR_LEFT_FRAME = 'door-left';
export const DOOR_RIGHT_FRAME = 'door-right';

const PASSENGER_URLS: Readonly<Record<PassengerKind, string>> = {
  girl: girlUrl,
  boy: boyUrl,
  grandma: grandmaUrl,
  dad: dadUrl,
  mum: mumUrl,
  teen: teenUrl,
};

export function passengerTexture(kind: PassengerKind): string {
  return `bus-passenger-${kind}`;
}

/** Stáhne obrázky hry (v `preload` scény). */
export function loadBusTextures(scene: Phaser.Scene): void {
  scene.load.image(STREET_TEXTURE, streetUrl);
  scene.load.image(BUS_TEXTURE, busUrl);
  for (const kind of PASSENGER_KINDS) {
    scene.load.image(passengerTexture(kind), PASSENGER_URLS[kind]);
  }
}

/** Přidá výřezy křídel dveří do textury autobusu (jednou po stažení). */
export function addDoorFrames(scene: Phaser.Scene): void {
  const texture = scene.textures.get(BUS_TEXTURE);
  const half = BUS_DOOR.width / 2;
  if (!texture.has(DOOR_LEFT_FRAME)) {
    texture.add(DOOR_LEFT_FRAME, 0, BUS_DOOR.left, BUS_DOOR.top, half, BUS_DOOR.height);
  }
  if (!texture.has(DOOR_RIGHT_FRAME)) {
    texture.add(DOOR_RIGHT_FRAME, 0, BUS_DOOR.left + half, BUS_DOOR.top, half, BUS_DOOR.height);
  }
}
