/// <reference types="vite/client" />
/**
 * Údaje o hře Křížovka (#220) pro menu: id, kategorie Písmena (vedle
 * Písmenek), symbol dlaždice (znaky bez emoji varianty), přístup zdarma
 * (bez zámků, #212) a název hry z textů jazyků. Menu je zná bez stažení
 * hry, proto tu nic jiného (scény, logika, Phaser, obrázky slov) být nesmí.
 *
 * Obrázek dlaždice `tile.webp` se importuje jako adresa, menu ho načte
 * samo; bez dotazu (`?raw` a podobně), to hlídá test hranic.
 */

import type { GameMeta } from '../../shared/logic/gameRegistry';
import cs from './texts/cs';
import en from './texts/en';
import tile from './tile.webp';

export const CROSSWORD_META: GameMeta = {
  id: 'crossword',
  categoryId: 'letters',
  symbol: 'A☐☐',
  access: 'free',
  titles: { cs: cs.title, en: en.title },
  tile,
};
