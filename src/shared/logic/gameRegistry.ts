/**
 * Registr her (#67): tvar záznamu hry, seznam kategorií v pevném pořadí
 * a vyhledání hry podle id. Samotný seznam her leží vedle vstupu stránky
 * (`src/gameList.ts`), protože sdílená část nesmí importovat hry.
 * Čistý TypeScript bez Phaseru.
 */

import type { Language } from '../texts/languages';
import type { GameAccess } from './gameAccess';
import type { GameOverviewSpec } from './overviewProblems';

/**
 * Kategorie her v menu. Id je stálé, název se bere z textů menu podle klíče.
 * Symbol (#95) ukazuje výběr kategorie na telefonu na výšku; není to text
 * jazyka, každá kategorie má jiný a bez barevné emoji podoby.
 */
export interface GameCategory {
  readonly id: string;
  readonly titleKey: string;
  readonly symbol: string;
}

/**
 * Kategorie v pořadí, v jakém je menu ukáže. Menu ukáže jen ty, ve kterých
 * je aspoň jedna hra. Nová kategorie potřebuje název v textech menu
 * (`src/menu/texts/<jazyk>.ts`) a vlastní symbol (#95).
 */
export const GAME_CATEGORIES: readonly GameCategory[] = [
  // #199: jen dvě kategorie, Matematika (Počítání, Znaménka) a Tvoření (Omalovánky).
  { id: 'math', titleKey: 'categories.math.title', symbol: '+ −' },
  { id: 'create', titleKey: 'categories.create.title', symbol: '✎' },
  // #214: třetí kategorie Písmena (Písmenka).
  { id: 'letters', titleKey: 'categories.letters.title', symbol: 'A B' },
];

/**
 * Údaje o hře pro menu ze souboru `src/games/<hra>/meta.ts`: menu je zná
 * dřív, než se hra stáhne.
 */
export interface GameMeta {
  /** Malá písmena bez diakritiky, stejné jako složka hry. */
  readonly id: string;
  readonly categoryId: string;
  /** Symbol na dlaždici (třeba „2+3“); není to text jazyka. */
  readonly symbol: string;
  /** Zdarma, nebo v předplatném (#74). O odemčení rozhoduje `gameAccess.ts`. */
  readonly access: GameAccess;
  /** Název hry v každém jazyce, z textů hry. */
  readonly titles: Readonly<Record<Language, string>>;
  /**
   * Adresa obrázku dlaždice (#122) z importu `./tile.webp` v `meta.ts`:
   * `data:` adresa, nebo soubor na stejné stránce (rozhodne Vite).
   */
  readonly tile: string;
  /**
   * Přehled pro rodiče v menu (#192): jaké příklady hra zapisuje a co
   * ukáže stránka Chyby. Menu podle toho čte záznamy hry bez jejího kódu.
   * Hra bez přehledu (Omalovánky) ho nemá.
   */
  readonly overview?: GameOverviewSpec;
}

/** Záznam hry v registru. */
export interface GameEntry {
  readonly id: string;
  /** Klíč názvu hry v textech (`games.<id>.title`). */
  readonly titleKey: string;
  readonly categoryId: string;
  readonly symbol: string;
  /** Zdarma, nebo v předplatném (#74). */
  readonly access: GameAccess;
  /**
   * Adresa obrázku dlaždice (#122). Bez ní (zkušební seznamy her) ukáže
   * dlaždice symbol.
   */
  readonly tile?: string;
  /** Přehled pro rodiče v menu (#192) z `meta.ts`; hra bez něj v přehledu není. */
  readonly overview?: GameOverviewSpec;
  /** Stáhne hru (vstup `src/games/<hra>/index.ts`). */
  readonly load: () => Promise<unknown>;
}

/** Klíč názvu hry v textech. */
export function gameTitleKey(gameId: string): string {
  return `games.${gameId}.title`;
}

/** Záznam registru z údajů hry a funkce, která ji stáhne. */
export function gameEntry(meta: GameMeta, load: () => Promise<unknown>): GameEntry {
  return {
    id: meta.id,
    titleKey: gameTitleKey(meta.id),
    categoryId: meta.categoryId,
    symbol: meta.symbol,
    access: meta.access,
    tile: meta.tile,
    ...(meta.overview === undefined ? {} : { overview: meta.overview }),
    load,
  };
}

/** Hra podle přesného id; neznámé, prázdné i chybějící id nic nenajde. */
export function findGame(
  games: readonly GameEntry[],
  id: string | null | undefined,
): GameEntry | undefined {
  if (typeof id !== 'string' || id === '') {
    return undefined;
  }
  return games.find((game) => game.id === id);
}
