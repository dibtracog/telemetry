import type { DatabaseSync } from 'node:sqlite';
import type { Call, Pace, Question, Value } from '../engine/types.ts';
import { together } from './open.ts';

export type Theory = {
  id: number;
  name: string;
  pace: Pace;
  created: string;
  targets: AskedQuestion[];
  clues: AskedQuestion[];
  /** Removed, but kept with their answers. Old reasons may still mention the clues. */
  oldTargets: AskedQuestion[];
  oldClues: AskedQuestion[];
};

type QuestionRow = { id: number; name: string; type: Question['type']; unit: string | null; options: string | null; win: Question['win']; sayings: string | null; wording: string; role: string; removed_at: string | null };

/** A question as the engine knows it, plus the words used to ask it. */
export type AskedQuestion = Question & { wording: string };

function toQuestion(row: QuestionRow): AskedQuestion {
  return {
    id: String(row.id),
    name: row.name,
    wording: row.wording,
    type: row.type,
    unit: row.unit ?? undefined,
    options: row.options ? (JSON.parse(row.options) as string[]) : undefined,
    win: row.win,
    sayings: row.sayings ? (JSON.parse(row.sayings) as Question['sayings']) : undefined,
  };
}

/** An early test game with the pace "quick" may still be in the data. It is kept, but the app no longer opens it. */
export function loadTheory(db: DatabaseSync, id: number): Theory {
  const theory = db.prepare("SELECT id, name, pace, created_at AS created FROM theories WHERE id = ? AND pace != 'quick'").get(id) as { id: number; name: string; pace: Pace; created: string } | undefined;
  if (!theory) throw new RangeError(`There is no theory ${id}.`);
  const rows = db
    .prepare('SELECT q.*, tq.role, tq.removed_at FROM theory_questions tq JOIN questions q ON q.id = tq.question_id WHERE tq.theory_id = ? ORDER BY tq.position')
    .all(id) as unknown as QuestionRow[];
  return {
    ...theory,
    targets: rows.filter((r) => r.role === 'target' && !r.removed_at).map(toQuestion),
    clues: rows.filter((r) => r.role === 'clue' && !r.removed_at).map(toQuestion),
    oldTargets: rows.filter((r) => r.role === 'target' && r.removed_at).map(toQuestion),
    oldClues: rows.filter((r) => r.role === 'clue' && r.removed_at).map(toQuestion),
  };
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

/** late: filled in afterwards, for a time that had no call. */
export function saveAnswer(db: DatabaseSync, turn: number, question: Question, value: Value, late = false): void {
  db.prepare('INSERT INTO answers (turn_id, question_id, value, late, entered_at) VALUES (?, ?, ?, ?, ?)').run(turn, Number(question.id), value, late ? 1 : 0, new Date().toISOString());
}

export function isPossible(question: Question, value: unknown): value is Value {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (question.type === 'number') return Math.abs(value) <= 1e9;
  const count = question.type === 'yes_no' ? 2 : (question.options?.length ?? 0);
  return Number.isInteger(value) && value >= 0 && value < count;
}

export function activeTheories(db: DatabaseSync, pace: Pace): Theory[] {
  const rows = db.prepare('SELECT id FROM theories WHERE pace = ? AND archived_at IS NULL ORDER BY id').all(pace) as { id: number }[];
  return rows.map((r) => loadTheory(db, r.id));
}

export const MAX_TARGETS = 3;
export const MAX_CLUES = 5;

export type NewQuestion = { name: string; type: Question['type']; unit?: string; options?: string[]; win?: Question['win']; /** Your AI may word the question and the calls itself. */ question?: string; sayings?: Question['sayings'] };
/** A clue is new, one you already answer, or one of this theory's own targets. */
export type NewClue = NewQuestion | { existing: number } | { target: number };
export type NewTheory = { name?: string; pace: 'daily' | 'each_time'; targets: NewQuestion[]; clues: NewClue[] };

/** Something the person can fix. The message is shown to them as it is. */
export class Refused extends RangeError {}

const WINS: Record<Question['type'], readonly string[]> = { number: ['higher', 'lower', 'none'], yes_no: ['yes', 'no', 'none'], pick_one: ['none'] };

export function text(value: unknown, what: string, longest: number): string {
  // Invisible characters could make a name look like something it isn't.
  const s = typeof value === 'string' ? value.replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim() : '';
  if (!s) throw new Refused(`${what} is missing.`);
  if (s.length > longest) throw new Refused(`${what} is too long. It can have ${longest} characters at most.`);
  return s;
}

/** The words each kind of target can have, and what they must contain. */
const SAYINGS: Record<Question['type'], [string[], string]> = { number: [['under', 'over'], '{line}'], yes_no: [['yes', 'no'], ''], pick_one: [['pick'], '{option}'] };

function cleanSayings(q: NewQuestion, name: string, pace: Pace): Question['sayings'] {
  if (q.sayings === undefined || q.sayings === null) return undefined;
  if (typeof q.sayings !== 'object') throw new Refused(`The sayings for "${name}" have the wrong shape.`);
  const [keys, slot] = SAYINGS[q.type];
  const given = keys.filter((key) => (q.sayings as Record<string, unknown>)[key]);
  const clean = given.map((key): [string, string] => {
    const what = `The "${key}" saying for "${name}"`;
    const words = text((q.sayings as Record<string, unknown>)[key], what, 120);
    if (slot && !words.includes(slot)) throw new Refused(`${what} must contain ${slot}.`);
    const other = words.match(/\{[^}]*\}/g)?.find((p) => p !== slot);
    if (other) throw new Refused(`${what} can't use ${other}.`);
    if (/\btomorrow\b/i.test(words) !== (pace === 'daily')) throw new Refused(pace === 'daily' ? `${what} must say "tomorrow".` : `${what} must say "this time", not "tomorrow".`);
    return [key, words];
  });
  return clean.length ? Object.fromEntries(clean) : undefined;
}

