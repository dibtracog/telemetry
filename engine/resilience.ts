import { clamp } from './math.ts';
import type { Known, Question, Turn } from './types.ts';

export const MIN_SAMPLE = 4;
export const START = 8;
export const RECENT = 16;

/** Bound the leverage of isolated extremes using the middle of the raw distribution.
 * Keep an ordered rolling sample so a new range can replace an old one. */
class Range {
  private values: number[] = [];
  private order: number[] = [];

  add(value: number): void {
    if (this.values.length === 48) this.order.splice(this.order.indexOf(this.values.shift()!), 1);
    this.values.push(value);
    let i = this.order.length;
    while (i && this.order[i - 1] > value) i--;
    this.order.splice(i, 0, value);
  }

  limit(value: number): number {
    const a = this.order;
    if (a.length < MIN_SAMPLE) return value;
    const tail = Math.max(1, Math.floor(a.length / 8));
    let low = a[tail], high = a[a.length - tail - 1];
    // For sparse data, let a repeated rare value establish a scale too.
    if (low === high && tail > 3) {
      low = a[3];
      high = a[a.length - 4];
    }
    // With just a few entries only suppress gross discrepancies.
    const span = high - low;
    if (a.length < START && Math.abs(value - low) <= 20 * Math.max(span, Math.abs(low), Math.abs(high), 1)) return value;
    const room = span === 0 ? Math.max(1, Math.round(Math.abs(low) * 0.1)) : 3 * span;
    return clamp(value, low - room, high + room);
  }
}

/** The model gets a bounded copy. Calls, scores, and recorded answers use the originals. */
export class Ranges {
  private result?: Range;
  private inputs: [string, Range][];

  constructor(target: Question, clues: Question[]) {
    if (target.type === 'number') this.result = new Range();
    this.inputs = clues.filter(c => c.type === 'number').map(c => [c.id, new Range()]);
  }

  add(known: Known, result: number): void {
    this.result?.add(result);
    for (const [id, range] of this.inputs) {
      const x = known.clues[id];
      if (typeof x === 'number') range.add(x);
    }
  }

  value(result: number): number {
    return this.result?.limit(result) ?? result;
  }

  known(known: Known): Known {
    let copy: Known | undefined;
    for (const [id, range] of this.inputs) {
      const x = known.clues[id];
      if (typeof x !== 'number') continue;
      const bounded = range.limit(x);
      if (bounded !== x) {
        copy ??= { weekday: known.weekday, clues: { ...known.clues } };
        copy.clues[id] = bounded;
      }
    }
    return copy ?? known;
  }
}

/** For descriptive analyses only. The first window can be fitted together
 * because no calls are made here, and shifts require at least 42 results. */
export function boundedHistory(target: Question, clues: Question[], turns: Turn[]) {
  const ranges = new Ranges(target, clues);
  const rows: { known: Known; result: number }[] = [];
  for (const turn of turns) {
    const value = turn.results[target.id];
    if (typeof value !== 'number') continue;
    ranges.add(turn, value);
    rows.push(rows.length < START ? { known: turn, result: value } : { known: ranges.known(turn), result: ranges.value(value) });
    if (rows.length === START) {
      for (const row of rows) {
        row.known = ranges.known(row.known);
        row.result = ranges.value(row.result);
      }
    }
  }
  return rows;
}

// One unusually large miss can contribute at most 1.9. A sustained run is
// needed before dropping a model. Opposite errors cancel earlier evidence.
class Run {
  score = 0;
  length = 0;
  private quiet = 0;

  push(error?: number): number {
    // A context that hasn't occurred in a while must not suppress confidence forever.
    if (this.length >= RECENT) this.score = this.length = 0;
    if (error !== undefined) {
      // Don't join two separate bursts across a return to normal.
      this.quiet = error < 0.6 ? this.quiet + 1 : 0;
      this.score = this.quiet >= 3 ? 0 : Math.max(0, this.score + clamp(error, -2.5, 2.5) - 0.6);
    }
    this.length = this.score ? this.length + 1 : 0;
    return this.score >= 7 ? this.length : 0;
  }
}

export class ChangeWatch {
  private up = new Run();
  private down = new Run();
  private low = new Run();
  private high = new Run();
  private repeat = 0;
  private last = -1;

  get uncertain(): boolean {
    return Math.max(this.up.score, this.down.score, this.low.score, this.high.score) >= 3.5 || this.repeat >= 2;
  }

  distrust(estimate: number, mean: number): boolean {
    return (estimate < mean ? this.low : this.high).score >= 2.5;
  }

  numeric(result: number, estimate: number, mean: number, scale: number): number {
    const error = (result - estimate) / scale;
    // Opposite changes for different clue values can cancel in the overall
    // mean. Track misses that specifically contradict the learned direction.
    return this.up.push(error) || this.down.push(-error) ||
      this.low.push(estimate < mean - 0.5 * scale ? error : undefined) ||
      this.high.push(estimate > mean + 0.5 * scale ? -error : undefined);
  }

  option(result: number, probability: number): number {
    this.repeat = probability < 0.12 ? (this.last === result ? this.repeat + 1 : 1) : 0;
    this.last = result;
    return this.repeat >= 3 ? this.repeat : 0;
  }
}
