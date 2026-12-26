import type { DatabaseSync } from 'node:sqlite';
import { cameTrue, optionName, replay, usualCameTrue, type Engine } from '../engine/engine.ts';
import { trackRecord, type TrackRecord } from '../engine/honesty.ts';
import { claimSentence, reasonSentence, revealSentence, verdict, type Verdict } from '../engine/language.ts';
import type { Value } from '../engine/types.ts';
import { together } from './open.ts';
import { loadTheory, saveAnswer, saveCall, toCall, type SavedCall, type Theory } from './theories.ts';

/** How many past rounds the tape on the card shows. */
const TAPE = 40;

export type Round = {
  number: number;
  answer: Value;
  /** Missing for the very first round, which has nothing to go on. */
  call?: { option: number; sure: number; hit: boolean };
};

export type Reveal = Round & { verdict?: Verdict; sentence: string; reason: string };

/** Everything the card may know. The waiting call's side is left out on purpose. */
export type QuickState = {
  theory: number;
  name: string;
  options: string[];
  turn: number;
  number: number;
  /** How sure the sealed call is, or null when there isn't one yet. */
  sealed: number | null;
  last: Reveal | null;
  tape: Round[];
  record: TrackRecord;
};

type TurnRow = { id: number; number: number };

/** Keeps the engine between answers, so each one is added instead of relearning everything. */
const engines = new WeakMap<DatabaseSync, Map<number, { engine: Engine; lastTurn: number }>>();

function engineFor(db: DatabaseSync, theory: Theory): Engine {
  const [target] = theory.targets;
  let known = engines.get(db);
  if (!known) engines.set(db, (known = new Map()));
  const settled = db
    .prepare('SELECT t.number, a.value FROM turns t JOIN answers a ON a.turn_id = t.id AND a.question_id = ? WHERE t.theory_id = ? AND t.number > ? ORDER BY t.number')
    .all(Number(target.id), theory.id, known.get(theory.id)?.lastTurn ?? 0) as { number: number; value: number }[];
  const turns = settled.map((r) => ({ clues: {}, results: { [target.id]: r.value } }));
  const lastTurn = settled.at(-1)?.number;
  const cached = known.get(theory.id);
  if (!cached) {
    const engine = replay(target, theory.clues, theory.pace, turns);
    known.set(theory.id, { engine, lastTurn: lastTurn ?? 0 });
    return engine;
  }
  for (const turn of turns) cached.engine.add(turn);
  if (lastTurn !== undefined) cached.lastTurn = lastTurn;
  return cached.engine;
}

/** After a rollback the engine may know an answer that was never saved, so it has to relearn. */
function forget(db: DatabaseSync, theory: number): void {
  engines.get(db)?.delete(theory);
}

function openTurn(db: DatabaseSync, theory: Theory): TurnRow {
  const open = db.prepare("SELECT id, number FROM turns WHERE theory_id = ? AND status = 'open' ORDER BY number LIMIT 1").get(theory.id) as TurnRow | undefined;
  return open ?? startTurn(db, theory);
}

/** Starts a turn and seals its call straight away, before any answer can arrive. */
function startTurn(db: DatabaseSync, theory: Theory): TurnRow {
  const [target] = theory.targets;
  const { last } = db.prepare('SELECT COALESCE(MAX(number), 0) AS last FROM turns WHERE theory_id = ?').get(theory.id) as { last: number };
  const number = last + 1;
  const id = Number(db.prepare('INSERT INTO turns (theory_id, number, created_at) VALUES (?, ?, ?)').run(theory.id, number, new Date().toISOString()).lastInsertRowid);
  const call = engineFor(db, theory).next({ clues: {} });
  if (call) {
    const previous = db.prepare('SELECT wording FROM calls WHERE theory_id = ? AND question_id = ? ORDER BY id DESC LIMIT 1').get(theory.id, Number(target.id)) as { wording: string } | undefined;
    const words = claimSentence(call, target, theory.pace, number, previous?.wording);
    saveCall(db, theory.id, target, id, { ...call, sentence: words.text, wording: words.wording });
  }
  return { id, number };
}

