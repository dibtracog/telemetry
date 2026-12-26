import type { DatabaseSync } from 'node:sqlite';
import { dayFrom, dayNumber, dayOf } from './days.ts';
import { Refused } from './theories.ts';

const fields = ['day', 'theory_id', 'entry', 'question_id', 'question', 'value'];
const safe = (s: string) => /^[\s\p{C}]*[=+@\-\t\r\n]/u.test(s) ? "'" + s : s;
const cell = (value: unknown) => typeof value === 'number' ? String(value) : '"' + safe(String(value ?? '')).replaceAll('"', '""') + '"';

export function exportCsv(db: DatabaseSync): string {
  const rows = db.prepare(`SELECT t.day, t.theory_id, t.number, a.question_id, q.name, a.value,
      q.type, q.unit, q.options, a.late, a.entered_at, a.corrected_at, c.sentence, c.sure, c.claim, c.engine_version
    FROM answers a JOIN turns t ON t.id=a.turn_id JOIN questions q ON q.id=a.question_id
    LEFT JOIN calls c ON c.turn_id=t.id AND c.question_id=a.question_id
    ORDER BY t.id, a.question_id`).all();
  const header = [...fields, 'type','unit','options','late','entered_at','corrected_at','prediction','confidence','claim','engine_version'];
  return '\uFEFF' + [header.join(','), ...rows.map(r => Object.values(r).map(cell).join(','))].join('\r\n') + '\r\n';
}

export function validDay(day: string): boolean {
  return /^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(dayNumber(day)) && dayFrom(dayNumber(day)) === day;
}

// Stored questions and options are single-line. Reject malformed quoting instead of guessing.
function cells(line: string): string[] {
  const xs: string[] = [];
  const field = /(?:"((?:[^"]|"")*)"|([^",]*)),/y;
  const row = line + ',';
  while (field.lastIndex < row.length) {
    const match = field.exec(row);
    if (!match || xs.length >= 64) throw new Refused('Check the commas and quotes in the CSV.');
    xs.push(match[1]?.replaceAll('""','"') ?? match[2]);
  }
  return xs;
}

/** Runs on an isolated copy. CSV adds history only and never judges an outstanding call. */
export function mergeCsv(db: DatabaseSync, text: string, now: Date) {
  const [header, ...lines] = text.replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
  const columns = cells(header);
  if (fields.some((f,i) => columns[i] !== f) || !lines.length) throw new Refused('Use the Telemetry CSV header and at least one answer.');
  const question = db.prepare(`SELECT q.* FROM questions q JOIN theory_questions tq ON tq.question_id=q.id
    JOIN theories th ON th.id=tq.theory_id WHERE q.id=? AND ((? IS NULL AND th.pace='daily') OR (th.id=? AND th.pace='each_time'))`);
  const turn = db.prepare('SELECT id,status FROM turns WHERE theory_id IS ? AND day IS ? AND number IS ?');
  const existing = db.prepare('SELECT value FROM answers WHERE turn_id=? AND question_id=?');
  const call = db.prepare('SELECT 1 FROM calls WHERE turn_id=? AND question_id=?');
  const addTurn = db.prepare("INSERT INTO turns(theory_id,day,number,status,created_at) VALUES(?,?,?,'settled',?)");
  const add = db.prepare('INSERT INTO answers(turn_id,question_id,value,late,entered_at) VALUES(?,?,?,1,?)');
  const open = db.prepare("SELECT number FROM turns WHERE theory_id=? AND status='open'");
  let duplicates = 0, added = 0;
  const conflicts: number[] = [];
  for (const [i,line] of lines.entries()) {
    const row = cells(line);
    const [day, theory, entry, id, name, raw] = row;
    const invalid = () => new Refused('Check the date, question and value on CSV row ' + (i+2) + '.');
    const positive = (v: string) => /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v));
    if (row.length !== columns.length || !positive(id) || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) throw invalid();
    if (day ? (!validDay(day) || theory || entry) : (!positive(theory) || !positive(entry))) throw invalid();
    const th = day ? null : Number(theory);
    const n = day ? null : Number(entry);
    const q = question.get(Number(id), th, th);
    if (!q || safe(String(q.name)) !== name || ['type','unit','options'].some(k => columns.includes(k) && row[columns.indexOf(k)] !== safe(String(q[k] ?? '')))) throw invalid();
    const t = turn.get(th, day || null, n);
    const old = t && existing.get(t.id, Number(id));
    if (old?.value === Number(raw)) { duplicates++; continue; }
    const pending = th && open.get(th);
    if (old || t?.status === 'open' || (t && call.get(t.id, Number(id))) || (day && day >= dayOf(now)) || (pending && n! >= Number(pending.number))) {
      conflicts.push(i+2);
      continue;
    }
    const key = t?.id ?? addTurn.run(th, day || null, n, now.toISOString()).lastInsertRowid;
    add.run(key, Number(id), Number(raw), now.toISOString());
    if (t?.status === 'skipped') db.prepare("UPDATE turns SET status='settled' WHERE id=?").run(key);
    added++;
  }
  return { added, duplicates, conflicts };
}
