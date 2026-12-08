/**
 * Sada písmen Písmenek (#214 AC1, AC2): 22 velkých tiskacích písmen A–Z
 * bez Q, W, X a Y, výběr 3 různých písmen kola a cyklus hledaných písmen.
 * V jednom spuštění hry přijdou na řadu všechna písmena, než se některé
 * zopakuje; nový cyklus má jiné pořadí a nezačne písmenem, kterým skončil
 * předchozí. Losuje se jen přes předaný generátor. Čistý TypeScript.
 */

/** Písmena sady v abecedním pořadí (symboly, ne texty jazyka). */
export const LETTERS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'R',
  'S',
  'T',
  'U',
  'V',
  'Z',
] as const;

export type Letter = (typeof LETTERS)[number];

/** Kolik písmen dítě v kole vidí. */
export const CHOICE_COUNT = 3;

/** Celé číslo 0 až `count - 1` z generátoru, i když vrátí hodnotu těsně pod 1. */
function randomIndex(random: () => number, count: number): number {
  const index = Math.floor(random() * count);
  return Math.min(count - 1, Math.max(0, index));
}

/** Zamíchaná kopie seznamu (Fisher–Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = randomIndex(random, last + 1);
    const kept = result[last] as T;
    result[last] = result[other] as T;
    result[other] = kept;
  }
  return result;
}

function sameOrder(first: readonly Letter[], second: readonly Letter[]): boolean {
  return first.length === second.length && first.every((letter, index) => letter === second[index]);
}

/** Písmena kola: hledané a 2 další různá písmena sady, hledané na náhodném místě. */
export function pickChoices(target: Letter, random: () => number): Letter[] {
  const others = LETTERS.filter((letter) => letter !== target);
  const choices: Letter[] = [];
  while (choices.length < CHOICE_COUNT - 1) {
    const left = others.filter((letter) => !choices.includes(letter));
    const picked = left[randomIndex(random, left.length)];
    if (picked !== undefined) {
      choices.push(picked);
    }
  }
  choices.splice(randomIndex(random, CHOICE_COUNT), 0, target);
  return choices;
}

export interface LetterCycle {
  /** Hledané písmeno dalšího kola. */
  next(): Letter;
}

/** Cyklus hledaných písmen pro jedno spuštění hry. */
export function createLetterCycle(random: () => number): LetterCycle {
  let order: Letter[] = [];
  let position = 0;
  let previous: Letter | null = null;

  const newOrder = (): Letter[] => {
    let next = shuffled(LETTERS, random);
    if (sameOrder(next, order)) {
      // Stejné pořadí jako minule: posun o jedno místo je jiné pořadí.
      next = [...next.slice(1), ...next.slice(0, 1)];
    }
    if (next[0] === previous) {
      // Nový cyklus nezačne písmenem, kterým skončil předchozí.
      const first = next[0] as Letter;
      next[0] = next[1] as Letter;
      next[1] = first;
    }
    return next;
  };

  return {
    next: () => {
      if (position >= order.length) {
        order = newOrder();
        position = 0;
      }
      const letter = order[position] as Letter;
      position += 1;
      previous = letter;
      return letter;
    },
  };
}
