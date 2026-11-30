/**
 * Uložení nastavení Autobusu (#206) v úložišti hry aktivního profilu
 * (každý profil má své). Když prohlížeč úložiště nedovolí, hra jede
 * s výchozím nebo naposledy zvoleným nastavením v paměti a hráč nevidí
 * chybu.
 */

import {
  isValidSavedBusSettings,
  parseBusSettings,
  serializeBusSettings,
} from '../logic/busSettings';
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
 * Má profil uložené platné nastavení? Bez něj (i s poškozeným nebo
 * neúplným záznamem) jde o první spuštění a otevře se průvodce
 * nastavením (#207).
 */
export function hasSavedBusSettings(storage: KeyValueStorage | undefined): boolean {
  try {
    return isValidSavedBusSettings(storage?.getItem(BUS_SETTINGS_KEY));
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