type PastRow = Parameters<typeof toCall>[0] & { number: number; value: number };

function pastRounds(db: DatabaseSync, theory: Theory): { number: number; value: number; call: SavedCall | null }[] {
  const rows = db
    .prepare(
      `SELECT t.number, a.value, c.* FROM turns t
       JOIN answers a ON a.turn_id = t.id AND a.question_id = ?
       LEFT JOIN calls c ON c.turn_id = t.id AND c.question_id = a.question_id AND c.theory_id = t.theory_id
       WHERE t.theory_id = ? AND t.status = 'settled' ORDER BY t.number`,
    )
    .all(Number(theory.targets[0].id), theory.id) as unknown as PastRow[];
  return rows.map((r) => ({ number: r.number, value: r.value, call: r.claim ? toCall(r) : null }));
}

function toRound(r: { number: number; value: number; call: SavedCall | null }): Round {
  if (r.call?.claim.kind !== 'option') return { number: r.number, answer: r.value };
  return { number: r.number, answer: r.value, call: { option: r.call.claim.option, sure: r.call.sure, hit: cameTrue(r.call.claim, r.value) } };
}

function describe(db: DatabaseSync, theory: Theory, turn: TurnRow): QuickState {
  const [target] = theory.targets;
  const past = pastRounds(db, theory);
  const sealed = db.prepare('SELECT sure FROM calls WHERE turn_id = ? AND question_id = ?').get(turn.id, Number(target.id)) as { sure: number } | undefined;
  const latest = past.at(-1);
  let last: Reveal | null = null;
  if (latest) {
    const { call } = latest;
    last = call
      ? {
          ...toRound(latest),
          verdict: verdict(call.claim, latest.value, target),
          sentence: revealSentence(call, latest.value, target),
          reason: reasonSentence(call.reason, target, theory.clues, call.claim),
        }
      : { ...toRound(latest), sentence: `You picked ${optionName(target, latest.value)}. Now I have something to go on.`, reason: '' };
  }
  return {
    theory: theory.id,
    name: theory.name,
    options: target.options ?? ['no', 'yes'],
    turn: turn.id,
    number: turn.number,
    sealed: sealed?.sure ?? null,
    last,
    tape: past.slice(-TAPE).map(toRound),
    record: trackRecord(past.flatMap((r) => (r.call ? [{ hit: cameTrue(r.call.claim, r.value), usualHit: usualCameTrue(r.call, r.value) }] : []))),
  };
}

export function quickState(db: DatabaseSync, theoryId: number): QuickState {
  const theory = loadTheory(db, theoryId);
  return describe(db, theory, together(db, () => openTurn(db, theory)));
}

export class StaleTurn extends Error {}

/** Settles the open turn and seals the next call. Answering an old turn is refused. */
export function answerQuick(db: DatabaseSync, theoryId: number, turnId: number, value: Value): QuickState {
  const theory = loadTheory(db, theoryId);
  if (theory.pace !== 'quick') throw new RangeError('That theory is not a quick one.');
  const [target] = theory.targets;
  const count = target.options?.length ?? 2;
  if (!Number.isInteger(value) || value < 0 || value >= count) throw new RangeError('That is not one of the options.');
  try {
    const next = together(db, () => {
      const turn = openTurn(db, theory);
      if (turn.id !== turnId) throw new StaleTurn('That round is already over.');
      saveAnswer(db, turn.id, target, value);
      db.prepare("UPDATE turns SET status = 'settled' WHERE id = ?").run(turn.id);
      return startTurn(db, theory);
    });
    return describe(db, theory, next);
  } catch (error) {
    forget(db, theory.id);
    throw error;
  }
}
