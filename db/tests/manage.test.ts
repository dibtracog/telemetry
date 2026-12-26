import assert from 'node:assert/strict';
import type { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { theoryMap } from '../insights.ts';
import { addTarget, deleteTheory, editQuestion, managed, putBack, removeTarget, renameTheory } from '../manage.ts';
import { addClue, createTheory, findTheory, loadTheory, removeClue, setArchived, type NewTheory } from '../theories.ts';
import { cardState, settle, theoryPage, type CardState } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const at = (day: number): Date => new Date(2027, 2, day, 21);
const evenings: NewTheory = {
  pace: 'daily',
  targets: [{ name: 'Exercise', type: 'number', unit: 'minutes', win: 'higher' }, { name: 'Mood', type: 'pick_one', options: ['bad', 'fine', 'good'] }],
  clues: [{ name: 'Being tired', type: 'yes_no' }, { target: 0 }],
};
const exams: NewTheory = { pace: 'each_time', targets: [{ name: 'Pass', type: 'yes_no', win: 'yes' }], clues: [{ name: 'Studied', type: 'number', unit: 'hours' }] };

function answer(db: DatabaseSync, now: Date, value: number, theory: number | null = null): CardState {
  const { visit } = cardState(db, theory, now);
  return settle(db, theory, visit!.at, Object.fromEntries(visit!.asks.map((a) => [a.id, value])), now).state;
}
function start(theory: NewTheory, times = 0): { db: DatabaseSync; id: number } {
  const { db } = open();
  const id = createTheory(db, theory, at(1));
  for (let i = 1; i <= times; i++) answer(db, at(i), i % 2, theory.pace === 'daily' ? null : id);
  return { db, id };
}
const idOf = (db: DatabaseSync, theory: number, name: string): number => Number([...loadTheory(db, theory).targets, ...loadTheory(db, theory).clues].find((q) => q.name === name)!.id);
const rows = (db: DatabaseSync, table: string): unknown[] => db.prepare(`SELECT * FROM ${table}`).all();

test('editing changes the words, and no answer or call', () => {
  const { db, id } = start(evenings, 5);
  const [answers, calls] = [rows(db, 'answers'), rows(db, 'calls')];
  const exercise = idOf(db, id, 'Exercise');
  editQuestion(db, id, exercise, { name: 'Workout', question: 'Exercise: how many minutes?', unit: 'minutes', win: 'lower' });
  editQuestion(db, id, idOf(db, id, 'Mood'), { name: 'Mood', question: 'How did it feel?', options: ['awful', 'fine', 'great'] });
  const { name, targets, clues } = loadTheory(db, id);
  assert.deepEqual(targets.map((t) => [t.name, t.wording, t.win, t.options]), [['Workout', 'Workout: how many minutes?', 'lower', undefined], ['Mood', 'How did it feel?', 'none', ['awful', 'fine', 'great']]]);
  assert.ok(clues.some((c) => c.name === 'Workout'), 'the same question as a clue follows');
  assert.equal(name, 'Workout, Mood', 'a theory named after its targets follows too');
  assert.deepEqual([rows(db, 'answers'), rows(db, 'calls')], [answers, calls]);
});

test("a name you chose stays, and your AI's sayings go only when the name does", () => {
  const { db, id } = start({ ...exams, name: 'My exams', targets: [{ ...exams.targets[0], sayings: { yes: 'You will pass this time.', no: 'No pass this time.' } }] });
  const pass = idOf(db, id, 'Pass');
  editQuestion(db, id, pass, { name: 'Pass', question: 'Did you pass?', win: 'yes' });
  assert.equal(loadTheory(db, id).targets[0].sayings?.yes, 'You will pass this time.');
  editQuestion(db, id, pass, { name: 'Good mark', question: 'Did you pass?', win: 'yes' });
  assert.deepEqual([loadTheory(db, id).name, loadTheory(db, id).targets[0].sayings], ['My exams', undefined]);
  renameTheory(db, id, '  Exams  this year ');
  assert.equal(loadTheory(db, id).name, 'Exams this year');
  assert.throws(() => renameTheory(db, id, ' '), /missing/);
});

test('what answers mean can only change before there are any', () => {
  const { db, id } = start(evenings);
  const [exercise, mood] = [idOf(db, id, 'Exercise'), idOf(db, id, 'Mood')];
  editQuestion(db, id, exercise, { name: 'Exercise', unit: 'hours' });
  editQuestion(db, id, exercise, { name: 'Exercise', unit: 'minutes' });
  answer(db, at(1), 1);
  const before = JSON.stringify(loadTheory(db, id));
  assert.throws(() => editQuestion(db, id, exercise, { name: 'Exercise', unit: 'hours' }), /unit of "Exercise" can't change/);
  for (const options of [['bad', 'fine'], ['good', 'fine', 'bad'], ['bad', 'fine', 'good', 'great']]) assert.throws(() => editQuestion(db, id, mood, { name: 'Mood', options }), /can be renamed, but not/);
  assert.throws(() => editQuestion(db, id, mood, { name: 'Being tired', options: ['bad', 'fine', 'good'] }), /same name/);
  assert.throws(() => editQuestion(db, id, 999, { name: 'X' }), /no longer part/);
  assert.equal(JSON.stringify(loadTheory(db, id)), before, 'a refused edit leaves nothing behind');
});

test('a target can be removed, put back, and added, but never the last one', () => {
  const { db, id } = start(evenings, 4);
  const exercise = idOf(db, id, 'Exercise');
  const answers = rows(db, 'answers').length;
  removeTarget(db, id, exercise);
  assert.deepEqual([loadTheory(db, id).name, loadTheory(db, id).targets.length, loadTheory(db, id).clues.map((c) => c.name)], ['Mood', 1, ['Being tired']]);
  assert.throws(() => removeTarget(db, id, idOf(db, id, 'Mood')), /all this theory predicts/);
  assert.deepEqual(managed(db)[0].removed, [{ id: exercise, name: 'Exercise', role: 'target' }]);
  assert.deepEqual(cardState(db, null, at(5)).visit!.asks.map((a) => a.name), ['Mood', 'Being tired']);
  theoryMap(db, id, at(5));
  putBack(db, id, exercise, 'target');
  assert.equal(rows(db, 'answers').length, answers);
  assert.equal(theoryPage(db, id).entries[0].answers.filter((a) => a.value !== null).length, 3);
  addTarget(db, id, { name: 'Study', type: 'number' }, at(5));
  assert.throws(() => addTarget(db, id, { name: 'Sleep', type: 'number' }), /3 things at most/);
  answer(db, at(5), 1);
  assert.equal(cardState(db, null, at(6)).calls.length, 3);
});

test('a removed clue can be put back with its answers', () => {
  const { db, id } = start(exams, 4);
  const studied = idOf(db, id, 'Studied');
  removeClue(db, id, studied);
  addClue(db, id, { name: 'studied', type: 'yes_no' });
  assert.throws(() => putBack(db, id, studied, 'clue'), /same name/);
  removeClue(db, id, idOf(db, id, 'studied'));
  putBack(db, id, studied, 'clue');
  assert.deepEqual(loadTheory(db, id).clues.map((c) => c.id), [String(studied)]);
});

test('deleting takes exactly one theory with it, and calls are locked again', () => {
  const { db, id } = start(evenings, 4);
  const other = createTheory(db, { pace: 'daily', targets: [{ name: 'Spending', type: 'number' }], clues: [{ existing: idOf(db, id, 'Being tired') }] }, at(5));
  const exam = createTheory(db, exams, at(5));
  for (const day of [5, 6]) answer(db, at(day), 1);
  for (const day of [5, 6, 7]) answer(db, at(day), 1, exam);
  setArchived(db, other, true);
  const left = (theory: number): string => JSON.stringify([loadTheory(db, theory), theoryPage(db, theory), rows(db, 'calls').filter((c) => (c as { theory_id: number }).theory_id === theory)]);
  const others = [left(other), left(exam)];
  const lock = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'calls_are_kept'").get();
  const promised = managed(db).find((t) => t.id === id)!;
  const before = [rows(db, 'answers').length, rows(db, 'calls').length];

  deleteTheory(db, id);
  assert.equal(findTheory(db, String(id)), undefined);
  assert.deepEqual([left(other), left(exam)], others, 'a shared clue keeps every answer, even for a stopped theory');
  assert.deepEqual([before[0] - rows(db, 'answers').length, before[1] - rows(db, 'calls').length], [promised.answers, promised.calls], 'it takes what the screen said');
  assert.deepEqual(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'calls_are_kept'").get(), lock);
  assert.throws(() => db.exec('DELETE FROM calls'), /never be deleted/);

  deleteTheory(db, exam);
  deleteTheory(db, other);
  assert.deepEqual(['theories', 'questions', 'theory_questions', 'answers', 'calls'].map((t) => rows(db, t).length), [0, 0, 0, 0, 0]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.throws(() => deleteTheory(db, id), RangeError);
  const again = createTheory(db, evenings, at(8));
  assert.ok(answer(db, at(8), 1).calls.length, 'starting over the same evening works');
  assert.equal(again, loadTheory(db, again).id);
});
