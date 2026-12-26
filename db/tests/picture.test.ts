import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Dice } from '../../engine/tests/fakes.ts';
import type { Question } from '../../engine/types.ts';
import { theoryMap } from '../insights.ts';
import { putBack } from '../manage.ts';
import { colours, days, dueToday, forest, insideView, linkDays, paints, scaleOf, treeOverTime } from '../picture.ts';
import { addClue, createTheory, loadTheory, removeClue, setArchived, type NewTheory } from '../theories.ts';
import { cardState, correct, history, learn, settle } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const at = (day: number, hour = 21): Date => new Date(2027, 2, day, hour);
const theory: NewTheory = {
  pace: 'daily',
  targets: [{ name: 'Exercise', type: 'number', unit: 'min', win: 'higher' }],
  clues: [{ name: 'Reels', type: 'number', unit: 'min' }, { name: 'Tired', type: 'yes_no' }, { name: 'Dinner', type: 'pick_one', options: ['home', 'out', 'skipped'] }],
};
const ids = (db: DatabaseSync, id: number): number[] => [...loadTheory(db, id).targets, ...loadTheory(db, id).clues].map((q) => Number(q.id));

/** Lots of reels costs exercise the next day. Every fifth evening one answer is skipped. */
function live(count: number): { db: DatabaseSync; id: number } {
  const { db } = open();
  const id = createTheory(db, theory, at(1));
  const [exercise, reels, tired, dinner] = ids(db, id);
  const dice = new Dice(4);
  let watched = 30;
  for (let day = 1; day <= count; day++) {
    const { visit } = cardState(db, null, at(day));
    const minutes = Math.max(0, Math.round((60 - 0.5 * watched + 5 * dice.bell()) / 5) * 5);
    watched = Math.floor(dice.roll() * 19) * 5;
    settle(db, null, visit!.at, { [exercise]: minutes, [reels]: watched, [tired]: day % 5 ? dice.chance(0.4) : null, [dinner]: Math.floor(dice.roll() * 3) }, at(day));
  }
  return { db, id };
}
const everything = (db: DatabaseSync): unknown => ['theories', 'questions', 'theory_questions', 'turns', 'answers', 'calls'].map((t) => db.prepare(`SELECT * FROM ${t}`).all());

test('every answer is a leaf, and a proven link is proven from the day the engine knew', () => {
  const { db, id } = live(40);
  const loaded = loadTheory(db, id);
  const tree = treeOverTime(db, loaded, at(40, 22));
  assert.equal(tree.age, 40);
  assert.deepEqual(tree.branches.map((b) => [b.name, b.colour]), [['Reels', 0], ['Tired', 1], ['Dinner', 2]]);
  for (const b of tree.branches) assert.equal(b.leaves.length, (db.prepare('SELECT COUNT(*) AS n FROM answers WHERE question_id = ? AND value IS NOT NULL').get(b.id) as { n: number }).n);
  assert.equal(tree.branches[1].leaves.length, 32);
  assert.ok(tree.branches.every((b) => b.leaves.every((age) => age >= 1 && age <= 40)));

  const stage = learn(loaded, loaded.targets[0], history(db, loaded)).engine.links().find((l) => l.clue === loaded.clues[0].id)!.stage;
  assert.equal(stage, 'link');
  assert.equal(tree.branches[0].proven.at(-1)![1], null);
  // The same data up to the day before must not have it yet.
  const from = tree.branches[0].proven[0][0];
  const before = live(from - 1);
  assert.deepEqual(treeOverTime(before.db, loadTheory(before.db, before.id), at(from - 1, 22)).branches[0].proven, []);
});

test('a clue keeps its colour while others come and go', () => {
  const { db, id } = live(2);
  const [, reels, tired, dinner] = ids(db, id);
  assert.deepEqual(colours(db, id), { [reels]: 0, [tired]: 1, [dinner]: 2 });
  removeClue(db, id, reels);
  assert.deepEqual([colours(db, id)[tired], colours(db, id)[dinner]], [1, 2]);
  for (const name of ['Coffee', 'Rain', 'Stress']) addClue(db, id, { name, type: 'yes_no' }, at(3));
  const now = loadTheory(db, id).clues.map((c) => colours(db, id)[Number(c.id)]);
  assert.equal(new Set(now).size, 5, 'five clues never share one');
  assert.deepEqual(now.slice(0, 2), [1, 2]);
  removeClue(db, id, tired);
  putBack(db, id, reels, 'clue');
  const after = loadTheory(db, id).clues.map((c) => colours(db, id)[Number(c.id)]);
  assert.equal(new Set(after).size, 5);
});

