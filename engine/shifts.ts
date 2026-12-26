import { carryOver, separate, stretchOf } from './drift.ts';
import type { Known, Question, Turn, Value } from './types.ts';

/** Your last results against everything before, and how far apart they must be (tested). */
const HABIT = { recent: 21, apart: 3.5, drift: 0.65 };
const LINK = { recent: 30, apart: 3.3, real: 2.6, variety: 6 };

/**
 * Something about you that changed. from and seen are positions in the
 * results: where the new behaviour starts, and when it became clear.
 */
export type Shift = {
  /** Missing when the target itself changed. */
  clue?: string;
  option?: number;
  outcome?: number;
  from: number;
  seen: number;
  before: number;
  now: number;
};

/** Running totals, so any stretch of results can be summed up at once. */
class Totals {
  private sums: number[][] = [[0, 0, 0, 0, 0, 0]];
  add(x: number | null, y: number): void {
    const last = this.sums.at(-1)!;
    this.sums.push(x === null ? last : [last[0] + 1, last[1] + x, last[2] + y, last[3] + x * x, last[4] + x * y, last[5] + y * y]);
  }
  between(a: number, b: number): number[] {
    return this.sums[b].map((s, i) => s - this.sums[a][i]);
  }
}

/** left: what the slope doesn't explain. sxx: how much the clue varied. */
type Slope = { slope: number; left: number; sxx: number; n: number } | null;

function slopeOf([n, x, y, xx, xy, yy]: number[]): Slope {
  if (n < 12) return null;
  const sxx = xx - (x * x) / n;
  const sxy = xy - (x * y) / n;
  const syy = yy - (y * y) / n;
  if (sxx < 1e-9) return null;
  const slope = sxy / sxx;
  return { slope, left: Math.max(syy - slope * sxy, 1e-9 * (1 + syy)), sxx, n };
}

/** Compares recent with earlier at every result, and starts afresh after each change it finds. */
function scan(count: number, recent: number, compare: (start: number, cut: number, end: number) => { before: number; now: number } | null): Pick<Shift, 'from' | 'seen' | 'before' | 'now'>[] {
  const found: Pick<Shift, 'from' | 'seen' | 'before' | 'now'>[] = [];
  let start = 0;
  for (let end = 2 * recent; end <= count; end++) {
    const cut = end - recent;
    if (cut - start < recent) continue;
    const change = compare(start, cut, end);
    if (!change) continue;
    found.push({ from: cut, seen: end - 1, ...change });
    start = cut;
  }
  return found;
}

const outcomesOf = (q: Question): (number | undefined)[] => (q.type === 'pick_one' ? (q.options ?? []).map((_, i) => i) : [undefined]);
/** Several answers mean several chances of a fluke, so each needs a bigger difference. */
const stricter = (apart: number, tries: number): number => apart + 0.35 * Math.log2(Math.max(tries, 1));

/** Did the results themselves move? A yes counts as 1, so its average is a share. */
export function habitShifts(target: Question, results: Value[]): Shift[] {
  const outcomes = outcomesOf(target);
  return outcomes.flatMap((outcome) => {
    const totals = new Totals();
    const ys = results.map((r) => (outcome === undefined ? r : r === outcome ? 1 : 0));
    for (const y of ys) totals.add(0, y);
    return scan(results.length, HABIT.recent, (start, cut, end) => {
      const [n0, , y0, , , yy0] = totals.between(start, cut);
      const [n1, , y1, , , yy1] = totals.between(cut, end);
      const [m0, m1] = [y0 / n0, y1 / n1];
      const spread = (yy0 - n0 * m0 * m0 + yy1 - n1 * m1 * m1) / (n0 + n1 - 2);
      const floor = target.type === 'number' ? 1e-6 * (1 + m0 * m0) : 0.02;
      const needed = stricter(HABIT.apart, outcomes.length) * Math.sqrt(Math.max(spread, floor) * (1 / n0 + 1 / n1));
      if (Math.abs(m1 - m0) < needed) return null;
      // A slow drift wanders off by itself, so it has to go further to count as a change. 0.5 would be
      // the textbook correction, but with this few separate results it still let too many through.
      const misses = carryOver(end - start, (i) => ys[start + i] - (start + i < cut ? m0 : m1));
      return Math.abs(m1 - m0) * separate(stretchOf(HABIT.recent), misses) ** HABIT.drift >= needed ? { before: m0, now: m1 } : null;
    }).map((s) => ({ ...s, outcome }));
  });
}

/** Did a clue start to matter more, less, or the other way round? */
export function linkShifts(target: Question, clue: Question, turns: { known: Known; result: Value }[], clues = 1): Shift[] {
  const outcomes = outcomesOf(target);
  const options = outcomesOf(clue);
  return outcomes.flatMap((outcome) =>
    options.flatMap((option) => {
      const totals = new Totals();
      // A number clue is measured from its first value, which keeps the sums exact.
      const zero = clue.type === 'number' ? (turns.find((t) => typeof t.known.clues[clue.id] === 'number')?.known.clues[clue.id] ?? 0) : 0;
      const xs = turns.map(({ known }) => {
        const value = known.clues[clue.id];
        return typeof value !== 'number' ? null : option === undefined ? value - zero : value === option ? 1 : 0;
      });
      const ys = turns.map(({ result }) => (outcome === undefined ? result : result === outcome ? 1 : 0));
      xs.forEach((x, i) => totals.add(x, ys[i]));
      const varied = (t: number[]): boolean => clue.type === 'number' || (t[1] >= LINK.variety && t[0] - t[1] >= LINK.variety);
      return scan(turns.length, LINK.recent, (start, cut, end) => {
        const [a, b] = [totals.between(start, cut), totals.between(cut, end)];
        const [before, now] = [slopeOf(a), slopeOf(b)];
        if (!before || !now || !varied(a) || !varied(b)) return null;
        // Both stretches share one spread: thirty answers alone can look steadier than they are.
        const spread = (before.left + now.left) / (before.n + now.n - 4);
        const real = (s: NonNullable<Slope>): boolean => Math.abs(s.slope) >= LINK.real * Math.sqrt(spread / s.sxx);
        if (!real(before) && !real(now)) return null;
        const needed = stricter(LINK.apart, outcomes.length * options.length * clues) * Math.sqrt(spread / before.sxx + spread / now.sxx);
        const change = Math.abs(now.slope - before.slope);
        if (change < needed) return null;
        const known = Array.from({ length: end - start }, (_, i) => start + i).filter((i) => xs[i] !== null);
        const average = (t: number[], k: number): number => t[k] / t[0];
        const misses = carryOver(known.length, (k) => {
          const [i, t, s] = known[k] < cut ? [known[k], a, before] : [known[k], b, now];
          return ys[i] - average(t, 2) - s.slope * (xs[i]! - average(t, 1));
        });
        const moves = carryOver(known.length, (k) => xs[known[k]]! - average(known[k] < cut ? a : b, 1));
        return change * Math.sqrt(separate(moves, misses)) >= needed ? { before: before.slope, now: now.slope } : null;
      }).map((s) => ({ ...s, clue: clue.id, option, outcome }));
    }),
  );
}

/** Everything that changed about one target, oldest first. */
export function allShifts(target: Question, clues: Question[], turns: Turn[]): Shift[] {
  const kept = turns.flatMap((t) => (typeof t.results[target.id] === 'number' ? [{ known: t, result: t.results[target.id]! }] : []));
  return [...habitShifts(target, kept.map((t) => t.result)), ...clues.flatMap((c) => linkShifts(target, c, kept, clues.length))].sort((a, b) => a.seen - b.seen);
}
