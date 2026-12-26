import type { Question, Turn } from '../types.ts';

/** Repeatable randomness, so a failing test fails the same way every time. */
export class Dice {
  private a: number;
  constructor(seed: number) {
    this.a = (seed * 2654435761) >>> 0;
  }
  roll(): number {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  chance(p: number): 0 | 1 {
    return this.roll() < p ? 1 : 0;
  }
  bell(): number {
    return Math.sqrt(-2 * Math.log(1 - this.roll())) * Math.cos(2 * Math.PI * this.roll());
  }
}

export const exercise: Question = { id: 'exercise', name: 'Exercise', type: 'number', unit: 'minutes', win: 'higher' };
export const tired: Question = { id: 'tired', name: 'Being tired', type: 'yes_no' };
export const useless: Question[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, type: 'yes_no' }));
export const leftRight: Question = { id: 'side', name: 'Left or right', type: 'pick_one', options: ['left', 'right'] };

export const minutes = (x: number): number => Math.max(0, Math.round(x));

/** Exercises 24 minutes, give or take 12, and less when tired. */
export function tiredUser(seed: number, days: number, less: (day: number) => number, extra: Question[] = []): Turn[] {
  const dice = new Dice(seed);
  return Array.from({ length: days }, (_, day) => {
    const clues: Record<string, number> = { tired: dice.chance(0.4) };
    for (const q of extra) clues[q.id] = dice.chance(0.4);
    return { clues, weekday: day % 7, results: { exercise: minutes(24 - less(day) * clues.tired + 12 * dice.bell()) } };
  });
}

export function taps(seed: number, count: number, right: (past: number[]) => number): Turn[] {
  const dice = new Dice(seed);
  const past: number[] = [];
  return Array.from({ length: count }, () => {
    const side = dice.chance(right(past));
    past.push(side);
    return { clues: {}, results: { side } };
  });
}

export const share = (n: number, of: number): string => `${((100 * n) / of).toFixed(1)}%`;
