import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allShifts } from '../shifts.ts';
import type { Question, Turn } from '../types.ts';
import { Dice, exercise, share, tired, tiredUser } from './fakes.ts';

const RUNS = 300;
const gym: Question = { id: 'gym', name: 'Gym', type: 'yes_no', win: 'yes' };
const lunch: Question = { id: 'lunch', name: 'Lunch', type: 'pick_one', options: ['rice', 'pasta', 'salad'] };
const marks: Question = { id: 'marks', name: 'Marks', type: 'number' };

function made(days: number, turn: (dice: Dice, day: number) => { clues?: Record<string, number>; results: Record<string, number> }): (seed: number) => Turn[] {
  return (seed) => {
    const dice = new Dice(seed);
    return Array.from({ length: days }, (_, day) => ({ clues: {}, ...turn(dice, day) }));
  };
}

function falseAlarms(target: Question, clues: Question[], make: (seed: number) => Turn[]): number {
  let runs = 0;
  for (let seed = 1; seed <= RUNS; seed++) if (allShifts(target, clues, make(seed)).length) runs++;
  return runs / RUNS;
}

test('people who never change trigger a false alarm in fewer than 1 in 10 runs of 200 days', (t) => {
  const cases: [string, number][] = [
    ['minutes and a yes/no clue', falseAlarms(exercise, [tired], (s) => tiredUser(s, 200, () => 18))],
    ['minutes and a useless clue', falseAlarms(exercise, [tired], (s) => tiredUser(s, 200, () => 0))],
    ['yes/no and a yes/no clue', falseAlarms(gym, [tired], made(200, (d) => { const x = d.chance(0.4); return { clues: { tired: x }, results: { gym: d.chance(x ? 0.3 : 0.7) } }; }))],
    ['yes/no that is nearly always yes', falseAlarms(gym, [], made(200, (d) => ({ results: { gym: d.chance(0.95) } })))],
    ['pick one of three', falseAlarms(lunch, [], made(200, (d) => ({ results: { lunch: Math.floor(d.roll() * 3) } })))],
    ['yes/no and a number clue', falseAlarms(gym, [marks], made(200, (d) => { const m = Math.round(d.roll() * 100); return { clues: { marks: m }, results: { gym: d.chance(0.2 + m / 170) } }; }))],
    ['many zeros and a few long days', falseAlarms(exercise, [], made(200, (d) => ({ results: { exercise: d.chance(0.5) ? Math.round(15 + 25 * -Math.log(1 - d.roll())) : 0 } })))],
  ];
  for (const [name, rate] of cases) t.diagnostic(`${name}: ${share(rate, 1)}`);
  for (const [name, rate] of cases) assert.ok(rate < 0.1, `${name}: ${share(rate, 1)}`);
});

test('a changed habit is noticed, with the right numbers', (t) => {
  let found = 0;
  const waits: number[] = [];
  for (let seed = 1; seed <= RUNS; seed++) {
    const shift = allShifts(exercise, [], made(160, (d, day) => ({ results: { exercise: Math.max(0, Math.round((day < 100 ? 24 : 40) + 12 * d.bell())) } }))(seed)).find((s) => s.seen >= 100);
    if (!shift) continue;
    found++;
    waits.push(shift.seen - 100);
    assert.ok(shift.now > shift.before);
  }
  waits.sort((a, b) => a - b);
  t.diagnostic(`noticed in ${share(found, RUNS)}, after ${waits[waits.length >> 1]} days in the middle case`);
  assert.ok(found / RUNS > 0.9 && waits[waits.length >> 1] <= 25);
});

test('a link that disappears is noticed', (t) => {
  let found = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    const shift = allShifts(exercise, [tired], tiredUser(seed, 200, (day) => (day < 100 ? 18 : -6))).find((s) => s.clue && s.seen >= 100);
    if (!shift) continue;
    if (shift.before < shift.now) found++;
  }
  t.diagnostic(`noticed in ${share(found, RUNS)}`);
  assert.ok(found / RUNS > 0.9);
});

test('nothing is claimed from a short history or from constant answers', () => {
  assert.deepEqual(allShifts(exercise, [tired], tiredUser(1, 41, () => 18)), []);
  assert.deepEqual(allShifts(exercise, [marks], made(100, () => ({ clues: { marks: 5000 }, results: { exercise: 30 } }))(1)), []);
});
