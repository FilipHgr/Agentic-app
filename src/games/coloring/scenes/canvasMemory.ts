/**
 * Uvolnění paměti plátna (#211), bez Phaseru, aby ho šlo použít i při
 * přípravě obrysů. Safari na iPadu má na všechna plátna stránky dohromady
 * pevný limit paměti; plátno, na které nic neukazuje, uvolní až někdy
 * později, plátno zmenšené na 0 × 0 paměť vrátí hned.
 */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