test('the days behind a link are split fairly and averaged right', () => {
  const { db, id } = live(40);
  const loaded = loadTheory(db, id);
  const [exercise, reels, tired, dinner] = ids(db, id);
  const { links } = theoryMap(db, id, at(40, 22));
  const answers = days(db, loaded).map((d) => d.answers);
  const next = linkDays(db, loaded, reels, exercise, 'next', links)!;
  const pairs = answers.slice(1).map((a, i) => [answers[i][reels], a[exercise]]);
  assert.equal(next.groups[0].values.length + next.groups[1].values.length, pairs.length);
  assert.ok(Math.abs(next.groups[0].values.length - next.groups[1].values.length) <= 8);
  const cut = Math.min(...pairs.map(([r]) => r).filter((r) => pairs.filter(([x]) => x >= r).length === next.groups[0].values.length));
  const average = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;
  assert.ok(Math.abs(next.groups[0].mean! - average(pairs.filter(([r]) => r >= cut).map(([, e]) => e))) < 1e-9);
  assert.ok(Math.abs(next.difference! - (next.groups[0].mean! - next.groups[1].mean!)) < 1e-9);
  assert.ok(next.difference! < -10 && next.stage === 'link');

  const same = linkDays(db, loaded, tired, exercise, 'same', links)!;
  assert.deepEqual(same.groups.map((g) => [g.name, g.values.length]), [['yes', answers.filter((a) => a[tired] === 1).length], ['no', answers.filter((a) => a[tired] === 0).length]]);
  assert.deepEqual(linkDays(db, loaded, dinner, exercise, 'next', links)!.groups.map((g) => g.name), ['home', 'out', 'skipped']);
  assert.equal(linkDays(db, loaded, exercise, exercise, 'next', links), undefined);
});

test('shares are shown for results that are not numbers', () => {
  const { db } = open();
  const id = createTheory(db, { pace: 'each_time', targets: [{ name: 'Passed', type: 'yes_no' }], clues: [{ name: 'Marks', type: 'number' }] }, at(1));
  const [passed, marks] = ids(db, id);
  for (let i = 1; i <= 8; i++) {
    // The very first time everything is asked at once. After that the clues come first.
    const all: Record<number, number> = { [marks]: i * 10, [passed]: i > 4 ? 1 : 0 };
    for (let left = true; left; ) {
      const { visit } = cardState(db, id, at(i));
      settle(db, id, visit!.at, Object.fromEntries(visit!.asks.map((a) => [a.id, all[a.id]])), at(i));
      left = visit!.asks.every((a) => a.id !== passed);
    }
  }
  const view = linkDays(db, loadTheory(db, id), marks, passed, 'entry', theoryMap(db, id, at(9)).links)!;
  assert.deepEqual([view.outcome, view.groups.map((g) => g.mean), view.difference], [{ value: 1, name: 'yes' }, [1, 0], 1]);
  assert.equal(treeOverTime(db, loadTheory(db, id), at(9)).age, 8);
});

test('bubbles take their steps from past answers, or from the unit at first', () => {
  const q = (unit: string): Question => ({ id: '1', name: 'X', type: 'number', unit });
  assert.deepEqual(scaleOf(q('min'), []), { min: 0, max: 120, step: 5, recent: [] });
  assert.deepEqual(scaleOf(q('hours'), [7]), { min: 0, max: 12, step: 0.5, recent: [7] });
  assert.deepEqual(scaleOf(q('cups'), []), { min: 0, max: 10, step: 1, recent: [] });
  const money = scaleOf(q('rupees'), [1000, 1150, 900, 2000, 1450]);
  assert.deepEqual([money.min, money.step, money.max >= 2000], [0, 50, true]);
  assert.equal(scaleOf(q('cups'), [1, 2, 0, 3, 2, 1, 1]).step, 1);
  assert.ok(scaleOf(q('degrees'), [-4, 2, 5, -1]).min <= -4);
  assert.deepEqual(scaleOf({ id: '1', name: 'X', type: 'yes_no' }, [1, 1, 0]).counts, [1, 2]);
});

test('looking at any picture saves nothing, and the forest notices every change', () => {
  const { db, id } = live(20);
  const now = at(20, 22);
  forest(db, now);
  const before = everything(db);
  const loaded = loadTheory(db, id);
  forest(db, now);
  insideView(db, loaded, now);
  paints(db, [loaded]);
  dueToday(db, now);
  assert.deepEqual(everything(db), before);

  const [exercise, reels] = ids(db, id);
  assert.equal(forest(db, now)[0].branches.length, 3);
  removeClue(db, id, reels);
  assert.equal(forest(db, now)[0].branches.length, 2);
  setArchived(db, id, true);
  assert.equal(forest(db, now)[0].paused, true);
  setArchived(db, id, false);
  const [first] = days(db, loadTheory(db, id));
  correct(db, id, first.turn, exercise, 999);
  assert.equal(days(db, loadTheory(db, id))[0].answers[exercise], 999);
});

test('home says what is still to do', () => {
  const { db, id } = live(5);
  assert.equal(dueToday(db, at(5, 22)), null);
  assert.equal(dueToday(db, at(6))!.words, 'Day done');
  assert.equal(dueToday(db, at(7))!.words, 'Fill in Saturday');
  assert.equal(insideView(db, loadTheory(db, id), at(5, 22)).when, 'tomorrow');
  assert.equal(dueToday(open().db, at(1)), null);
});
