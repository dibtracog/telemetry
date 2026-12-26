import type { DatabaseSync } from 'node:sqlite';
import type { Question } from '../engine/types.ts';
import { together } from './open.ts';
import { cleanQuestion, findTheory, linkQuestion, loadTheory, MAX_CLUES, MAX_TARGETS, noTwins, Refused, saveQuestion, sharedQuestions, text, wordingFor, type AskedQuestion, type NewQuestion, type Theory } from './theories.ts';

type Role = 'target' | 'clue';
type Edit = Pick<NewQuestion, 'name' | 'question' | 'unit' | 'options' | 'win'>;

const count = (db: DatabaseSync, sql: string, ...values: number[]): number => (db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(...values) as { n: number }).n;
const isRecorded = (db: DatabaseSync, question: number): boolean => count(db, 'answers WHERE question_id = ?', question) > 0;

/** Theories that ask a question now, in any role. */
const usersOf = (db: DatabaseSync, question: number): Theory[] =>
  (db.prepare('SELECT DISTINCT theory_id AS id FROM theory_questions WHERE question_id = ? AND removed_at IS NULL ORDER BY theory_id').all(question) as { id: number }[]).map(({ id }) => loadTheory(db, id));

const namesOf = (theory: Theory): string => theory.targets.map((t) => t.name).join(', ');

/** A theory named after its targets keeps following them. One you named yourself stays as it is. */
function followingNames(db: DatabaseSync, theories: Theory[], change: () => void): void {
  change();
  for (const before of theories) {
    const after = namesOf(loadTheory(db, before.id));
    if (before.name === namesOf(before) && after !== before.name) db.prepare('UPDATE theories SET name = ? WHERE id = ?').run(after, before.id);
  }
}

export function renameTheory(db: DatabaseSync, theory: number, name: unknown): void {
  loadTheory(db, theory);
  db.prepare('UPDATE theories SET name = ? WHERE id = ?').run(text(name, 'The name of the theory', 60), theory);
}

/** Changes the words around a question. What its recorded answers mean can never change. */
export function editQuestion(db: DatabaseSync, theoryId: number, questionId: number, edit: Edit): void {
  if (!edit) throw new Refused('What should change?');
  together(db, () => {
    const { pace, targets, clues } = loadTheory(db, theoryId);
    const old = [...targets, ...clues].find((q) => Number(q.id) === questionId);
    if (!old) throw new Refused('That is no longer part of this theory.');
    const isTarget = targets.includes(old);
    const standard = [wordingFor(old), wordingFor({ ...old, name: edit.name })];
    const next = cleanQuestion({ name: edit.name, type: old.type, unit: edit.unit, options: edit.options, win: isTarget ? edit.win : old.win, question: edit.question && !standard.includes(edit.question) ? edit.question : undefined }, 'clue', pace);
    if (isRecorded(db, questionId)) {
      if (next.unit !== (old.unit ?? '')) throw new Refused(`The unit of "${old.name}" can't change, because your answers use it. Remove it and add a new one instead.`);
      const moved = next.options.some((o, i) => old.options!.some((was, j) => i !== j && was.toLowerCase() === o.toLowerCase()));
      if (next.options.length !== (old.options?.length ?? 0) || moved) throw new Refused(`The options of "${old.name}" can be renamed, but not added, removed or moved, because your answers use them.`);
    }
    // Sayings from your AI spell the name out, so they can't outlive it.
    const keeps = next.name.toLowerCase() === old.name.toLowerCase() && next.unit === (old.unit ?? '');
    const users = usersOf(db, questionId);
    followingNames(db, users, () => {
      db.prepare('UPDATE questions SET name = ?, wording = ?, unit = ?, options = ?, win = ?, sayings = ? WHERE id = ?').run(
        next.name, next.question, next.unit || null, next.options.length ? JSON.stringify(next.options) : null, next.win, keeps && old.sayings ? JSON.stringify(old.sayings) : null, questionId,
      );
    });
    for (const user of users) noTwins(db, user.id);
  });
}

export function addTarget(db: DatabaseSync, theoryId: number, target: NewQuestion, at = new Date()): void {
  together(db, () => {
    const theory = loadTheory(db, theoryId);
    if (theory.targets.length >= MAX_TARGETS) throw new Refused(`A theory can predict ${MAX_TARGETS} things at most.`);
    followingNames(db, [theory], () => {
      const id = saveQuestion(db, cleanQuestion(target, 'target', theory.pace), at.toISOString());
      linkQuestion(db, theoryId, id, 'target', id);
    });
    noTwins(db, theoryId);
  });
}

/** Stops predicting something. Its answers and calls stay, and it can be put back. */
export function removeTarget(db: DatabaseSync, theoryId: number, question: number): void {
  together(db, () => {
    const theory = loadTheory(db, theoryId);
    if (!theory.targets.some((t) => Number(t.id) === question)) return;
    if (theory.targets.length === 1) throw new Refused(`"${theory.targets[0].name}" is all this theory predicts. Add something else to predict first, or delete the theory.`);
    // As a clue it was this theory's own result, so it goes in both places.
    followingNames(db, [theory], () => db.prepare('UPDATE theory_questions SET removed_at = ? WHERE theory_id = ? AND question_id = ? AND removed_at IS NULL').run(new Date().toISOString(), theoryId, question));
  });
}

