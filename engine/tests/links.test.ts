import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine } from '../engine.ts';
import { exercise, share, tired, tiredUser, useless } from './fakes.ts';

test('18 fewer minutes when tired: a link by day 50 in at least 9 of 10 runs, useless clues in under 1 in 20', (t) => {
  const runs = 150;
  const clues = [tired, ...useless];
  let found = 0;
  const wrong = useless.map(() => 0);
  let weekdays = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const engine = new Engine(exercise, clues, 'daily');
    const seen = new Set<string>();
    tiredUser(seed, 150, () => 18, useless).forEach((turn, day) => {
      engine.add(turn);
      for (const l of engine.links()) {
        if (l.stage !== 'link') continue;
        if (l.clue === 'tired' && day < 50 && !seen.has('tired')) {
          assert.ok(l.effect < 0);
          found++;
        }
        seen.add(l.clue);
      }
    });
    useless.forEach((q, i) => (wrong[i] += seen.has(q.id) ? 1 : 0));
    if (seen.has('weekday')) weekdays++;
  }
  t.diagnostic(`found by day 50: ${share(found, runs)}; useless clues shown: ${wrong.map((w) => share(w, runs)).join(', ')}; any weekday shown: ${share(weekdays, runs)}`);
  assert.ok(found / runs >= 0.9);
  assert.ok(wrong.reduce((a, b) => a + b, 0) / (runs * useless.length) < 0.05);
  assert.ok(weekdays / runs < 0.05);
});
