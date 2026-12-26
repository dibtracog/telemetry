import type { DatabaseSync } from 'node:sqlite';
import type { Call, Pace, Question, Value } from '../engine/types.ts';
import { together } from './open.ts';

export type Theory = { id: number; name: string; pace: Pace; targets: Question[]; clues: Question[] };

type QuestionRow = { id: number; name: string; type: Question['type']; unit: string | null; options: string | null; win: Question['win']; sayings: string | null; role: string };

function toQuestion(row: QuestionRow): Question {
  return {
    id: String(row.id),
    name: row.name,
    type: row.type,
    unit: row.unit ?? undefined,
    options: row.options ? (JSON.parse(row.options) as string[]) : undefined,
    win: row.win,
    sayings: row.sayings ? (JSON.parse(row.sayings) as Question['sayings']) : undefined,
  };
}

export function loadTheory(db: DatabaseSync, id: number): Theory {
  const theory = db.prepare('SELECT id, name, pace FROM theories WHERE id = ?').get(id) as { id: number; name: string; pace: Pace } | undefined;
  if (!theory) throw new Error(`There is no theory ${id}`);
  const rows = db
    .prepare('SELECT q.*, tq.role FROM theory_questions tq JOIN questions q ON q.id = tq.question_id WHERE tq.theory_id = ? ORDER BY tq.position')
    .all(id) as unknown as QuestionRow[];
  return {
    ...theory,
    targets: rows.filter((r) => r.role === 'target').map(toQuestion),
    clues: rows.filter((r) => r.role === 'clue').map(toQuestion),
  };
}

/** The ready-made theory that means nobody starts with a blank slate. */
export function leftRightTheory(db: DatabaseSync): Theory {
  const found = db.prepare("SELECT id FROM theories WHERE pace = 'quick' AND archived_at IS NULL ORDER BY id LIMIT 1").get() as { id: number } | undefined;
  if (found) return loadTheory(db, found.id);
  const id = together(db, () => {
    const now = new Date().toISOString();
    const theory = db.prepare("INSERT INTO theories (name, pace, created_at) VALUES ('Left or right', 'quick', ?)").run(now).lastInsertRowid;
    const question = db
      .prepare("INSERT INTO questions (name, wording, type, options, created_at) VALUES ('Left or right', 'Left or right?', 'pick_one', ?, ?)")
      .run(JSON.stringify(['left', 'right']), now).lastInsertRowid;
    db.prepare("INSERT INTO theory_questions (theory_id, question_id, role, position) VALUES (?, ?, 'target', 0)").run(theory, question);
    return Number(theory);
  });
  return loadTheory(db, id);
}

export type SavedCall = Call & { sentence: string; wording: string };

type CallRow = { claim: string; sure: number; votes: string; usual_agrees: number; usual_option: number | null; reason: string; engine_version: number; sentence: string; wording: string };

export function toCall(row: CallRow): SavedCall {
  return {
    claim: JSON.parse(row.claim) as Call['claim'],
    sure: row.sure,
    votes: JSON.parse(row.votes) as Call['votes'],
    usualAgrees: row.usual_agrees === 1,
    usualOption: row.usual_option ?? undefined,
    reason: JSON.parse(row.reason) as Call['reason'],
    engineVersion: row.engine_version,
    sentence: row.sentence,
    wording: row.wording,
  };
}

export function saveCall(db: DatabaseSync, theory: number, target: Question, turn: number, call: SavedCall): void {
  db.prepare(
    `INSERT INTO calls (theory_id, question_id, turn_id, claim, sure, votes, usual_agrees, usual_option, reason, sentence, wording, engine_version, made_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    theory,
    Number(target.id),
    turn,
    JSON.stringify(call.claim),
    call.sure,
    JSON.stringify(call.votes),
    call.usualAgrees ? 1 : 0,
    call.usualOption ?? null,
    JSON.stringify(call.reason),
    call.sentence,
    call.wording,
    call.engineVersion,
    new Date().toISOString(),
  );
}

export function saveAnswer(db: DatabaseSync, turn: number, question: Question, value: Value): void {
  db.prepare('INSERT INTO answers (turn_id, question_id, value, entered_at) VALUES (?, ?, ?, ?)').run(turn, Number(question.id), value, new Date().toISOString());
}
