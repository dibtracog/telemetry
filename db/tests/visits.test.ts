import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { replay } from '../../engine/engine.ts';
import { Dice, tiredUser } from '../../engine/tests/fakes.ts';
import type { Turn } from '../../engine/types.ts';
import { dayName, dayOf } from '../days.ts';
import { addClue, createTheory, leftRightTheory, loadTheory, removeClue, setArchived, type NewTheory } from '../theories.ts';
import { cardState, correct, settle, skipMissing, Stale, theoryPage, type CardState, type Settled } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
/** 1 March 2027 is a Monday. */
const at = (day: number, hour = 21): Date => new Date(2027, 2, day, hour);
const exercise: NewTheory = {
  pace: 'daily',
  targets: [{ name: 'Exercise', type: 'number', unit: 'minutes', win: 'higher' }],
  clues: [{ name: 'Being tired', type: 'yes_no' }, { name: 'Sleep', type: 'number', unit: 'hours' }],
};

function start(theory: NewTheory = exercise, day = 1): { db: DatabaseSync; id: number } {
  const { db } = open();
  return { db, id: createTheory(db, theory, at(day)) };
}
const ids = (state: CardState): number[] => state.visit!.asks.map((a) => a.id);
/** Answers whatever is asked, in order. */
function answer(db: DatabaseSync, now: Date, values: (number | null)[], theory: number | null = null): Settled {
  const { visit } = cardState(db, theory, now);
  return settle(db, theory, visit!.at, Object.fromEntries(visit!.asks.map((a, i) => [a.id, values[i] ?? null])), now);
}
const count = (db: DatabaseSync, table: string): number => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

test('the day ends at 4 am', () => {
  assert.equal(dayOf(at(2, 3)), '2027-03-01');
  assert.equal(dayOf(at(2, 4)), '2027-03-02');
  assert.equal(dayOf(new Date(2027, 0, 1, 1)), '2026-12-31');
  assert.equal(dayName('2027-03-01'), 'Monday 1 March');
});

test('a first evening: answers, then a call for tomorrow', () => {
  const { db } = start();
  const before = cardState(db, null, at(1));
  assert.deepEqual([before.mode, before.calls.length, before.visit!.title], ['wait', 0, 'Monday 1 March']);
  assert.deepEqual(before.visit!.asks.map((a) => a.wording), ['Exercise: how many minutes?', 'Being tired: yes or no?', 'Sleep: how many hours?']);
  const { reveals, state } = answer(db, at(1), [30, 1, 7]);
  assert.equal(reveals[0].sentence, 'Noted. 30 minutes, and there was no call to beat.');
  assert.deepEqual([state.mode, state.about, state.visit, state.calls.length], ['done', 'Tuesday 2 March', null, 1]);
  assert.match(state.calls[0].sentence, /tomorrow/);
  assert.equal(state.calls[0].reason, "I barely know you, but I'm calling it.");
});

test('the next day it says "today", waits, and then judges the call', () => {
  const { db } = start();
  answer(db, at(1), [30, 1, 7]);
  const morning = cardState(db, null, at(2, 9));
  assert.equal(morning.mode, 'wait');
  assert.match(morning.calls[0].sentence, /today/);
  const { reveals, state } = answer(db, at(2), [500, 0, 7]);
  assert.ok(reveals[0].call);
  assert.equal(state.calls[0].record.calls, 1);
  assert.equal(count(db, 'calls'), 2);
});

test('missing an evening: until noon you still answer for last night and get a call for today', () => {
  const { db } = start();
  answer(db, at(1), [30, 1, 7]);
  assert.equal(cardState(db, null, at(3, 9)).mode, 'ask');
  const { state } = answer(db, at(3, 9), [20, 0, 8]);
  assert.deepEqual([state.mode, state.about, state.calls.length], ['wait', 'Wednesday 3 March', 1]);
  assert.match(state.calls[0].sentence, /today/);
});

