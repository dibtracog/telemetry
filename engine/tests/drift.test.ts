import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CategoryTarget } from '../category.ts';
import { carryOver, FRESH, proofLeft, stretchOf } from '../drift.ts';
import { NumberTarget } from '../number.ts';
import { allShifts } from '../shifts.ts';
import type { AnswerType, Question } from '../types.ts';
import { Dice, share } from './fakes.ts';

const RUNS = 40;
const DAYS = 200;
const TYPES: AnswerType[] = ['number', 'yes_no', 'pick_one'];

/** keep: how much of yesterday is still there today. */
const drifting = (seed: number, keep: number): number[] => {
  const dice = new Dice(seed);
  let x = dice.bell();
  return Array.from({ length: DAYS }, () => (x = keep * x + Math.sqrt(1 - keep * keep) * dice.bell()));
};
const answer = (type: AnswerType, x: number): number => (type === 'number' ? Math.round(50 + 10 * x) : type === 'yes_no' ? (x > 0 ? 1 : 0) : x < -0.45 ? 0 : x < 0.45 ? 1 : 2);
const ask = (id: string, type: AnswerType): Question => ({ id, name: id, type, options: type === 'pick_one' ? ['a', 'b', 'c'] : undefined });
const learner = (target: AnswerType, clue: AnswerType) => (target === 'number' ? new NumberTarget([ask('c', clue)], 'daily') : new CategoryTarget(target === 'yes_no' ? 2 : 3, [ask('c', clue)], 'daily'));

/** Plays one person and says on which day the clue first showed as a link, and whether it still did at the end. */
function play(target: AnswerType, clue: AnswerType, clues: number[], results: number[]): { first: number; end: boolean } {
  const l = learner(target, clue);
  let first = Infinity;
  const shown = (): boolean => l.links().some((x) => x.clue === 'c' && x.stage === 'link');
  for (let day = 1; day < DAYS; day++) {
    l.add({ clues: { c: answer(clue, clues[day - 1]) }, weekday: day % 7 }, answer(target, results[day]), false);
    if (first === Infinity && shown()) first = day;
  }
  return { first, end: shown() };
}

test('drift is measured: none in fresh results, a lot in a slow one', () => {
  const [fresh, slow] = [drifting(1, 0), drifting(1, 0.95)];
  assert.ok(carryOver(DAYS, (i) => fresh[i]).next < 0.25);
  assert.ok(carryOver(DAYS, (i) => slow[i]).next > 0.8);
  assert.deepEqual(carryOver(30, () => 7), FRESH);
  assert.equal(proofLeft(100, stretchOf(21), FRESH), 1);
  assert.equal(proofLeft(9, FRESH, FRESH), 0);
});

for (const target of TYPES) {
  test(`${target} target: things that drift separately are rarely mistaken for a link`, (t) => {
    let [ever, end, all] = [0, 0, 0];
    for (const clue of TYPES)
      for (let seed = 1; seed <= RUNS; seed++) {
        const run = play(target, clue, drifting(seed, 0.95), drifting(5000 + seed, 0.95));
        all++;
        if (run.first < Infinity) ever++;
        if (run.end) end++;
      }
    t.diagnostic(`shown at some point in ${share(ever, all)}, still shown after ${DAYS} days in ${share(end, all)}`);
    assert.ok(ever / all <= 0.25);
    assert.ok(end / all <= 0.05);
  });

  test(`${target} target: a real link is still found, and drift only delays it`, (t) => {
    for (const [keep, by, least] of [[0, 90, 0.9], [0.8, DAYS, 0.75]]) {
      const found = Array.from({ length: RUNS }, (_, seed) => {
        const [clue, rest] = [drifting(seed + 1, keep), drifting(8000 + seed, keep)];
        return play(target, 'number', clue, rest.map((x, day) => 0.75 * x + 0.7 * (clue[day - 1] ?? 0))).first;
      }).sort((a, b) => a - b);
      const n = found.filter((day) => day <= by).length;
      t.diagnostic(`${keep ? 'drifting' : 'steady'}: day ${found[RUNS / 2]} in the middle case, ${share(n, RUNS)} by day ${by}`);
      assert.ok(n / RUNS >= least);
    }
  });
}

test('a drift alone is rarely called a change', (t) => {
  let [habit, link] = [0, 0];
  const runs = 200;
  for (let seed = 1; seed <= runs; seed++) {
    const [clue, result] = [drifting(seed, 0.6), drifting(9000 + seed, 0.6)];
    const found = allShifts(ask('t', 'number'), [ask('c', 'number')], result.map((x, i) => ({ clues: { c: answer('number', clue[i]) }, results: { t: answer('number', x) } })));
    if (found.some((s) => !s.clue)) habit++;
    if (found.some((s) => s.clue)) link++;
  }
  t.diagnostic(`habit ${share(habit, runs)}, link ${share(link, runs)}`);
  assert.ok(habit / runs <= 0.12);
  assert.ok(link / runs <= 0.12);
});
