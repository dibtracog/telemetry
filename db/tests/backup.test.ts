import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { backupFolder, dailyBackup, listDaily, restore } from '../backup.ts';
import { activeTheories, createTheory, findTheory, setArchived, stoppedTheories } from '../theories.ts';
import { cardState, settle, type CardState } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
/** Answers a yes/no question again and again, starting the theory if there is none. */
const tap = (db: DatabaseSync, times: number): void => {
  if (!db.prepare('SELECT 1 FROM theories').get()) createTheory(db, { pace: 'each_time', targets: [{ name: 'Win', type: 'yes_no' }], clues: [] });
  for (let i = 0; i < times; i++) {
    const { visit } = cardState(db, 1);
    settle(db, 1, visit!.at, { [visit!.asks[0].id]: i % 2 });
  }
};
const state = (db: DatabaseSync): CardState => cardState(db, 1);
const answers = (db: DatabaseSync): number => (db.prepare('SELECT COUNT(*) AS n FROM answers').get() as { n: number }).n;

test('one backup a day, the last 7 are kept, and other files are left alone', () => {
  const { db, path } = open();
  assert.equal(dailyBackup(db, path, '2027-03-01'), false, 'nothing recorded yet, so nothing to back up');
  tap(db, 3);
  for (let d = 1; d <= 9; d++) assert.equal(dailyBackup(db, path, `2027-03-0${d}`), true);
  assert.equal(dailyBackup(db, path, '2027-03-09'), false);
  const folder = backupFolder(path);
  writeFileSync(join(folder, 'mine.db'), 'not a daily one');
  dailyBackup(db, path, '2027-03-10');
  assert.deepEqual(listDaily(folder), ['10', '09', '08', '07', '06', '05', '04'].map((d) => `telemetry-2027-03-${d}.db`));
  assert.ok(existsSync(join(folder, 'mine.db')));
  assert.ok(!readdirSync(folder).some((f) => f.endsWith('.part')));
});

test('a backup restores exactly, and what it replaces is set aside', () => {
  const { db, path } = open();
  tap(db, 20);
  const before = state(db);
  dailyBackup(db, path, '2027-03-01');
  tap(db, 5);
  db.close();
  const aside = restore(path, join(backupFolder(path), 'telemetry-2027-03-01.db'), 'now')!;
  const again = open(path).db;
  assert.deepEqual(state(again), before);
  assert.throws(() => again.exec('DELETE FROM calls'), /never be deleted/);
  const old = new DatabaseSync(aside, { readOnly: true });
  assert.equal(answers(old), 25);
  old.close();
});

test('a damaged backup is refused before anything is touched', () => {
  const { db, path } = open();
  tap(db, 2);
  db.close();
  const bad = join(dirname(path), 'bad.db');
  writeFileSync(bad, 'this is not a database, however long it goes on about it');
  assert.throws(() => restore(path, bad, 'now'));
  assert.equal(answers(open(path).db), 2);
});

test('data from the first version is upgraded, after a safety copy', () => {
  const { db, path } = open();
  tap(db, 10);
  const before = state(db);
  db.exec('ALTER TABLE theory_questions DROP COLUMN removed_at; PRAGMA user_version = 1');
  db.close();
  assert.deepEqual(state(open(path).db), before);
  assert.ok(existsSync(join(backupFolder(path), 'before-version-2.db')));
});

test('data from the old left/right test is kept, and stays out of the way', () => {
  const { db, path } = open();
  db.exec(`
    INSERT INTO theories (name, pace, created_at) VALUES ('Left or right', 'quick', '2026-12-01');
    INSERT INTO questions (name, wording, type, options, created_at) VALUES ('Left or right', 'Left or right?', 'pick_one', '["left","right"]', '2026-12-01');
    INSERT INTO theory_questions (theory_id, question_id, role, position) VALUES (1, 1, 'target', 0);
    INSERT INTO turns (theory_id, number, status, created_at) VALUES (1, 1, 'settled', '2026-12-01');
    INSERT INTO answers (turn_id, question_id, value, entered_at) VALUES (1, 1, 1, '2026-12-01')`);
  assert.equal(findTheory(db, '1'), undefined);
  assert.deepEqual([stoppedTheories(db), activeTheories(db, 'each_time'), activeTheories(db, 'daily')], [[], [], []]);
  assert.throws(() => setArchived(db, 1, true));
  assert.equal(answers(db), 1);
  assert.equal(dailyBackup(db, path, '2027-03-01'), true);
});