test('after noon, today gets no call, but it can still be answered tonight', () => {
  const { db } = start();
  answer(db, at(1), [30, 1, 7]);
  const { reveals, state } = answer(db, at(3, 13), [20, 0, 8]);
  assert.ok(reveals[0].call, 'the call for the missed evening was made in time, so it counts');
  assert.deepEqual([state.mode, state.about, state.calls.length], ['wait', 'Wednesday 3 March', 0]);
  const evening = answer(db, at(3), [25, 0, 8]);
  assert.equal(evening.reveals[0].call, undefined);
  assert.deepEqual([evening.state.about, evening.state.calls[0].record.calls], ['Thursday 4 March', 1]);
});

test('missing several days: the old call waits, then up to 7 days can be filled in without counting', () => {
  const { db } = start();
  answer(db, at(1), [30, 1, 7]);
  const first = cardState(db, null, at(6));
  assert.deepEqual([first.mode, first.visit!.title], ['ask', 'Tuesday 2 March']);
  let state = answer(db, at(6), [30, 1, 7]).state;
  assert.deepEqual([state.mode, state.missing], ['missing', ['Wednesday 3 March', 'Thursday 4 March', 'Friday 5 March']]);
  const filled = answer(db, at(6), [45, 0, 7]);
  assert.deepEqual([filled.reveals, filled.state.missing.length], [[], 2]);
  state = skipMissing(db, at(6));
  assert.deepEqual([state.mode, state.about, state.calls.length], ['wait', 'Saturday 6 March', 0]);
  state = answer(db, at(6), [45, 0, 7]).state;
  assert.equal(state.calls[0].record.calls, 1);
  assert.equal((db.prepare('SELECT SUM(late) AS n FROM answers').get() as { n: number }).n, 3);
  // A month away: only the last 7 days are offered.
  answer(db, at(31), [10, 0, 7]);
  state = cardState(db, null, at(31));
  assert.deepEqual([state.missing.length, state.missing[0]], [7, 'Wednesday 24 March']);
});

test('skipped questions are left out, and a skipped clue has no effect', () => {
  const { db, id } = start();
  answer(db, at(1), [30, 1, 7]);
  const { reveals, state } = answer(db, at(2), [null, 1, null]);
  assert.deepEqual([reveals.length, state.calls.length, state.calls[0].record.calls], [0, 1, 0]);
  answer(db, at(3), [null, null, null]);
  assert.deepEqual(theoryPage(db, id).entries.map((e) => e.answers.map((a) => a.value)), [[null, null, null], [null, 1, null], [30, 1, 7]]);
});

