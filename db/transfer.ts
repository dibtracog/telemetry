import { createHash, randomUUID } from 'node:crypto';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { backupFolder, backupTo } from './backup.ts';
import { exportCsv, mergeCsv, validDay } from './csv.ts';
import { openDatabase, together } from './open.ts';
import { cleanQuestion, isPossible, loadTheory, MAX_CLUES, MAX_TARGETS, Refused, toCall } from './theories.ts';
import type { Question } from '../engine/types.ts';

export type Format = 'json' | 'sqlite' | 'csv';
const tables = ['theories','questions','theory_questions','turns','calls','answers'] as const;
type Table = typeof tables[number];
type Row = Record<string, SQLInputValue>;
type Snapshot = Record<Table, Row[]>;

function snapshot(db: DatabaseSync): Snapshot {
  return Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()])) as Snapshot;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Refused('This file contains invalid or incompatible Telemetry data.');
}

function insert(db: DatabaseSync, rows: Snapshot) {
  for (const table of tables) {
    const keys = db.prepare(`PRAGMA table_info(${table})`).all().map(c => String(c.name));
    const statement = db.prepare(`INSERT INTO ${table} VALUES (${keys.map(() => '?')})`);
    check(Array.isArray(rows[table]));
    for (const row of rows[table]) {
      check(row && Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row,k)));
      statement.run(...keys.map(k => row[k]));
    }
  }
}

function validate(db: DatabaseSync) {
  const questions = new Map<number,Question>();
  const positive = (id: unknown) => Number.isSafeInteger(id) && Number(id) > 0;
  const date = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
  for (const row of db.prepare('SELECT * FROM theories').all()) {
    check(positive(row.id) && row.name && date(row.created_at) && (row.archived_at === null || date(row.archived_at)));
    if (row.pace === 'quick') continue;
    const theory = loadTheory(db, Number(row.id));
    check(theory.targets.length && theory.targets.length <= MAX_TARGETS && theory.clues.length <= MAX_CLUES);
    for (const q of [...theory.targets,...theory.clues,...theory.oldTargets,...theory.oldClues]) {
      const cleaned = cleanQuestion({ ...q, question: q.wording }, 'target', theory.pace);
      check(positive(Number(q.id)) && cleaned.name === q.name && cleaned.question === q.wording);
      check(JSON.stringify(cleaned.options) === JSON.stringify(q.options ?? []) && cleaned.unit === (q.unit ?? ''));
      questions.set(Number(q.id), q);
    }
  }
  check(!db.prepare('SELECT 1 FROM questions q WHERE NOT EXISTS (SELECT 1 FROM theory_questions tq WHERE tq.question_id=q.id)').get());
  for (const r of db.prepare('SELECT * FROM theory_questions').iterate()) {
    check(Number.isSafeInteger(r.position) && (r.removed_at === null || date(r.removed_at)));
  }
  const turns = new Map<number, number | null>();
  const pending = new Set<number | null>();
  const entryTheory = db.prepare("SELECT 1 FROM theories WHERE id=? AND pace!='daily'");
  for (const t of db.prepare('SELECT * FROM turns').all()) {
    check(positive(t.id) && date(t.created_at));
    if (t.theory_id !== null) check(entryTheory.get(t.theory_id));
    check(t.theory_id === null ? validDay(String(t.day)) : positive(t.number) && t.day === null);
    const key = t.theory_id as number | null;
    if (t.status === 'open') {
      check(!pending.has(key));
      pending.add(key);
    }
    turns.set(Number(t.id), key);
  }
  const membership = db.prepare(`SELECT 1 FROM theory_questions tq JOIN theories th ON th.id=tq.theory_id
    WHERE question_id=? AND ((? IS NULL AND pace='daily') OR (th.id=? AND pace!='daily'))`);
  const issued = db.prepare('SELECT 1 FROM calls WHERE turn_id=? AND question_id=?');
  for (const a of db.prepare('SELECT * FROM answers').iterate()) {
    const q = questions.get(Number(a.question_id));
    const th = turns.get(Number(a.turn_id))!;
    check(membership.get(a.question_id, th, th) && date(a.entered_at) && (a.corrected_at === null || date(a.corrected_at)));
    check(q ? isPossible(q,a.value) : Number.isFinite(a.value));
    if (a.late === 1) check(!issued.get(a.turn_id,a.question_id));
  }
  const target = db.prepare("SELECT pace FROM theory_questions JOIN theories ON theories.id=theory_id WHERE theory_id=? AND question_id=? AND role='target'");
  const probability = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;
  for (const r of db.prepare('SELECT * FROM calls').iterate()) {
    const owner = target.get(r.theory_id,r.question_id);
    check(owner && turns.get(Number(r.turn_id)) === (owner.pace === 'daily' ? null : r.theory_id));
    if (owner.pace === 'quick') continue;
    const q = questions.get(Number(r.question_id))!;
    const c = toCall(r as unknown as Parameters<typeof toCall>[0]);
    check(positive(r.id) && date(r.made_at) && positive(c.engineVersion) && probability(c.sure) && c.sentence && c.wording);
    check(q.type === 'number' ? c.claim.kind === 'number' && Number.isFinite(c.claim.line) && ['over','under'].includes(c.claim.side)
      : c.claim.kind === 'option' && isPossible(q,c.claim.option) && isPossible(q,c.usualOption));
    for (const v of [c.votes.usual,c.votes.patterns,c.votes.links]) check(probability(v.p) && probability(v.weight));
    check(Math.abs(c.votes.usual.weight + c.votes.patterns.weight + c.votes.links.weight - 1) < 1e-6);
    const reason = c.reason;
    check(['early','usual','none','pattern','link'].includes(reason.kind));
    if (reason.kind === 'pattern') check(Array.isArray(reason.previous) && reason.previous.every(x => typeof x === 'string') && positive(reason.total) && positive(reason.hits) && reason.hits <= reason.total);
    if (reason.kind === 'link') check(reason.link.stage === 'link' && typeof reason.link.clue === 'string' && Number.isFinite(reason.link.effect) && Number.isFinite(reason.value));
  }
}

