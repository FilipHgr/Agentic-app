/**
 * Dokončení odemčení omalovánky klíčem (#203, Safari), čistá logika bez
 * Phaseru. Když výběr vrátí `unlocked`, klíč je už utracený a uložený
 * (`PictureLocks.unlock`, jedním zápisem spolu s omalovánkou). Zbývá jen
 * to, co dítě vidí: klíč se v zámku otočí, ukazatel ubere klíč, zámek se
 * otevře a otevře se malování.
 *
 * Safari na iPadu má na všechna plátna stránky dohromady pevný limit
 * paměti. Po jeho překročení `getContext('2d')` vrátí `null` a Phaser při
 * vytvoření další textury (otevřený zámek, číslice ukazatele) vyhodí
 * výjimku. Výjimka uvnitř animace Phaseru zastaví celou herní smyčku
 * (Phaser si další snímek vyžádá až po doběhnutí snímku): obrazovka
 * zamrzne s otočeným klíčem v zavřeném zámku, i když je omalovánka
 * odemčená. Proto:
 *
 * - každý krok běží chráněně; když selže, zámek se hned schová a otevře se
 *   malování (záchrana), výjimka z kroku dál nepokračuje,
 * - když animace nedoběhne (zastavená smyčka, zahozený tween), záchrana
 *   proběhne nejpozději po `UNLOCK_FINISH_LIMIT_MS` skutečného času,
 * - malování se otevře nejvýš jednou a po odchodu ze hry (scéna neběží)
 *   se už nic nedělá.
 *
 * Utracení klíče se tu nikdy nevrací: omalovánka zůstane odemčená a uložená,
 * ať animace dopadne jakkoli. Dítě chybu nikdy nevidí.
 */

/**
 * Nejdelší doba od utracení klíče do otevření malování (otočení klíče
 * 240 ms a otevření zámku asi 500 ms s velkou rezervou pro pomalý tablet).
 */
export const UNLOCK_FINISH_LIMIT_MS = 3000;

/** Kroky, které scéna po utracení klíče ukáže. */
export interface UnlockFinishSteps {
  /** Klíč se v zámku otočí a zmizí; po otočení zavolá `done`. */
  turnKey(done: () => void): void;
  /** Ukazatel ukáže klíče bez utraceného a poskočí. */
  showSpentKey(): void;
  /** Zámek na náhledu se otevře a zmizí; pak zavolá `done`. */
  openLock(done: () => void): void;
  /** Záchrana: náhled bez zámku hned, bez animace. */
  showUnlocked(): void;
  /** Otevře malování odemčené omalovánky. */
  openPainting(): void;
  /** Běží scéna (dítě neodešlo ze hry)? */
  isRunning(): boolean;
  /** Zavolá `run` po `ms` skutečného času; vrátí zrušení. */
  after(ms: number, run: () => void): () => void;
}

/** Ukáže odemčení po utraceném klíči; malování se otevře vždy, i když animace selže. */
export function finishUnlock(steps: UnlockFinishSteps): void {
  let finished = false;
  let cancelLimit: () => void = () => undefined;

  const openPainting = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    cancelLimit();
    if (!steps.isRunning()) {
      return;
    }
    try {
      steps.openPainting();
    } catch (error) {
      // Malování se neotevřelo: dítě zůstane na výběru s odemčenou omalovánkou.
      console.warn('Omalovánky: malování po odemčení nejde otevřít', error);
    }
  };

  const rescue = (): void => {
    if (finished) {
      return;
    }
    if (steps.isRunning()) {
      try {
        steps.showUnlocked();
      } catch (error) {
        // Ani zámek nejde schovat: malování se otevře i tak.
        console.warn('Omalovánky: zámek po odemčení nejde schovat', error);
      }
    }
    openPainting();
  };

  /** Krok, jehož výjimka nesmí zastavit herní smyčku: místo ní záchrana. */
  const guarded = (step: () => void): void => {
    try {
      step();
    } catch (error) {
      console.warn('Omalovánky: animace odemčení selhala', error);
      rescue();
    }
  };

  cancelLimit = steps.after(UNLOCK_FINISH_LIMIT_MS, rescue);
  guarded(() =>
    steps.turnKey(() =>
      guarded(() => {
        if (finished || !steps.isRunning()) {
          return;
        }
        steps.showSpentKey();
        steps.openLock(() => guarded(openPainting));
      }),
    ),
  );
}
