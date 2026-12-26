import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackRecord } from '../honesty.ts';
import { exercise, share, tired, tiredUser } from './fakes.ts';
import { checkHonest, gather, rate, RUNS, summary } from './honest.ts';

test('a real link: honest, better than the usual, and bold', (t) => {
  const calls = gather((s) => tiredUser(s, 120, () => 18), exercise, [tired]).flat();
  checkHonest(calls, (m) => t.diagnostic(m));
  const s = summary(calls);
  assert.ok(s.hits - s.usual >= 0.08);
  const against = 1 - rate(calls, (c) => +c.call.usualAgrees);
  t.diagnostic(`goes against the usual ${share(against, 1)} of the time`);
  assert.ok(against >= 0.25);
});

test('nothing to learn: no better than the usual, and it says so', (t) => {
  const runs = gather((s) => tiredUser(s, 120, () => 0), exercise, [tired]);
  checkHonest(runs.flat(), (m) => t.diagnostic(m));
  const edges = runs.filter((r) => trackRecord(r).verdict === 'edge').length;
  t.diagnostic(`wrongly claims an edge in ${share(edges, RUNS)} of runs`);
  assert.ok(edges / RUNS <= 0.05);
});
