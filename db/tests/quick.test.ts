import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { replay } from '../../engine/engine.ts';
import { leftRight, taps } from '../../engine/tests/fakes.ts';
import { openDatabase } from '../open.ts';
import { answerQuick, quickState, StaleTurn, type QuickState } from '../quick.ts';
import { leftRightTheory } from '../theories.ts';

const folder = mkdtempSync(join(tmpdir(), 'telemetry-test-'));
const opened: DatabaseSync[] = [];
let files = 0;
const open = (path = join(folder, `${files++}.db`)): { db: DatabaseSync; path: string; theory: number } => {
  const db = openDatabase(path);
  opened.push(db);
  return { db, path, theory: leftRightTheory(db).id };
};
after(() => {
  for (const db of opened) if (db.isOpen) db.close();
  rmSync(folder, { recursive: true });
});

const switcher = (seed: number, count: number): number[] => taps(seed, count, (p) => (p.length ? (p.at(-1) ? 0.3 : 0.7) : 0.5)).map((t) => t.results.side!);
const play = (db: DatabaseSync, theory: number, picks: number[]): QuickState => {
  let state = quickState(db, theory);
  for (const pick of picks) state = answerQuick(db, theory, state.turn, pick);
  return state;
};

test('it opens ready to play, with one theory however often it starts', () => {
  const { db, path, theory } = open();
  const state = quickState(db, theory);
  assert.deepEqual([state.number, state.sealed, state.last, state.options], [1, null, null, ['left', 'right']]);
  db.close();
  assert.equal(open(path).theory, theory);
});

test('closing and reopening keeps everything, including the sealed call', () => {
  const { db, path, theory } = open();
  const before = play(db, theory, switcher(1, 30));
  db.close();
  assert.deepEqual(quickState(open(path).db, theory), before);
});

test('saved calls match the engine exactly', () => {
  const { db, theory } = open();
  const picks = switcher(2, 120);
  const state = play(db, theory, picks);
  const target = { ...leftRight, id: 'side' };
  const { past } = replay(target, [], 'quick', picks.map((side) => ({ clues: {}, results: { side } })));
  assert.equal(state.record.calls, 119);
  assert.equal(state.record.hits, past.filter((p) => p.hit).length);
  assert.equal(state.record.usualHits, past.filter((p) => p.usualHit).length);
  const saved = db.prepare('SELECT sure FROM calls ORDER BY id').all() as { sure: number }[];
  assert.deepEqual(saved.slice(0, 119).map((c) => c.sure), past.map((p) => p.call.sure));
});

test('reopening halfway gives the same calls as playing straight through', () => {
  const picks = switcher(3, 60);
  const a = open();
  const straight = play(a.db, a.theory, picks);
  const b = open();
  play(b.db, b.theory, picks.slice(0, 25));
  b.db.close();
  const again = open(b.path);
  assert.deepEqual(play(again.db, again.theory, picks.slice(25)), straight);
});

test('the waiting call is sealed: its side never leaves the server before the answer', () => {
  const { db, theory } = open();
  const state = play(db, theory, switcher(4, 40));
  const waiting = db.prepare('SELECT claim, sentence FROM calls WHERE turn_id = ?').get(state.turn) as { claim: string; sentence: string };
  assert.ok(waiting.claim);
  assert.equal(typeof state.sealed, 'number');
  assert.ok(!JSON.stringify(state).includes(waiting.sentence));
  assert.ok(state.tape.every((r) => r.number < state.number));
  assert.ok(state.last!.number < state.number);
});

test('calls can never be changed, deleted or made after the answer', () => {
  const { db, theory } = open();
  play(db, theory, [0, 1, 0]);
  assert.throws(() => db.exec('UPDATE calls SET sure = 1'), /never be changed/);
  assert.throws(() => db.exec('DELETE FROM calls'), /never be deleted/);
  assert.throws(
    () => db.exec("INSERT INTO calls SELECT NULL, theory_id, question_id, (SELECT id FROM turns WHERE number = 1), claim, sure, votes, usual_agrees, usual_option, reason, sentence, wording, engine_version, made_at FROM calls LIMIT 1"),
    /before the answer/,
  );
});

test('a round can only be answered once, and bad answers change nothing', () => {
  const { db, theory } = open();
  const first = quickState(db, theory);
  const second = answerQuick(db, theory, first.turn, 0);
  assert.throws(() => answerQuick(db, theory, first.turn, 1), StaleTurn);
  for (const bad of [2, -1, 0.5, Number.NaN]) assert.throws(() => answerQuick(db, theory, second.turn, bad), RangeError);
  assert.deepEqual(quickState(db, theory), second);
});

test('one answer stays fast after 1,000 taps', (t) => {
  const { db, theory } = open();
  quickState(db, theory);
  db.exec("DELETE FROM turns");
  const target = (db.prepare('SELECT question_id AS id FROM theory_questions').get() as { id: number }).id;
  const turn = db.prepare("INSERT INTO turns (id, theory_id, number, status, created_at) VALUES (?, ?, ?, 'settled', '')");
  const answer = db.prepare("INSERT INTO answers (turn_id, question_id, value, entered_at) VALUES (?, ?, ?, '')");
  db.exec('BEGIN');
  switcher(5, 1000).forEach((pick, i) => {
    turn.run(i + 1, theory, i + 1);
    answer.run(i + 1, target, pick);
  });
  db.exec('COMMIT');
  let state = quickState(db, theory);
  assert.equal(state.number, 1001);
  const start = performance.now();
  for (let i = 0; i < 20; i++) state = answerQuick(db, theory, state.turn, i % 2);
  const ms = (performance.now() - start) / 20;
  t.diagnostic(`${ms.toFixed(1)} ms per answer`);
  assert.ok(ms < 100);
});
