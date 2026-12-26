import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { backupFolder, dailyBackup, listDaily, restore } from '../backup.ts';
import { answerQuick, quickState } from '../quick.ts';
import { leftRightTheory } from '../theories.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const tap = (db: DatabaseSync, times: number): void => {
  const { id } = leftRightTheory(db);
  for (let i = 0; i < times; i++) answerQuick(db, id, quickState(db, id).turn, i % 2);
};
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
  const before = quickState(db, 1);
  dailyBackup(db, path, '2027-03-01');
  tap(db, 5);
  db.close();
  const aside = restore(path, join(backupFolder(path), 'telemetry-2027-03-01.db'), 'now')!;
  const again = open(path).db;
  assert.deepEqual(quickState(again, 1), before);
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
  const before = quickState(db, 1);
  db.exec('ALTER TABLE theory_questions DROP COLUMN removed_at; PRAGMA user_version = 1');
  db.close();
  assert.deepEqual(quickState(open(path).db, 1), before);
  assert.ok(existsSync(join(backupFolder(path), 'before-version-2.db')));
});
