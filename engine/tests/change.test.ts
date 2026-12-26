import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Dice, exercise, tired, tiredUser } from './fakes.ts';
import { checkHonest, gather, say, summary } from './honest.ts';

test('changes habits halfway: accuracy recovers', (t) => {
  const runs = gather((s) => tiredUser(s, 200, (day) => (day < 100 ? 18 : -18)), exercise, [tired], 0);
  const slice = (a: number, b: number): { sure: number; hits: number; usual: number } => summary(runs.flatMap((r) => r.slice(a, b)));
  const before = slice(60, 99);
  const during = slice(100, 125);
  const after = slice(160, 199);
  t.diagnostic(`before: ${say(before)}`);
  t.diagnostic(`first 25 days after: ${say(during)}`);
  t.diagnostic(`60-100 days after: ${say(after)}`);
  assert.ok(after.hits >= before.hits - 0.07);
  // It stays cautious for months after a full reversal, but must never overclaim.
  assert.ok(after.sure - after.hits <= 0.07);
});

test('lumpy results, with many zeros and a few long days: still honest', (t) => {
  const calls = gather((seed) => {
    const dice = new Dice(seed);
    return Array.from({ length: 120 }, (_, day) => {
      const isTired = dice.chance(0.4);
      const active = dice.chance(isTired ? 0.25 : 0.75);
      return { clues: { tired: isTired }, weekday: day % 7, results: { exercise: active ? Math.round(15 + 25 * -Math.log(1 - dice.roll())) : 0 } };
    });
  }, exercise, [tired]).flat();
  checkHonest(calls, (m) => t.diagnostic(m));
});