function scratch<T>(work: (file: string) => T): T {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'telemetry-transfer-'));
  try { return work(join(dir.path, 'transfer.db')); }
  finally { dir.remove(); }
}

const schema = (db: DatabaseSync) => JSON.stringify(db.prepare("SELECT type,name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all());
const version = (db: DatabaseSync) => db.prepare('PRAGMA user_version').get()!.user_version;
function sqliteRows(bytes: Buffer, expected: DatabaseSync) {
  return scratch(file => {
    writeFileSync(file, bytes);
    const source = new DatabaseSync(file, { readOnly: true });
    try {
      source.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
      check(version(source) === version(expected) && schema(source) === schema(expected));
      check(source.prepare('PRAGMA integrity_check').get()?.integrity_check === 'ok');
      return snapshot(source);
    } finally { source.close(); }
  });
}

export function exportData(db: DatabaseSync, format: Format): Buffer {
  if (format === 'sqlite') return scratch(file => { backupTo(db,file); return readFileSync(file); });
  if (format === 'csv') return Buffer.from(exportCsv(db));
  return Buffer.from(JSON.stringify({ format: 'telemetry', version: version(db), tables: snapshot(db) }));
}

const counts = (s: Snapshot) => ({ theories: s.theories.length, answers: s.answers.length, calls: s.calls.length });
const digest = (rows: Snapshot, format: Format, file: Buffer) =>
  createHash('sha256').update(JSON.stringify(rows)).update(format).update(file).digest('hex');

/** Rehearse on a clean schema. A preview can only confirm the exact file and database it reviewed. */
export function importData(db: DatabaseSync, format: Format, file: Buffer, confirm?: string, now = new Date()) {
  const before = snapshot(db);
  const preview = digest(before, format, file);
  if (confirm !== undefined && confirm !== preview) throw new Refused('The data changed. Preview the import again.');
  const trial = openDatabase(':memory:');
  let rows: Snapshot;
  let merge: ReturnType<typeof mergeCsv> | undefined;
  try {
    if (format === 'sqlite') insert(trial, sqliteRows(file,trial));
    else {
      const text = new TextDecoder('utf-8',{ fatal: true }).decode(file);
      if (format === 'csv') {
        insert(trial,before);
        merge = mergeCsv(trial,text,now);
      } else {
        const data = JSON.parse(text);
        check(data.format === 'telemetry' && data.version === version(trial));
        insert(trial,data.tables);
      }
    }
    validate(trial);
    rows = snapshot(trial);
  } catch (e) {
    if (e instanceof Refused) throw e;
    throw new Refused('Cannot read this file. Use an intact Telemetry export from this version.');
  } finally { trial.close(); }
  const result = { preview, mode: merge ? 'merge' : 'replace', before: counts(before), after: counts(rows), merge, applied: false };
  if (confirm === undefined) return result;
  if (merge?.conflicts.length) throw new Refused('Resolve the conflicting CSV rows first.');
  if (merge?.added === 0) return { ...result, applied: true };
  const path = db.location();
  if (!path) throw new Refused('A file-backed database is required for a safety backup.');
  backupTo(db, join(backupFolder(path), 'before-import-' + randomUUID() + '.db'));
  together(db, () => {
    if (digest(snapshot(db),format,file) !== preview) throw new Refused('Data changed. Preview again.');
    if (merge) {
      const applied = mergeCsv(db,file.toString('utf8'),now);
      check(!applied.conflicts.length && applied.added === merge.added);
    } else {
      // The installed trigger is restored inside the same transaction. No SQL comes from the uploaded file.
      const lock = db.prepare("SELECT sql FROM sqlite_schema WHERE name='calls_are_kept'").get()!;
      db.exec('DROP TRIGGER calls_are_kept');
      for (const table of [...tables].reverse()) db.exec('DELETE FROM ' + table);
      db.exec(String(lock.sql));
      insert(db, rows);
    }
  });
  return { ...result, applied: true };
}