type CleanQuestion = Omit<Required<NewQuestion>, 'sayings'> & Pick<NewQuestion, 'sayings'>;

export function cleanQuestion(q: NewQuestion, role: 'target' | 'clue', pace: Pace): CleanQuestion {
  const name = text(q?.name, role === 'target' ? 'The name of what to predict' : 'The name of a clue', 40);
  if (!Object.hasOwn(WINS, q.type)) throw new Refused(`Choose how "${name}" is answered.`);
  const win = q.win ?? 'none';
  if (!WINS[q.type].includes(win)) throw new Refused(`That win doesn't fit "${name}".`);
  if (q.unit != null && typeof q.unit !== 'string') throw new Refused('The unit must be text.');
  const unit = q.type === 'number' && q.unit?.trim() ? text(q.unit, 'The unit', 20) : '';
  let options: string[] = [];
  if (q.type === 'pick_one') {
    options = (Array.isArray(q.options) ? q.options : []).filter((o) => typeof o === 'string' && o.trim()).map((o) => text(o, 'An option', 30));
    if (options.length < 2 || options.length > 6) throw new Refused(`"${name}" needs 2 to 6 options.`);
    if (new Set(options.map((o) => o.toLowerCase())).size < options.length) throw new Refused(`"${name}" has the same option twice.`);
  }
  const base = { name, type: q.type, unit, options, win };
  const question = q.question ? text(q.question, `The question for "${name}"`, 120) : wordingFor(base);
  return { ...base, question, sayings: role === 'target' ? cleanSayings(q, name, pace) : undefined };
}

/** How the question is put to you each time. */
export function wordingFor(q: { name: string; type: Question['type']; unit?: string }): string {
  if (q.type === 'number') return `${q.name}: how ${q.unit ? `many ${q.unit}` : 'much'}?`;
  return q.type === 'yes_no' ? `${q.name}: yes or no?` : `${q.name}: which one?`;
}

