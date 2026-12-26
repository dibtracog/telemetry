import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replay } from '../../engine.ts';
import type { Question } from '../../types.ts';
import { exercise, leftRight, taps, tired, tiredUser, useless } from '../fakes.ts';

/** Best of several, so other programs running at the same time don't decide the result. */
function fastest(run: () => void): number {
  let best = Infinity;
  for (let i = 0; i < 8; i++) {
    const start = performance.now();
    run();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

const cases: [string, Question, Question[]][] = [
  ['two clues', exercise, [tired, useless[0]]],
  ['five clues', exercise, [tired, ...useless]],
];

test('relearning 1,000 results from scratch takes under a quarter of a second', (t) => {
  const days = tiredUser(1, 1000, () => 18, useless);
  for (const [name, target, clues] of cases) {
    const ms = fastest(() => replay(target, clues, 'daily', days));
    t.diagnostic(`${name}: ${ms.toFixed(0)} ms`);
    assert.ok(ms < 250);
  }
  const quickTaps = taps(1, 1000, () => 0.5);
  const quick = fastest(() => replay(leftRight, [], 'quick', quickTaps));
  t.diagnostic(`left/right: ${quick.toFixed(0)} ms`);
  assert.ok(quick < 250);
});

test('adding one answer to 1,000 and getting the next call takes under 5 ms', (t) => {
  const days = tiredUser(1, 1100, () => 18, useless);
  for (const [name, target, clues] of cases) {
    const engine = replay(target, clues, 'daily', days.slice(0, 1000));
    let i = 1000;
    const ms = fastest(() => {
      engine.add(days[i++]);
      engine.next(days[i]);
    });
    t.diagnostic(`${name}: ${ms.toFixed(2)} ms`);
    assert.ok(ms < 5);
  }
});
