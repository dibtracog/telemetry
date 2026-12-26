import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replay } from '../engine.ts';
import type { Turn } from '../types.ts';
import { Dice, exercise, minutes, share, tired } from './fakes.ts';

test('often tired on Fridays: the credit goes to being tired, not to Fridays', (t) => {
  const runs = 100;
  let tiredEffect = 0;
  let friday = 0;
  let naive = 0;
  let fridayShown = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const dice = new Dice(seed);
    const turns: Turn[] = Array.from({ length: 150 }, (_, day) => {
      const weekday = day % 7;
      const isTired = dice.chance(weekday === 5 ? 0.85 : 0.25);
      return { clues: { tired: isTired }, weekday, results: { exercise: minutes(50 - 18 * isTired + 12 * dice.bell()) } };
    });
    const links = replay(exercise, [tired], 'daily', turns).links();
    tiredEffect += links.find((l) => l.clue === 'tired')!.effect / runs;
    const f = links.find((l) => l.clue === 'weekday' && l.option === 5)!;
    friday += f.effect / runs;
    if (f.stage === 'link') fridayShown++;
    const mean = (want: boolean): number => {
      const xs = turns.filter((x) => (x.weekday === 5) === want).map((x) => x.results.exercise!);
      return xs.reduce((a, b) => a + b, 0) / xs.length;
    };
    naive += (mean(true) - mean(false)) / runs;
  }
  t.diagnostic(`tired ${tiredEffect.toFixed(1)} (truth -18), Friday ${friday.toFixed(1)} (truth 0, simple comparison says ${naive.toFixed(1)}), Friday shown as a link ${share(fridayShown, runs)}`);
  assert.ok(Math.abs(tiredEffect + 18) < 3);
  assert.ok(Math.abs(friday) < 2);
  assert.ok(fridayShown / runs < 0.05);
});

test('links also work for yes/no targets and number clues', (t) => {
  const runs = 60;
  const ran = { id: 'ran', name: 'Ran', type: 'yes_no' } as const;
  const coffee = { id: 'coffee', name: 'Coffee', type: 'number', unit: 'cup' } as const;
  let found = 0;
  let coffeeFound = 0;
  let coffeeEffect = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const dice = new Dice(seed);
    const turns: Turn[] = Array.from({ length: 120 }, (_, day) => {
      const isTired = dice.chance(0.4);
      const cups = Math.floor(dice.roll() * 5);
      return { clues: { tired: isTired, coffee: cups }, weekday: day % 7, results: { ran: dice.chance(isTired ? 0.2 : 0.7), exercise: minutes(40 + 6 * cups + 12 * dice.bell()) } };
    });
    const link = replay(ran, [tired], 'daily', turns).links().find((l) => l.clue === 'tired')!;
    if (link.stage === 'link' && link.effect < 0) found++;
    const c = replay(exercise, [coffee], 'daily', turns).links().find((l) => l.clue === 'coffee')!;
    if (c.stage === 'link' && c.effect > 0) coffeeFound++;
    coffeeEffect += c.effect / runs;
  }
  t.diagnostic(`yes/no target ${share(found, runs)}, number clue ${share(coffeeFound, runs)}, minutes per cup ${coffeeEffect.toFixed(1)} (truth 6)`);
  assert.ok(found / runs >= 0.9);
  assert.ok(coffeeFound / runs >= 0.9);
  assert.ok(Math.abs(coffeeEffect - 6) < 1);
});
