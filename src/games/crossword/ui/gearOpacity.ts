/**
 * Ztlumení kolečka stránky při otevřeném nastavení (#228, jako #45
 * v Počítání). Kolečko je prvek stránky mimo plátno hry.
 */

/** Kolečko je při otevřeném nastavení ztlumené. */
const GEAR_OPACITY = { open: 0.3, closed: 1, transitionMs: 150 } as const;

export function dimSettingsGear(open: boolean): void {
  const button = document.getElementById('settings-button');
  if (!button) {
    return;
  }
  button.style.transition = `opacity ${GEAR_OPACITY.transitionMs}ms ease`;
  button.style.opacity = String(open ? GEAR_OPACITY.open : GEAR_OPACITY.closed);
}
