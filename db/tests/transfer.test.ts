import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { backupFolder } from '../backup.ts';
import { createTheory, setArchived } from '../theories.ts';
import { exportData, importData } from '../transfer.ts';
import { cardState, settle } from '../visits.ts';
import { temporary } from './temp.ts';

const { open } = temporary();
const now = new Date(2026,0,10,18);
const csv = (rows: string) => Buffer.from('day,theory_id,entry,question_id,question,value\n' + rows);
function sample() {
  const data = open();
  const { db } = data;
  const id = createTheory(db,{ pace:'daily', targets:[{name:'=Study, "A"',type:'number',unit:'minutes'}], clues:[] },now);
  for (let i=0; i<4; i++) {
    const date = new Date(2026,0,10+i,18);
    const { visit } = cardState(db,null,date);
    settle(db,null,visit!.at,{1: i+1},date);
  }
  setArchived(db,id,true);
  return data;
}

for (const format of ['json','sqlite'] as const) {
  test(format + ' restores archived theories and exact calls, with preview, backup and immutable history', () => {
    const source = sample().db;
    const {db,path} = open();
    createTheory(db,{pace:'each_time',targets:[{name:'Other',type:'yes_no'}],clues:[]});
    const before = exportData(db,'json');
    const file = exportData(source,format);
    const plan = importData(db,format,file);
    assert.deepEqual(exportData(db,'json'),before);
    assert.equal(plan.after.answers,4);
    assert.equal(plan.after.calls,4);
    assert.equal(importData(db,format,file,plan.preview).applied,true);
    assert.deepEqual(exportData(db,'json'),exportData(source,'json'));
    assert.throws(() => db.exec('DELETE FROM calls'), /never be deleted/);
    assert.ok(readdirSync(backupFolder(path)).some(f => f.startsWith('before-import-')));
    assert.throws(() => importData(db,format,file,plan.preview), /changed/);
  });
}

test('corrupt files, wrong versions and invalid values fail before replacement', () => {
  const {db} = sample();
  const before = exportData(db,'json');
  const bad = JSON.parse(before.toString());
  bad.tables.answers[0].value = 1e11;
  assert.throws(() => importData(db,'json',Buffer.from(JSON.stringify(bad))));
  assert.throws(() => importData(db,'sqlite',Buffer.from('broken')));
  assert.throws(() => importData(db,'json',Buffer.from('{"version":-1}')));
  assert.deepEqual(exportData(db,'json'),before);
});

test('CSV round trip escapes formulas, commas and quotes and does not double count answers', () => {
  const {db} = sample();
  const file = exportData(db,'csv');
  assert.ok(file.toString().includes("'=Study"));
  assert.equal(importData(db,'csv',file).merge?.duplicates,4);
});

test('CSV merges past answers only, rejects invalid dates and values and blocks mixed conflicts', () => {
  const {db} = open();
  createTheory(db,{pace:'daily',targets:[{name:'Run',type:'yes_no'}],clues:[]},now);
  const file = csv('2026-01-01,,,1,Run,1\n2026-01-01,,,1,Run,1');
  const p = importData(db,'csv',file,undefined,now);
  assert.deepEqual(p.merge,{added:1,duplicates:1,conflicts:[]});
  importData(db,'csv',file,p.preview,now);
  const before = exportData(db,'json');
  const mixed = csv('2026-01-02,,,1,Run,1\n2026-01-01,,,1,Run,0');
  const preview = importData(db,'csv',mixed,undefined,now);
  assert.deepEqual(preview.merge?.conflicts,[3]);
  assert.throws(() => importData(db,'csv',mixed,preview.preview,now), /conflicting/);
  assert.throws(() => importData(db,'csv',csv('2025-02-30,,,1,Run,1')));
  assert.throws(() => importData(db,'csv',csv('2025-02-02,,,1,Run,7')));
  assert.deepEqual(exportData(db,'json'),before);
  assert.equal(db.prepare('SELECT late FROM answers').get()?.late,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM calls').get()?.n,0);
});

test('failure during replacement rolls back rows and the call protection trigger', () => {
  const {db} = sample();
  const before = exportData(db,'json');
  const other = sample().db;
  other.exec("UPDATE questions SET name='Different'");
  const file = exportData(other,'json');
  const plan = importData(db,'json',file);
  db.exec("CREATE TRIGGER reject_insert BEFORE INSERT ON questions BEGIN SELECT RAISE(ABORT, 'test failure'); END");
  assert.throws(() => importData(db,'json',file,plan.preview), /test failure/);
  assert.deepEqual(exportData(db,'json'),before);
  assert.throws(() => db.exec('DELETE FROM calls'), /never be deleted/);
});

test('CSV cannot judge an open call, and any change invalidates confirmation', () => {
  const {db} = open();
  createTheory(db,{pace:'each_time',targets:[{name:'Pass',type:'yes_no'}],clues:[]},now);
  settle(db,1,cardState(db,1,now).visit!.at,{1:1},now);
  const file = csv(',1,2,1,Pass,0');
  const plan = importData(db,'csv',file);
  assert.deepEqual(plan.merge?.conflicts,[2]);
  assert.throws(() => importData(db,'csv',csv(',1,2,1,Pass,1'),plan.preview), /changed/);
  assert.equal(cardState(db,1,now).calls[0].record.calls,0);
});
