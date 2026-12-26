import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine } from '../engine.ts';
import type { Question, Turn } from '../types.ts';
import { Dice, share, tired, tiredUser, useless } from './fakes.ts';
import { checkHonest, gather, rate, say, summary } from './honest.ts';

test('yes/no targets: honest and better than the usual', (t) => {
  const target: Question = { id: 'ran', name: 'Ran', type: 'yes_no' };
  const make = (seed: number): Turn[] => {
    const dice = new Dice(seed);
    return Array.from({ length: 150 }, (_, day) => {
      const isTired = dice.chance(0.45);
      return { clues: { tired: isTired }, weekday: day % 7, results: { ran: dice.chance(isTired ? 0.2 : 0.75) } };
    });
  };
  const calls = gather(make, target, [tired]).flat();
  checkHonest(calls, (m) => t.diagnostic(m));
  const s = summary(calls);
  assert.ok(s.hits - s.usual >= 0.08, say(s));
});

test('a coin-flip yes/no: it knows it knows little', (t) => {
  const ran: Question = { id: 'ran', name: 'Ran', type: 'yes_no' };
  const calls = gather((seed) => {
    const dice = new Dice(seed);
    return Array.from({ length: 150 }, (_, day) => ({ clues: { tired: dice.chance(0.45) }, weekday: day % 7, results: { ran: dice.chance(0.5) } }));
  }, ran, [tired]).flat();
  const s = summary(calls);
  t.diagnostic(say(s));
  t.diagnostic(`claims over 60% in ${share(rate(calls, (c) => (c.call.sure > 0.6 ? 1 : 0)), 1)} of calls`);
  assert.ok(Math.abs(s.sure - s.hits) <= 0.07);
});

test('yes/no targets: useless clues are shown in under 1 in 20 runs', (t) => {
  const runs = 100;
  const ran = { id: 'ran', name: 'Ran', type: 'yes_no' } as const;
  let shown = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const engine = new Engine(ran, useless, 'daily');
    const seen = new Set<string>();
    for (const turn of tiredUser(seed + 500, 150, () => 0, useless)) {
      engine.add({ ...turn, results: { ran: turn.results.exercise! >= 24 ? 1 : 0 } });
      for (const l of engine.links()) if (l.stage === 'link' && l.clue !== 'weekday') seen.add(l.clue);
    }
    shown += seen.size;
  }
  t.diagnostic(`each shown in ${share(shown, runs * useless.length)} of runs`);
  assert.ok(shown / (runs * useless.length) < 0.05);
});
