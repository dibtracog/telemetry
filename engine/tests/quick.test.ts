import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replay } from '../engine.ts';
import { leftRight, share, taps } from './fakes.ts';

const RUNS = 200;
const TAPS = 200;

function play(right: (past: number[]) => number): { hits: number; usual: number; sure: number } {
  let hits = 0;
  let usual = 0;
  let sure = 0;
  let calls = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    for (const p of replay(leftRight, [], 'quick', taps(seed, TAPS, right)).past) {
      calls++;
      sure += p.call.sure;
      if (p.hit) hits++;
      if (p.usualHit) usual++;
    }
  }
  return { hits: hits / calls, usual: usual / calls, sure: sure / calls };
}

test('random taps: about 50% right, and it does not pretend otherwise', (t) => {
  const r = play(() => 0.5);
  t.diagnostic(`right ${share(r.hits, 1)}, claimed ${share(r.sure, 1)}`);
  assert.ok(Math.abs(r.hits - 0.5) < 0.02);
  assert.ok(r.sure <= 0.53);
});

for (const [name, best, right] of [
  ['switches sides 70% of the time', 0.7, (p: number[]) => (p.length ? (p.at(-1) ? 0.3 : 0.7) : 0.5)],
  ['switches sides 60% of the time', 0.6, (p: number[]) => (p.length ? (p.at(-1) ? 0.4 : 0.6) : 0.5)],
  ['avoids three in a row', 0.615, (p: number[]) => (p.length > 1 && p.at(-1) === p.at(-2) ? (p.at(-1) ? 0.2 : 0.8) : 0.5)],
] as const) {
  test(`${name}: beats guessing the usual by 5 points, and gets within 6 of the best possible`, (t) => {
    const r = play(right);
    t.diagnostic(`right ${share(r.hits, 1)}, usual ${share(r.usual, 1)}, claimed ${share(r.sure, 1)}`);
    assert.ok(r.hits - r.usual >= 0.05);
    assert.ok(best - r.hits <= 0.06);
  });
}
