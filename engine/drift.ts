import { WINDOW } from './settings.ts';

/** How far back to look for drift, and how many days each step stands for. */
const LAGS = [1, 2, 3, 4, 6, 8, 11, 15, 20, 28];
const WIDTHS = LAGS.map((lag, i) => lag - (LAGS[i - 1] ?? 0));
/** Short histories hide how much carries over, so this much is added back (tested). */
const HIDDEN = 4;
/** A link needs at least this many results' worth of separate proof (tested). */
const ENOUGH = 10;

/** How much of one result is still there some results later: 0 for fresh starts, close to 1 for a slow drift. */
export type Carry = { next: number; later: number[] };

/** For comparing the average of one stretch with the rest: days further apart than the stretch don't matter to it. */
export const stretchOf = (days: number): Carry => ({ next: 1, later: LAGS.map((lag) => Math.max(0, 1 - lag / days)) });
export const FRESH: Carry = { next: 0, later: LAGS.map(() => 0) };

export function carryOver(count: number, value: (i: number) => number): Carry {
  const x = Float64Array.from({ length: count }, (_, i) => value(i));
  let mean = 0;
  for (let i = 0; i < count; i++) mean += x[i];
  mean /= count;
  let spread = 0;
  for (let i = 0; i < count; i++) {
    x[i] -= mean;
    spread += x[i] * x[i];
  }
  if (spread < 1e-12) return FRESH;
  const later = LAGS.map((lag) => {
    // Beyond a third of the history there are too few pairs to tell.
    if (3 * lag > count) return 0;
    let together = 0;
    for (let i = lag; i < count; i++) together += x[i] * x[i - lag];
    return together / spread;
  });
  return { next: Math.min(Math.max(later[0] + HIDDEN / count, 0), 0.99), later };
}

/**
 * Two things that both drift slowly look connected even when they aren't,
 * because fifty days in a row then tell little more than a few separate ones.
 * This is the share of the results that counts as separate proof.
 */
export function separate(clue: Carry, misses: Carry): number {
  const both = clue.next * misses.next;
  let sum = 0;
  for (let i = 0; i < LAGS.length; i++) sum += WIDTHS[i] * clue.later[i] * misses.later[i];
  // The first looks at one step only, the second at four weeks. The more cautious one decides.
  return 1 / Math.max((1 + both) / (1 - both), 1 + 2 * sum);
}

/** How much a link's certainty shrinks, or 0 when there is too little separate proof. */
export function proofLeft(count: number, clue: Carry, misses: Carry): number {
  const share = separate(clue, misses);
  return Math.min(count, WINDOW) * share >= ENOUGH ? Math.sqrt(share) : 0;
}
