/// <reference types="vite/client" />
/**
 * Údaje o hře Písmenka (#214) pro menu: id, kategorie Písmena, symbol
 * dlaždice (znaky bez emoji varianty), přístup zdarma (bez zámků, #212)
 * a název hry z textů jazyků. Menu je zná bez stažení hry, proto tu nic
 * jiného (scény, logika, Phaser) být nesmí. Přehled pro rodiče hra zatím
 * nemá (mimo rozsah #214).
 *
 * Obrázek dlaždice `tile.webp` se importuje jako adresa, menu ho načte
 * samo; bez dotazu (`?raw` a podobně), to hlídá test hranic.
 */

import type { GameMeta } from '../../shared/logic/gameRegistry';
import cs from './texts/cs';
import en from './texts/en';
import tile from './tile.webp';

export const LETTERS_META: GameMeta = {
  id: 'letters',
  categoryId: 'letters',
  symbol: 'A B C',
  access: 'free',
  titles: { cs: cs.title, en: en.title },
  tile,
};