export function saveQuestion(db: DatabaseSync, q: CleanQuestion, now: string): number {
  return Number(
    db
      .prepare('INSERT INTO questions (name, wording, type, unit, options, win, sayings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(q.name, q.question, q.type, q.unit || null, q.options.length ? JSON.stringify(q.options) : null, q.win, q.sayings ? JSON.stringify(q.sayings) : null, now).lastInsertRowid,
  );
}

/** Questions already answered every day, which another daily theory can use as clues for free. */
export function sharedQuestions(db: DatabaseSync): AskedQuestion[] {
  const all = new Map<string, AskedQuestion>();
  for (const t of activeTheories(db, 'daily')) for (const q of [...t.targets, ...t.clues]) all.set(q.id, q);
  return [...all.values()];
}

export function linkQuestion(db: DatabaseSync, theory: number, question: number, role: 'target' | 'clue', position: number): void {
  db.prepare(
    `INSERT INTO theory_questions (theory_id, question_id, role, position) VALUES (?, ?, ?, ?)
     ON CONFLICT (theory_id, question_id, role) DO UPDATE SET removed_at = NULL, position = excluded.position`,
  ).run(theory, question, role, position);
}

function clueId(db: DatabaseSync, clue: NewClue, pace: Pace, targets: number[], now: string): number {
  if (clue && typeof clue === 'object' && 'existing' in clue) {
    if (pace !== 'daily' || !sharedQuestions(db).some((q) => Number(q.id) === clue.existing)) throw new Refused('That clue is no longer available.');
    return clue.existing;
  }
  if (clue && typeof clue === 'object' && 'target' in clue) {
    if (targets[clue.target] === undefined || targets.length < 2) throw new Refused('That clue is no longer available.');
    return targets[clue.target];
  }
  return saveQuestion(db, cleanQuestion(clue, 'clue', pace), now);
}

export function noTwins(db: DatabaseSync, theory: number): void {
  const { targets, clues } = loadTheory(db, theory);
  const unique = new Map([...targets, ...clues].map((q) => [q.id, q.name.toLowerCase()]));
  if (new Set(unique.values()).size < unique.size) throw new Refused('Two of these have the same name.');
}

/** alone: false when it is already part of a bigger all-or-nothing step. */
export function createTheory(db: DatabaseSync, input: NewTheory, at = new Date(), alone = true): number {
  const now = at.toISOString();
  if (input?.pace !== 'daily' && input?.pace !== 'each_time') throw new Refused('Choose how often it happens.');
  const targets = Array.isArray(input.targets) ? input.targets : [];
  const clues = Array.isArray(input.clues) ? input.clues : [];
  if (!targets.length) throw new Refused('Add something to predict.');
  if (targets.length > MAX_TARGETS) throw new Refused(`A theory can predict ${MAX_TARGETS} things at most.`);
  if (clues.length > MAX_CLUES) throw new Refused(`A theory can have ${MAX_CLUES} clues at most.`);
  const save = (): number => {
    const clean = targets.map((q) => cleanQuestion(q, 'target', input.pace));
    const id = Number(db.prepare('INSERT INTO theories (name, pace, created_at) VALUES (?, ?, ?)').run(input.name ? text(input.name, 'The name of the theory', 60) : clean.map((q) => q.name).join(', '), input.pace, now).lastInsertRowid);
    const saved = clean.map((q) => saveQuestion(db, q, now));
    saved.forEach((q, i) => linkQuestion(db, id, q, 'target', i));
    new Set(clues.map((c) => clueId(db, c, input.pace, saved, now))).forEach((q) => linkQuestion(db, id, q, 'clue', q));
    noTwins(db, id);
    return id;
  };
  return alone ? together(db, save) : save();
}

export function addClue(db: DatabaseSync, theory: number, clue: NewClue, at = new Date()): void {
  together(db, () => {
    const { pace, targets, clues } = loadTheory(db, theory);
    if (clues.length >= MAX_CLUES) throw new Refused(`A theory can have ${MAX_CLUES} clues at most.`);
    const id = clueId(db, clue, pace, targets.map((t) => Number(t.id)), at.toISOString());
    if (clues.some((c) => Number(c.id) === id)) throw new Refused('That clue is already in this theory.');
    linkQuestion(db, theory, id, 'clue', id);
    noTwins(db, theory);
  });
}

export function removeClue(db: DatabaseSync, theory: number, question: number): void {
  db.prepare("UPDATE theory_questions SET removed_at = ? WHERE theory_id = ? AND question_id = ? AND role = 'clue' AND removed_at IS NULL").run(new Date().toISOString(), theory, question);
}

/** Stops asking. Everything recorded stays. */
export function setArchived(db: DatabaseSync, theory: number, archived: boolean): void {
  loadTheory(db, theory);
  db.prepare('UPDATE theories SET archived_at = ? WHERE id = ?').run(archived ? new Date().toISOString() : null, theory);
}

/** For addresses typed by hand: undefined unless the id is a real theory's. */
export function findTheory(db: DatabaseSync, id: string): Theory | undefined {
  if (!/^\d{1,9}$/.test(id)) return undefined;
  return db.prepare("SELECT 1 FROM theories WHERE id = ? AND pace != 'quick'").get(Number(id)) ? loadTheory(db, Number(id)) : undefined;
}

export const stoppedTheories = (db: DatabaseSync): { id: number; name: string }[] =>
  (db.prepare("SELECT id, name FROM theories WHERE archived_at IS NOT NULL AND pace != 'quick' ORDER BY id").all() as { id: number; name: string }[]).map(({ id, name }) => ({ id, name }));
