/**
 * Jediné místo, kudy se hra z menu spouští (#67). Při každém spuštění
 * ověří, že je hra odemčená (#74); o odemčení rozhoduje sdílená logika
 * přístupu podle stavu ze zdroje předplatného. Zamčená hra se nespustí.
 * Když je hra zamčená, stažený soubor není vstup hry nebo spuštění selže,
 * vyhodí výjimku a menu nechá dítě v menu se zatřesením. Rozehranou hru
 * pozdější změna stavu neukončí, zamčení platí až od dalšího spuštění.
 * Název stránky a kolečko nastaví stránka menu podle logiky menu.
 * Hra dostane úložiště aktivního profilu (#71), jiné úložiště nemá,
 * a značku profilu (#87): jen barvu a první písmeno přezdívky. Záznamy her
 * (#125) dostane jen pro aktivní profil, bez jeho označení. Mapa postupu
 * (#193) je v úložišti aktivního profilu v oblasti `MAP_PROGRESS_AREA`,
 * jedna pro všechny hry, takže ji smazání profilu smaže s ostatními daty;
 * při prvním otevření se do ní převede mapa Počítání. Klíče za mapy (#139)
 * už nejsou (#212): starý záznam klíčů v profilu hra nečte.
 */

import { isGameUnlocked } from '../../shared/logic/gameAccess';
import type { SubscriptionSource } from '../../shared/logic/gameAccess';
import type { GameProfileMarker } from '../../shared/logic/gameHost';
import type { GameEntry } from '../../shared/logic/gameRegistry';
import type { KeyValueStorage } from '../../shared/storage/keyValueStorage';
import {
  LEGACY_MAP_GAME_ID,
  MAP_PROGRESS_AREA,
  openMapProgress,
} from '../../shared/storage/mapProgressStorage';
import type { GameRecords } from '../../shared/storage/profileRecords';
import { isGameModule, runGame } from '../../shared/ui/gameRunner';

export interface LaunchContext {
  /** Zavře menu, až hra naběhne. */
  readonly closeMenu: () => void;
  /** Dítě odešlo z hry domečkem a hra je zničená (#68): menu se znovu ukáže. */
  readonly returnToMenu: () => void;
  /** Zdroj stavu předplatného (#74); stav se čte při každém spuštění znovu. */
  readonly subscription: SubscriptionSource;
  /**
   * Úložiště hry pro aktivní profil v době spuštění (#71). Bez něj hra
   * ukládá jen do paměti.
   */
  readonly gameStorage?: ((gameId: string) => KeyValueStorage) | undefined;
  /** Značka aktivního profilu v době spuštění (#87). */
  readonly profileMarker?: (() => GameProfileMarker) | undefined;
  /** Záznamy hry pro aktivní profil v době spuštění (#125). */
  readonly gameRecords?: ((gameId: string) => GameRecords) | undefined;
}

export function launchGame(game: GameEntry, loaded: unknown, context: LaunchContext): void {
  if (!isGameUnlocked(game, context.subscription)) {
    throw new Error(`hra ${game.id} je zamčená`);
  }
  if (!isGameModule(loaded)) {
    throw new Error(`stažená hra ${game.id} nemá scény`);
  }
  runGame(loaded, {
    onLeft: context.returnToMenu,
    storage: context.gameStorage?.(game.id),
    profileMarker: context.profileMarker?.(),
    records: context.gameRecords?.(game.id),
    // Mapa profilu, ne hry (#193 AC1); dřívější mapa Počítání se převede jen jednou (AC3).
    mapProgress:
      context.gameStorage === undefined
        ? undefined
        : openMapProgress(
            context.gameStorage(MAP_PROGRESS_AREA),
            context.gameStorage(LEGACY_MAP_GAME_ID),
          ),
  });
  context.closeMenu();
}
