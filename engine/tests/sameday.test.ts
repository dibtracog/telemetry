import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameDayLinks } from '../sameday.ts';
import type { Question, Turn } from '../types.ts';
import { Dice, exercise, share, tired, tiredUser, useless } from './fakes.ts';

const RUNS = 60;
const sleep: Question = { id: 'sleep', name: 'Sleep', type: 'number' };
/** Looks every 10 days, as someone checking the map would. */
const everShown = (clues: Question[], days: Turn[], id?: string): boolean =>
  Array.from({ length: 15 }, (_, i) => days.slice(0, 10 * (i + 1))).some((d) => sameDayLinks(exercise, clues, d).some((l) => l.stage === 'link' && (!id || l.clue === id)));

test('same-day links: useless clues are almost never shown, even five at once', (t) => {
  let shown = 0;
  for (let seed = 1; seed <= RUNS; seed++) if (everShown([tired, ...useless], tiredUser(seed, 150, () => 0, useless))) shown++;
  t.diagnostic(`shown in ${share(shown, RUNS)}`);
  assert.ok(shown / RUNS <= 0.07);
});

test('same-day links: two things that each come in long spells are rarely mistaken for a link', (t) => {
  let shown = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    const dice = new Dice(seed);
    let [a, b] = [0, 0];
    const days = Array.from({ length: 150 }, (): Turn => {
      a = 0.6 * a + 0.8 * dice.bell();
      b = 0.6 * b + 0.8 * dice.bell();
      return { clues: { sleep: 7 + a }, results: { exercise: Math.round(30 + 10 * b) } };
    });
    if (everShown([sleep], days)) shown++;
  }
  t.diagnostic(`shown in ${share(shown, RUNS)}`);
  assert.ok(shown / RUNS <= 0.12);
});

test('same-day links: a strong one is found within 60 days in 9 of 10 runs', (t) => {
  let found = 0;
  for (let seed = 1; seed <= RUNS; seed++) if (sameDayLinks(exercise, [tired], tiredUser(seed, 60, () => 18)).some((l) => l.stage === 'link' && l.effect < 0)) found++;
  t.diagnostic(`found in ${share(found, RUNS)}`);
  assert.ok(found / RUNS >= 0.9);
});
