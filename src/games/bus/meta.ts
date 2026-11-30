/// <reference types="vite/client" />
/**
 * Údaje o hře Autobus (#202) pro menu: id, kategorie Matematika (#199),
 * symbol dlaždice (znaky bez emoji varianty), přístup zdarma a název hry
 * z textů jazyků. Menu je zná bez stažení hry, proto tu nic jiného (scény,
 * logika, Phaser) být nesmí.
 *
 * Přehled pro rodiče (#192) je jen popis záznamů jako data, menu podle
 * něj čte záznamy Autobusu bez kódu hry: příklady „5 − 2“, „3 + 2“
 * a „5 − 2 + 1“ do 10, podle nastavení do 20 (#206), a nápověda
 * (očíslování cestujících po 2. chybě).
 *
 * Obrázek dlaždice `tile.webp` se importuje jako adresa, menu ho načte
 * samo; bez dotazu (`?raw` a podobně), to hlídá test hranic.
 */

import type { GameMeta } from '../../shared/logic/gameRegistry';
import type { GameOverviewSpec } from '../../shared/logic/overviewProblems';
import cs from './texts/cs';
import en from './texts/en';
import tile from './tile.webp';

/** Přehled pro rodiče v menu (#192): co hra zapisuje; hra ho používá i sama při zápisu. */
export const BUS_OVERVIEW: GameOverviewSpec = {
  // Autobus má 10 míst, podle nastavení 20 (#202 AC4, #206 AC5).
  maxNumber: 20,
  problemForms: ['equation', 'twoSteps'],
  operations: [],
  hints: true,
};

export const BUS_META: GameMeta = {
  id: 'bus',
  categoryId: 'math',
  symbol: '5−2+1',
  access: 'free',
  titles: { cs: cs.title, en: en.title },
  tile,
  overview: BUS_OVERVIEW,
};