export function putBack(db: DatabaseSync, theoryId: number, question: number, role: unknown): void {
  together(db, () => {
    const theory = loadTheory(db, theoryId);
    const [list, most] = role === 'target' ? [theory.targets, MAX_TARGETS] : [theory.clues, MAX_CLUES];
    if (list.length >= most) throw new Refused(role === 'target' ? `A theory can predict ${most} things at most.` : `A theory can have ${most} clues at most.`);
    followingNames(db, [theory], () => db.prepare('UPDATE theory_questions SET removed_at = NULL WHERE theory_id = ? AND question_id = ? AND role = ?').run(theoryId, question, role === 'target' ? 'target' : 'clue'));
    noTwins(db, theoryId);
  });
}

/** Questions that no other theory has ever used, which therefore go when this one does. */
const OWN = 'SELECT question_id FROM theory_questions WHERE theory_id = ?1 AND question_id NOT IN (SELECT question_id FROM theory_questions WHERE theory_id != ?1)';
const OWN_ANSWERS = `answers WHERE question_id IN (${OWN}) OR turn_id IN (SELECT id FROM turns WHERE theory_id = ?1)`;

/**
 * Removes a theory and everything recorded only for it. Single calls can never
 * be deleted, so a track record can't be polished. A whole theory can, with
 * its entire record, so that lock is lifted here and put straight back.
 */
export function deleteTheory(db: DatabaseSync, id: number): void {
  together(db, () => {
    loadTheory(db, id);
    const { sql: lock } = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = 'calls_are_kept'").get() as { sql: string };
    const own = (db.prepare(OWN).all(id) as { question_id: number }[]).map((r) => r.question_id);
    db.exec('DROP TRIGGER calls_are_kept');
    db.prepare('DELETE FROM calls WHERE theory_id = ?').run(id);
    db.exec(lock);
    db.prepare(`DELETE FROM ${OWN_ANSWERS}`).run(id);
    db.prepare('DELETE FROM turns WHERE theory_id = ?').run(id);
    db.prepare('DELETE FROM theory_questions WHERE theory_id = ?').run(id);
    for (const question of own) db.prepare('DELETE FROM questions WHERE id = ?').run(question);
    db.prepare('DELETE FROM theories WHERE id = ?').run(id);
  });
}

export type ManagedQuestion = {
  id: number;
  name: string;
  wording: string;
  type: Question['type'];
  unit: string;
  options: string[];
  win: NonNullable<Question['win']>;
  /** It has answers, so its unit and options are fixed. */
  recorded: boolean;
  /** Your AI worded its calls. */
  sayings: boolean;
  /** Other theories that ask the same question. */
  alsoIn: string[];
};
export type Managed = {
  id: number;
  name: string;
  pace: Theory['pace'];
  stopped: boolean;
  targets: ManagedQuestion[];
  /** result: also one of the targets, so it is edited there. */
  clues: (ManagedQuestion & { result: boolean })[];
  removed: { id: number; name: string; role: Role }[];
  /** What deleting it would take away. */
  answers: number;
  calls: number;
  room: { targets: number; clues: number };
  /** Questions other daily theories already ask. */
  shared: { id: number; name: string }[];
};

/** Everything that can be managed: running theories first, then stopped ones. */
export function managed(db: DatabaseSync): Managed[] {
  const rows = db.prepare("SELECT id, archived_at IS NOT NULL AS stopped FROM theories WHERE pace != 'quick' ORDER BY stopped, id").all() as { id: number; stopped: number }[];
  return rows.map(({ id, stopped }) => {
    const theory = findTheory(db, String(id))!;
    const show = (q: AskedQuestion): ManagedQuestion => ({
      id: Number(q.id),
      name: q.name,
      wording: q.wording,
      type: q.type,
      unit: q.unit ?? '',
      options: q.options ?? [],
      win: q.win ?? 'none',
      recorded: isRecorded(db, Number(q.id)),
      sayings: q.sayings !== undefined,
      alsoIn: usersOf(db, Number(q.id)).filter((t) => t.id !== id).map((t) => t.name),
    });
    const used = new Set([...theory.targets, ...theory.clues].map((q) => q.id));
    return {
      id,
      name: theory.name,
      pace: theory.pace,
      stopped: stopped === 1,
      targets: theory.targets.map(show),
      clues: theory.clues.map((c) => ({ ...show(c), result: theory.targets.some((t) => t.id === c.id) })),
      removed: [...theory.oldTargets.map((q) => ({ id: Number(q.id), name: q.name, role: 'target' as const })), ...theory.oldClues.filter((c) => !theory.oldTargets.some((t) => t.id === c.id)).map((q) => ({ id: Number(q.id), name: q.name, role: 'clue' as const }))],
      answers: count(db, OWN_ANSWERS, id),
      calls: count(db, 'calls WHERE theory_id = ?', id),
      room: { targets: MAX_TARGETS - theory.targets.length, clues: MAX_CLUES - theory.clues.length },
      shared: theory.pace === 'daily' ? sharedQuestions(db).filter((q) => !used.has(q.id)).map((q) => ({ id: Number(q.id), name: q.name })) : [],
    };
  });
}