test('a correction relearns and rechecks the result, but never changes a call', () => {
  const { db, id } = start();
  answer(db, at(1), [30, 1, 7]);
  answer(db, at(2), [300, 0, 7]);
  const frozen = JSON.stringify(db.prepare('SELECT * FROM calls').all());
  const page = theoryPage(db, id);
  const [target] = page.targets;
  const { side, line } = JSON.parse((db.prepare('SELECT claim FROM calls ORDER BY id LIMIT 1').get() as { claim: string }).claim) as { side: string; line: number };
  for (const [value, hit] of [[line + 1, side === 'over'], [line - 1, side === 'under']] as const) {
    correct(db, id, page.entries[0].turn, target.id, value);
    assert.equal(theoryPage(db, id).entries[0].calls[0].hit, hit);
  }
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM calls').all()), frozen);
  assert.equal(count(db, 'answers WHERE corrected_at IS NOT NULL'), 1);
  assert.throws(() => correct(db, id, page.entries[0].turn, target.id, Number.NaN), /isn't possible/);
  assert.throws(() => correct(db, id, 9999, target.id, 1), /can't be changed/);
});

test('one visit covers all daily theories, and a shared question is asked once', () => {
  const { db } = start();
  answer(db, at(1), [30, 1, 7]);
  const tired = loadTheory(db, 1).clues[0];
  createTheory(db, { pace: 'daily', targets: [{ name: 'Study', type: 'number', unit: 'hours' }], clues: [{ existing: Number(tired.id) }, { name: 'Coffee', type: 'yes_no' }] }, at(1, 22));
  // Today is already done, so the new theory can join in and asks only what is new.
  const joining = cardState(db, null, at(1, 22));
  assert.deepEqual([joining.mode, joining.visit!.asks.map((a) => a.name)], ['first', ['Study', 'Coffee']]);
  const after = answer(db, at(1, 22), [2, 1]);
  assert.deepEqual([after.state.mode, after.state.calls.map((c) => c.name)], ['done', ['Exercise', 'Study']]);
  const next = cardState(db, null, at(2));
  assert.deepEqual(next.visit!.asks.map((a) => a.name), ['Exercise', 'Study', 'Being tired', 'Sleep', 'Coffee']);
  assert.equal(answer(db, at(2), [30, 2, 1, 7, 0]).reveals.length, 2);
});

test('a target can be a clue for another target', () => {
  const { db, id } = start({ pace: 'daily', targets: [{ name: 'Exercise', type: 'number', unit: 'minutes' }, { name: 'Study', type: 'number', unit: 'hours' }], clues: [{ target: 0 }] });
  assert.equal(ids(cardState(db, null, at(1))).length, 2);
  // Study is always a fifteenth of the exercise of the day before.
  let before = 30;
  for (let day = 1; day <= 25; day++) {
    const now = (day * 37) % 91;
    answer(db, at(day), [now, before / 15]);
    before = now;
  }
  assert.ok(db.prepare("SELECT 1 FROM calls WHERE question_id = ? AND reason LIKE '%\"kind\":\"link\"%'").get(Number(loadTheory(db, id).targets[1].id)));
});

test('clues can come and go, and old reasons still know their names', () => {
  const { db, id } = start();
  answer(db, at(1), [30, 1, 7]);
  const [tired, sleep] = loadTheory(db, id).clues;
  removeClue(db, id, Number(tired.id));
  addClue(db, id, { name: 'Rain', type: 'yes_no' });
  assert.deepEqual(cardState(db, null, at(2)).visit!.asks.map((a) => a.name), ['Exercise', 'Sleep', 'Rain']);
  assert.deepEqual(loadTheory(db, id).oldClues.map((c) => c.name), ['Being tired']);
  assert.equal(answer(db, at(2), [30, 7, 0]).state.calls.length, 1);
  assert.throws(() => addClue(db, id, { existing: Number(sleep.id) }), /already/);
  assert.throws(() => addClue(db, id, { name: 'sleep', type: 'yes_no' }), /same name/);
  assert.equal(loadTheory(db, id).clues.length, 2);
});

test('stopping a theory keeps its data, and it can come back', () => {
  const { db, id } = start();
  answer(db, at(1), [30, 1, 7]);
  setArchived(db, id, true);
  assert.deepEqual([cardState(db, null, at(2)).mode, count(db, 'answers')], ['done', 3]);
  // A theory made later is not asked about the day the old one left open.
  createTheory(db, { ...exercise, clues: [] }, at(20));
  const state = cardState(db, null, at(20));
  assert.deepEqual([state.mode, state.visit!.title, state.visit!.asks.length], ['wait', 'Saturday 20 March', 1]);
  setArchived(db, id, false);
  assert.equal(cardState(db, null, at(20)).visit!.asks.length, 4);
  assert.throws(() => setArchived(db, leftRightTheory(db).id, true), /always stays/);
});

const exam: NewTheory = {
  pace: 'each_time',
  targets: [{ name: 'Pass', type: 'yes_no', win: 'yes' }],
  clues: [{ name: 'Marks', type: 'number' }, { name: 'Attendance', type: 'number' }],
};

test('separate entries: the first is asked at once, then clues come first, then the call, then the result', () => {
  const { db, id } = start(exam);
  assert.equal(cardState(db, null, at(1)).mode, 'done');
  const names = (state: CardState): string[] => state.visit!.asks.map((a) => a.name);
  const empty = cardState(db, id, at(1));
  assert.deepEqual([empty.mode, empty.visit!.title, names(empty)], ['wait', 'Entry 1', ['Marks', 'Attendance', 'Pass']]);

  const first = answer(db, at(1), [40, 80, 1], id);
  assert.deepEqual([first.state.mode, first.state.visit!.title, names(first.state), first.state.calls.length], ['clues', 'Entry 2', ['Marks', 'Attendance'], 0]);

  // Any moment will do, even months later.
  const called = answer(db, at(90), [30, 80], id);
  assert.deepEqual([called.reveals.length, called.state.mode, called.state.visit!.title, names(called.state)], [0, 'wait', 'Entry 2', ['Pass']]);
  assert.match(called.state.calls[0].sentence, /this time/);
  const revealed = answer(db, at(91), [0], id);
  assert.ok(revealed.reveals[0].call);
  assert.equal(revealed.reveals[0].call.record.calls, 1);
  assert.equal(revealed.state.visit!.title, 'Entry 3');
});

test("an entry's own clues predict its result, exactly as the engine does", () => {
  const { db, id } = start(exam);
  const dice = new Dice(5);
  const past: Turn[] = [];
  let [app, usual] = [0, 0];
  for (let n = 1; n <= 80; n++) {
    const [marks, attendance] = [Math.round(15 + dice.roll() * 80), Math.round(60 + dice.roll() * 38)];
    const pass = marks >= 40 && attendance >= 75 ? 1 : 0;
    if (n === 1) answer(db, at(1), [marks, attendance, pass], id);
    else {
      answer(db, at(1), [marks, attendance], id);
      const { call } = answer(db, at(1), [pass], id).reveals[0];
      ({ hits: app, usualHits: usual } = call!.record);
    }
    const { targets, clues } = loadTheory(db, id);
    past.push({ clues: { [clues[0].id]: marks, [clues[1].id]: attendance }, results: { [targets[0].id]: pass } });
  }
  const { targets, clues } = loadTheory(db, id);
  const expected = replay(targets[0], clues, 'each_time', past).past.map((p) => [p.call.claim, p.call.sure]);
  const saved = (db.prepare('SELECT claim, sure FROM calls ORDER BY id').all() as { claim: string; sure: number }[]).map((c) => [JSON.parse(c.claim), c.sure]);
  assert.deepEqual(saved, expected);
  assert.ok(app > usual + 8, `app ${app}, usual ${usual}`);
});

test('skipping the clues still gets a call, and a second tab cannot skip the result by accident', () => {
  const { db, id } = start(exam);
  answer(db, at(1), [40, 80, 1], id);
  const { visit } = cardState(db, id, at(1));
  const skip = Object.fromEntries(visit!.asks.map((a) => [a.id, null]));
  assert.equal(settle(db, id, visit!.at, { ...skip, [visit!.asks[0].id]: 50 }, at(1)).state.calls.length, 1);
  assert.throws(() => settle(db, id, visit!.at, skip, at(1)), Stale);
  assert.deepEqual(cardState(db, id, at(1)).visit!.asks.map((a) => a.name), ['Pass']);
  answer(db, at(1), [1], id);
  const none = answer(db, at(1), [null, null], id);
  assert.deepEqual([none.state.mode, none.state.calls.length, none.state.visit!.title], ['wait', 1, 'Entry 3']);
});

test('separate entries without clues keep their call ready, and a result used as a clue comes from the entry before', () => {
  const { db, id } = start({ ...exam, targets: [...exam.targets, { name: 'Fun', type: 'yes_no' }], clues: [{ target: 1 }] });
  answer(db, at(1), [1, 0], id);
  const { mode, calls, visit } = cardState(db, id, at(1));
  assert.deepEqual([mode, calls.length, visit!.asks.map((a) => a.name)], ['wait', 2, ['Pass', 'Fun']]);
});

test('an entry already called before its clues were asked still gets both, and the old call stays', () => {
  const { db, id } = start({ ...exam, clues: [] });
  answer(db, at(1), [1], id);
  const before = db.prepare('SELECT * FROM calls').all();
  assert.equal(before.length, 1);
  addClue(db, id, exam.clues[0], at(1));
  const state = cardState(db, id, at(1));
  assert.deepEqual([state.mode, state.visit!.asks.map((a) => a.name)], ['wait', ['Marks', 'Pass']]);
  assert.ok(answer(db, at(1), [60, 1], id).reveals[0].call);
  assert.deepEqual(db.prepare('SELECT * FROM calls WHERE id = 1').all(), before);
});

test('an odd value is recognised once there are results to compare with', () => {
  const { db } = start();
  assert.equal(cardState(db, null, at(1)).visit!.asks[0].expected, undefined);
  [20, 35, 45].forEach((v, i) => answer(db, at(1 + i), [v, 0, 7]));
  const [low, high] = cardState(db, null, at(4)).visit!.asks[0].expected!;
  assert.ok(low === 0 && high >= 60 && high < 300);
});

test('answering twice, or with something impossible, changes nothing', () => {
  const { db } = start();
  const { visit } = cardState(db, null, at(1));
  const [a, b] = visit!.asks;
  for (const bad of [{ [b.id]: 2 }, { [a.id]: 'thirty' }, { [a.id]: Infinity }, { 999: 1 }]) assert.throws(() => settle(db, null, visit!.at, bad, at(1)), /possible/);
  assert.equal(count(db, 'answers'), 0);
  settle(db, null, visit!.at, { [a.id]: 30 }, at(1));
  assert.throws(() => settle(db, null, visit!.at, { [a.id]: 40 }, at(1)), Stale);
  assert.equal(count(db, 'answers'), 1);
});

test('a theory that makes no sense is refused, and nothing of it is kept', () => {
  const { db } = open();
  const target = exercise.targets[0];
  const refused: [Partial<NewTheory>, RegExp][] = [
    [{ targets: [] }, /something to predict/],
    [{ targets: [{ ...target, name: ' ' }] }, /missing/],
    [{ targets: [{ ...target, name: 'x'.repeat(41) }] }, /too long/],
    [{ targets: [target, target, target, target] }, /3 things at most/],
    [{ targets: [target, target] }, /same name/],
    [{ targets: [{ name: 'Mood', type: 'pick_one', options: ['good'] }] }, /2 to 6/],
    [{ targets: [{ name: 'Mood', type: 'pick_one', options: ['good', 'Good'] }] }, /same option/],
    [{ targets: [{ ...target, win: 'yes' }] }, /doesn't fit/],
    [{ clues: Array.from({ length: 6 }, (_, i) => ({ name: `c${i}`, type: 'yes_no' as const })) }, /5 clues/],
    [{ clues: [{ existing: 77 }] }, /no longer available/],
    [{ pace: 'quick' as 'daily' }, /how often/],
  ];
  for (const [change, message] of refused) assert.throws(() => createTheory(db, { ...exercise, ...change }), message);
  assert.deepEqual([count(db, 'theories'), count(db, 'questions'), count(db, 'theory_questions')], [0, 0, 0]);
});

test('60 evenings match the engine exactly and stay quick', (t) => {
  const { db, id } = start({ ...exercise, clues: [exercise.clues[0]] });
  // Turns from the fake user hold the clue next to its result. Here it is answered the evening before.
  const turns = tiredUser(3, 60, () => 18);
  let ms = 0;
  turns.forEach((turn, i) => {
    const begin = performance.now();
    answer(db, new Date(2027, 2, 1 + i, 21), [turn.results.exercise!, turns[i + 1]?.clues.tired ?? null]);
    ms = performance.now() - begin;
  });
  const { targets, clues } = loadTheory(db, id);
  const same = turns.map((turn, i) => ({ clues: { [clues[0].id]: i ? turn.clues.tired : undefined }, weekday: (i + 1) % 7, results: { [targets[0].id]: turn.results.exercise } }));
  const { past } = replay(targets[0], clues, 'daily', same);
  const saved = db.prepare('SELECT claim, sure FROM calls ORDER BY id').all() as { claim: string; sure: number }[];
  assert.deepEqual(saved.slice(0, 59), past.map((p) => Object.assign(Object.create(null), { claim: JSON.stringify(p.call.claim), sure: p.call.sure })));
  assert.ok(theoryPage(db, id).entries.length === 14);
  t.diagnostic(`${ms.toFixed(0)} ms for the last visit`);
  assert.ok(ms < 500);
});
