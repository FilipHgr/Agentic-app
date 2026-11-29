/**
 * Časovač skutečného času (#203), čistý TypeScript bez Phaseru. Běží i tehdy,
 * když herní smyčka stojí nebo jde pomalu (Safari na iPadu), proto ho
 * používají pojistky, které nesmí čekat na animace.
 */

/** Zavolá `run` po `ms` skutečného času; vrátí zrušení. */
export function afterRealTime(ms: number, run: () => void): () => void {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}
