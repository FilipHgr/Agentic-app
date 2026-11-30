/**
 * Uložení nastavení Autobusu (#206) v úložišti hry aktivního profilu
 * (každý profil má své). Když prohlížeč úložiště nedovolí, hra jede
 * s výchozím nebo naposledy zvoleným nastavením v paměti a hráč nevidí
 * chybu.
 */

import { parseBusSettings, serializeBusSettings } from '../logic/busSettings';
import type { BusSettings } from '../logic/busSettings';
import type { KeyValueStorage } from '../../../shared/storage/keyValueStorage';

export const BUS_SETTINGS_KEY = 'bus.settings';

/** Načte nastavení; bez úložiště nebo při chybě výchozí. */
export function loadBusSettings(storage: KeyValueStorage | undefined): BusSettings {
  try {
    return parseBusSettings(storage?.getItem(BUS_SETTINGS_KEY));
  } catch {
    // Nečitelné úložiště je stejný případ jako prázdné.
    return parseBusSettings(null);
  }
}

/**
 * Má profil uložené nastavení? Bez něj jde o první spuštění (průvodce
 * nastavením #207 se podle toho může otevřít sám).
 */
export function hasSavedBusSettings(storage: KeyValueStorage | undefined): boolean {
  try {
    const saved = storage?.getItem(BUS_SETTINGS_KEY);
    return typeof saved === 'string' && saved !== '';
  } catch {
    // Nečitelné úložiště je stejný případ jako prázdné.
    return false;
  }
}

/** Uloží nastavení. Když to nejde, platí aspoň do zavření hry. */
export function saveBusSettings(storage: KeyValueStorage | undefined, settings: BusSettings): void {
  try {
    storage?.setItem(BUS_SETTINGS_KEY, serializeBusSettings(settings));
  } catch {
    // Plné nebo zakázané úložiště: hra pokračuje s nastavením v paměti.
    return;
  }
}
