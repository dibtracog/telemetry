import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Question, Turn } from '../types.ts';
import { Dice, tired } from './fakes.ts';
import { checkHonest, gather, say, summary } from './honest.ts';

test('pick-one targets: honest and better than the usual', (t) => {
  const target: Question = { id: 'lunch', name: 'Lunch', type: 'pick_one', options: ['home', 'canteen', 'cafe', 'skip'] };
  const make = (seed: number): Turn[] => {
    const dice = new Dice(seed);
    return Array.from({ length: 150 }, (_, day) => {
      const isTired = dice.chance(0.45);
      const odds = isTired ? [0.15, 0.65, 0.1, 0.1] : [0.6, 0.2, 0.15, 0.05];
      let roll = dice.roll();
      const pick = odds.findIndex((o) => (roll -= o) < 0);
      return { clues: { tired: isTired }, weekday: day % 7, results: { lunch: pick < 0 ? 0 : pick } };
    });
  };
  const calls = gather(make, target, [tired]).flat();
  checkHonest(calls, (m) => t.diagnostic(m));
  const s = summary(calls);
  assert.ok(s.hits - s.usual >= 0.08, say(s));
});
