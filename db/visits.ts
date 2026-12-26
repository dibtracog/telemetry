import type { DatabaseSync } from 'node:sqlite';
import { cameTrue, type Engine, optionName, replay, usualCameTrue } from '../engine/engine.ts';
import { trackRecord, type TrackRecord } from '../engine/honesty.ts';
import { observation, claimSentence, dareSentence, reasonSentence, revealSentence, shiftSentence, verdict, withUnit, type Verdict } from '../engine/language.ts';
import { allShifts } from '../engine/shifts.ts';
import type { Answers, Claim, Question, Turn as EngineTurn, Value } from '../engine/types.ts';
import { canStillCall, dayFrom, dayName, dayNumber, dayOf, weekdayOf } from './days.ts';
import { together } from './open.ts';
import { activeTheories, isPossible, loadTheory, Refused, saveAnswer, saveCall, toCall, type AskedQuestion, type SavedCall, type Theory } from './theories.ts';

/** Missed days further back than this are not offered. */
export const FILL_IN = 7;

/**
 * One moment that gets answered: a day, shared by all daily theories, or one
 * time of a single theory. at counts them, so the one before is always at - 1.
 */
type Turn = { id: number; at: number; status: 'open' | 'settled' | 'skipped' };

export type Ask = {
  id: number;
  name: string;
  wording: string;
  type: Question['type'];
  unit?: string;
  options?: string[];
  /** Results outside this are so unusual that they are probably a typo. */
  expected?: [number, number];
};

export type Visit = { at: number; title: string; asks: Ask[] };

export type ShownCall = {
  theory: number;
  target: number;
  name: string;
  unit?: string;
  options?: string[];
  claim: Claim;
  sure: number;
  sentence: string;
  reason: string;
  /** What would prove the call wrong. */
  dare: string;
  record: TrackRecord;
  /** The latest results, oldest first, which give the picture its scale. */
  results: Value[];
};

export type Reveal = {
  name: string;
  unit?: string;
  options?: string[];
  result: Value;
  /** Missing when there was no call to judge. */
  call?: { claim: Claim; sure: number; verdict: Verdict; reason: string; record: TrackRecord };
  sentence: string;
  /** The results before this one. */
  results: Value[];
};

export type CardState = {
  /** null is the shared daily card. */
  theory: number | null;
  names: { id: number; name: string }[];
  today: string;
  /** What gets asked next, if anything can be. */
  visit: Visit | null;
  /** clues: this entry's clues come before its call. ask: that day is over, so ask by itself. missing: days without a call. first: a new theory joining a finished day. */
  mode: 'wait' | 'clues' | 'ask' | 'missing' | 'first' | 'done';
  missing: string[];
  /** What the calls are about, such as "Saturday 27 December". */
  about: string;
  calls: ShownCall[];
  /** Changes in you that have only just become clear. */
  news: string[];
};

export type Settled = { reveals: Reveal[]; state: CardState };

export class Stale extends Error {}

/** How many past results a picture shows. */
const RECENT = 30;
const optionsOf = (q: Question): string[] | undefined => (q.type === 'yes_no' ? ['no', 'yes'] : q.options);

export const isDaily = (theory: number | null): theory is null => theory === null;

/** Every answer that matters to a theory, by moment and question. */
export function history(db: DatabaseSync, theory: Theory): Map<number, Answers> {
  const ids = [...new Set([...theory.targets, ...theory.clues].map((q) => Number(q.id)))];
  const where = theory.pace === 'daily' ? 't.theory_id IS NULL' : 't.theory_id = ?';
  const rows = db
    .prepare(`SELECT t.day, t.number, a.question_id AS q, a.value FROM answers a JOIN turns t ON t.id = a.turn_id WHERE ${where} AND a.question_id IN (${ids.map(() => '?').join()})`)
    .all(...(theory.pace === 'daily' ? ids : [theory.id, ...ids])) as { day: string | null; number: number | null; q: number; value: number }[];
  const past = new Map<number, Answers>();
  for (const r of rows) {
    const at = r.day === null ? r.number! : dayNumber(r.day);
    const answers = past.get(at) ?? {};
    answers[r.q] = r.value;
    past.set(at, answers);
  }
  return past;
}

export const resultsOf = (past: Map<number, Answers>, id: string): { at: number; value: number }[] =>
  [...past].filter(([, a]) => typeof a[id] === 'number').map(([at, a]) => ({ at, value: a[id]! })).sort((a, b) => a.at - b.at);

/** Clues that aren't results themselves, so they can be known before the results are. */
const pureClues = (theory: Theory): AskedQuestion[] => theory.clues.filter((c) => !theory.targets.some((t) => t.id === c.id));

/**
 * What the app may know before a result. In a daily theory, tonight's clues
 * predict tomorrow. In a theory about separate entries, such as exams, an
 * entry's own clues predict its result. Results used as clues always come from
 * the moment before.
 */
export function known(theory: Theory, target: Question, past: Map<number, Answers>, at: number): { clues: Answers; weekday?: number } {
  const before = past.get(at - 1) ?? {};
  const own = new Set(theory.pace === 'daily' ? [] : pureClues(theory).map((c) => c.id));
  const clues = Object.fromEntries(theory.clues.filter((c) => c.id !== target.id).map((c) => [c.id, (own.has(c.id) ? past.get(at) : before)?.[c.id]]));
  return theory.pace === 'daily' ? { clues, weekday: weekdayOf(dayFrom(at)) } : { clues };
}

/** A target's history as the engine sees it: what was known, then what happened. */
export function turnsOf(theory: Theory, target: Question, past: Map<number, Answers>): { at: number; turn: EngineTurn }[] {
  return resultsOf(past, target.id).map(({ at, value }, i, all) => ({ at, turn: { ...known(theory, target, past, at), results: { [target.id]: value }, gapBefore: i > 0 && at !== all[i - 1].at + 1 } }));
}

export const cluesFor = (theory: Theory, target: Question): AskedQuestion[] => theory.clues.filter((c) => c.id !== target.id);

/** Relearns a target from everything recorded, so corrections and changed clues need no special care. */
export function learn(theory: Theory, target: Question, past: Map<number, Answers>): { engine: Engine; last: number } {
  const turns = turnsOf(theory, target, past);
  const engine = replay(target, cluesFor(theory, target), theory.pace, turns.map((t) => t.turn));
  return { engine, last: turns.at(-1)?.at ?? NaN };
}

/** Makes any call this moment is still missing. Existing calls are never touched. */
function makeCalls(db: DatabaseSync, turn: Turn, theories: Theory[], now: Date): void {
  for (const theory of theories) {
    if (theory.pace === 'daily' && !canStillCall(dayFrom(turn.at), now)) continue;
    let past: Map<number, Answers> | undefined;
    for (const target of theory.targets) {
      if (db.prepare('SELECT 1 FROM calls WHERE theory_id = ? AND question_id = ? AND turn_id = ?').get(theory.id, Number(target.id), turn.id)) continue;
      past ??= history(db, theory);
      if (typeof past.get(turn.at)?.[target.id] === 'number') continue;
      const { engine, last } = learn(theory, target, past);
      const call = engine.next(known(theory, target, past, turn.at), last !== turn.at - 1);
      if (!call) continue;
      const previous = db.prepare('SELECT wording FROM calls WHERE theory_id = ? AND question_id = ? ORDER BY id DESC LIMIT 1').get(theory.id, Number(target.id)) as { wording: string } | undefined;
      const words = claimSentence(call, target, theory.pace, turn.at, previous?.wording);
      saveCall(db, theory.id, target, turn.id, { ...call, sentence: words.text, wording: words.wording });
    }
  }
}

/** An entry's clues are asked first, once there is a result to learn from. Without any, everything is asked at once. */
function cluesComeFirst(db: DatabaseSync, theory: Theory, turn: Turn): boolean {
  const own = pureClues(theory);
  if (theory.pace === 'daily' || !own.length || callsOn(db, theory, turn).size) return false;
  const past = history(db, theory);
  return theory.targets.some((t) => resultsOf(past, t.id).length > 0) && !own.some((c) => typeof past.get(turn.at)?.[c.id] === 'number');
}

/** What is left to ask about an entry, in the order it becomes known. */
function entryAsks(db: DatabaseSync, theory: Theory, turn: Turn): Ask[] {
  const all = asks(db, [theory], turn);
  const isClue = (a: Ask): boolean => pureClues(theory).some((c) => Number(c.id) === a.id);
  const clues = all.filter(isClue);
  if (cluesComeFirst(db, theory, turn)) return clues;
  // A clue that was skipped stays skipped.
  const past = history(db, theory).get(turn.at) ?? {};
  const asked = pureClues(theory).some((c) => typeof past[c.id] === 'number');
  return [...(asked ? [] : clues), ...all.filter((a) => !isClue(a))];
}

type TurnRow = { id: number; day: string | null; number: number | null; status: Turn['status'] };
const toTurn = (r: TurnRow): Turn => ({ id: r.id, at: r.day === null ? r.number! : dayNumber(r.day), status: r.status });

function turnAt(db: DatabaseSync, theory: number | null, at: number): Turn | undefined {
  const row = isDaily(theory)
    ? db.prepare('SELECT id, day, number, status FROM turns WHERE theory_id IS NULL AND day = ?').get(dayFrom(at))
    : db.prepare('SELECT id, day, number, status FROM turns WHERE theory_id = ? AND number = ?').get(theory, at);
  return row && toTurn(row as TurnRow);
}

/** The first open moment, and the last one of any kind. */
export function edges(db: DatabaseSync, theory: number | null): { open?: Turn; last?: Turn } {
  const find = (status: string, order: string): Turn | undefined => {
    const row = db.prepare(`SELECT id, day, number, status FROM turns WHERE theory_id IS ? ${status} ORDER BY day ${order}, number ${order} LIMIT 1`).get(theory);
    return row && toTurn(row as TurnRow);
  };
  return { open: find("AND status = 'open'", 'ASC'), last: find('', 'DESC') };
}

function startTurn(db: DatabaseSync, theory: number | null, at: number, status: Turn['status']): Turn {
  const [day, number] = isDaily(theory) ? [dayFrom(at), null] : [null, at];
  const id = db.prepare('INSERT INTO turns (theory_id, day, number, status, created_at) VALUES (?, ?, ?, ?, ?)').run(theory, day, number, status, new Date().toISOString()).lastInsertRowid;
  return { id: Number(id), at, status };
}

const setStatus = (db: DatabaseSync, turn: Turn, status: Turn['status']): unknown => db.prepare('UPDATE turns SET status = ? WHERE id = ?').run(status, turn.id);

/** A theory only asks about days from the one it was made on. */
const startedBy = (theories: Theory[], at: number): Theory[] => theories.filter((t) => t.pace !== 'daily' || dayNumber(dayOf(new Date(t.created))) <= at);

/** Values so far outside the past ones that they look like a slip, such as 300 for 30. */
function expectedRange(values: number[]): [number, number] | undefined {
  const low = Math.min(...values);
  const high = Math.max(...values);
  if (values.length < 3 || high === low) return undefined;
  const room = 1.5 * Math.max(high - low, Math.abs(high) / 2);
  return [low >= 0 ? 0 : low - room, high + room];
}

export function asks(db: DatabaseSync, theories: Theory[], turn: Turn | undefined): Ask[] {
  const questions = new Map<string, { q: AskedQuestion; past: Map<number, Answers> }>();
  const loaded = theories.map((t) => ({ t, past: history(db, t) }));
  for (const { t, past } of loaded) for (const q of t.targets) questions.set(q.id, { q, past });
  for (const { t, past } of loaded) for (const q of t.clues) if (!questions.has(q.id)) questions.set(q.id, { q, past });
  return [...questions.values()]
    .filter(({ q, past }) => !turn || typeof past.get(turn.at)?.[q.id] !== 'number')
    .map(({ q, past }) => ({
      id: Number(q.id),
      name: q.name,
      wording: q.wording,
      type: q.type,
      unit: q.unit,
      options: q.options,
      expected: q.type === 'number' ? expectedRange(resultsOf(past, q.id).map((r) => r.value)) : undefined,
    }));
}

type CallRow = Parameters<typeof toCall>[0] & { question_id: number };

export function callsOn(db: DatabaseSync, theory: Theory, turn: Turn): Map<string, SavedCall> {
  const rows = db.prepare('SELECT * FROM calls WHERE theory_id = ? AND turn_id = ?').all(theory.id, turn.id) as unknown as CallRow[];
  return new Map(rows.map((r) => [String(r.question_id), toCall(r)]));
}

/** Judged from the saved calls and the answers as they are now, so a correction is counted at once. */
export function recordOf(db: DatabaseSync, theory: Theory, target: Question): TrackRecord {
  const rows = db
    .prepare('SELECT c.*, a.value FROM calls c JOIN answers a ON a.turn_id = c.turn_id AND a.question_id = c.question_id WHERE c.theory_id = ? AND c.question_id = ? ORDER BY c.id')
    .all(theory.id, Number(target.id)) as unknown as (CallRow & { value: number })[];
  return trackRecord(rows.map(r => {
    const call = toCall(r);
    return { hit: cameTrue(call.claim, r.value), usualHit: usualCameTrue(call, r.value) };
  }));
}

export const reasonFor = (theory: Theory, target: Question, call: SavedCall): string => reasonSentence(call.reason, target, [...theory.clues, ...theory.oldClues], call.claim);

/** The call was worded the evening before. On the day itself, "tomorrow" would be wrong. */
export function spoken(sentence: string, theory: Theory, at: number, today: number): string {
  if (theory.pace !== 'daily' || at > today) return sentence;
  return sentence.replace(/\btomorrow\b/gi, at === today ? 'today' : `on ${dayName(dayFrom(at)).split(' ')[0]}`);
}

export function showCall(db: DatabaseSync, theory: Theory, target: AskedQuestion, call: SavedCall, past: Map<number, Answers>): ShownCall {
  const results = resultsOf(past, target.id).slice(-RECENT).map(r => r.value);
  return {
    theory: theory.id,
    target: Number(target.id),
    name: target.name,
    unit: target.unit,
    options: optionsOf(target),
    claim: call.claim,
    sure: call.sure,
    sentence: call.sentence,
    reason: call.reason.kind === 'early' || (results.length <= 7 && call.reason.kind === 'none')
      ? observation(target, results) : reasonFor(theory, target, call),
    dare: dareSentence(call.claim, target),
    record: recordOf(db, theory, target),
    results,
  };
}

type FoundShift = { sentence: string; /** The moment the change began. */ from: number; /** Results since it became clear. */ ago: number };

export function shiftsOf(theory: Theory, target: Question, past: Map<number, Answers>): FoundShift[] {
  const turns = turnsOf(theory, target, past);
  return allShifts(target, cluesFor(theory, target), turns.map((t) => t.turn)).map((s) => ({ sentence: shiftSentence(s, target, theory.clues), from: turns[s.from].at, ago: turns.length - 1 - s.seen }));
}

function shownCalls(db: DatabaseSync, theories: Theory[], turn: Turn, today: number): ShownCall[] {
  return theories.flatMap((theory) => {
    const calls = callsOn(db, theory, turn);
    const past = history(db, theory);
    return theory.targets.flatMap((target): ShownCall[] => {
      const call = calls.get(target.id);
      if (!call) return [];
      return [showCall(db, theory, target, { ...call, sentence: spoken(call.sentence, theory, turn.at, today) }, past)];
    });
  });
}

/** A change is news until three more results have come in. */
const newsFor = (db: DatabaseSync, theories: Theory[]): string[] =>
  theories.flatMap((theory) => {
    const past = history(db, theory);
    return theory.targets.flatMap((target) => shiftsOf(theory, target, past).filter((s) => s.ago < 3).map((s) => s.sentence));
  });

export function describe(db: DatabaseSync, theory: number | null, now: Date): CardState {
  const today = dayNumber(dayOf(now));
  const theories = isDaily(theory) ? activeTheories(db, 'daily') : [loadTheory(db, theory)];
  const base = { theory, names: theories.map(({ id, name }) => ({ id, name })), today: dayOf(now), missing: [] as string[], calls: [] as ShownCall[], about: '', news: [] as string[] };
  if (!theories.length) return { ...base, visit: null, mode: 'done' };
  const title = (at: number): string => (isDaily(theory) ? dayName(dayFrom(at)) : `Entry ${at}`);

  let { open, last } = edges(db, theory);
  // A day left open by theories that have since gone has nothing to ask any more.
  while (open && !startedBy(theories, open.at).length) {
    setStatus(db, open, 'skipped');
    ({ open, last } = edges(db, theory));
  }

  if (!open) {
    if (isDaily(theory)) {
      const missing: number[] = [];
      for (let at = Math.max((last?.at ?? today) + 1, today - FILL_IN); at < today; at++) if (startedBy(theories, at).length) missing.push(at);
      if (missing.length) {
        const [first] = missing;
        return { ...base, visit: { at: first, title: title(first), asks: asks(db, startedBy(theories, first), undefined) }, mode: 'missing', missing: missing.map(title) };
      }
    }
    open = startTurn(db, theory, isDaily(theory) ? Math.max((last?.at ?? 0) + 1, today) : (last?.at ?? 0) + 1, 'open');
  }
  const current = startedBy(theories, open.at);
  if (!isDaily(theory) && cluesComeFirst(db, current[0], open)) return { ...base, about: title(open.at), visit: { at: open.at, title: title(open.at), asks: entryAsks(db, current[0], open) }, mode: 'clues' };
  makeCalls(db, open, current, now);
  const state = { ...base, about: title(open.at), calls: shownCalls(db, current, open, today), news: newsFor(db, current) };
  const visit = (turn: Turn, who: Theory[]): Visit => ({ at: turn.at, title: title(turn.at), asks: isDaily(theory) ? asks(db, who, turn) : entryAsks(db, who[0], turn) });
  if (!isDaily(theory) || open.at === today) return { ...state, visit: visit(open, current), mode: 'wait' };
  if (open.at < today) return { ...state, visit: visit(open, current), mode: 'ask' };

  // Today is done. A theory made since then can still join in, and get its first call.
  const turn = turnAt(db, theory, today);
  const fresh = turn ? startedBy(theories, today).filter((t) => !t.targets.some((q) => resultsOf(history(db, t), q.id).length)) : [];
  const joining = turn && fresh.length ? visit(turn, fresh) : null;
  return joining?.asks.length ? { ...state, visit: joining, mode: 'first' } : { ...state, visit: null, mode: 'done' };
}

/** Where a card stands right now. Opens the next day or entry when it is time. */
export function cardState(db: DatabaseSync, theory: number | null, now = new Date()): CardState {
  return together(db, () => describe(db, theory, now));
}

function revealsFor(db: DatabaseSync, theories: Theory[], turn: Turn, answered: Set<string>): Reveal[] {
  const reveals: Reveal[] = [];
  for (const theory of theories) {
    const calls = callsOn(db, theory, turn);
    const past = history(db, theory);
    for (const target of theory.targets) {
      const result = past.get(turn.at)?.[target.id];
      if (typeof result !== 'number' || !answered.has(target.id)) continue;
      const call = calls.get(target.id);
      const previous = resultsOf(past, target.id).filter(r => r.at < turn.at).map(r => r.value);
      const results = previous.slice(-RECENT);
      const about = { name: target.name, unit: target.unit, options: optionsOf(target), result, results };
      if (!call) {
        const shown = target.type === 'number' ? withUnit(result, target.unit) : optionName(target, result);
        reveals.push({ ...about, sentence: `Noted. ${shown.charAt(0).toUpperCase()}${shown.slice(1)}, and there was no call to beat.` });
        continue;
      }
      reveals.push({
        ...about,
        call: { claim: call.claim, sure: call.sure, verdict: verdict(call.claim, result, target), reason: reasonFor(theory, target, call), record: recordOf(db, theory, target) },
        sentence: revealSentence(call, result, target, previous),
      });
    }
  }
  return reveals;
}

/** Saves one visit: all its answers, or none. Questions left out or null were skipped. */
export function settle(db: DatabaseSync, theory: number | null, at: number, answers: Record<string, unknown>, now = new Date()): Settled {
  return together(db, () => {
    const before = describe(db, theory, now);
    if (before.visit?.at !== at) throw new Stale('That was already answered.');
    const theories = startedBy(isDaily(theory) ? activeTheories(db, 'daily') : [loadTheory(db, theory)], at);
    const questions = new Map(theories.flatMap((t) => [...t.targets, ...t.clues]).map((q) => [q.id, q]));
    const asked = new Set(before.visit.asks.map((a) => String(a.id)));
    // Another tab may have answered this entry's clues already, so a skip meant for those must not skip the result.
    if (Object.entries(answers).some(([id, value]) => value === null && !asked.has(id))) throw new Stale('That was already answered.');
    const given = Object.entries(answers).filter(([, value]) => value !== null);
    for (const [id, value] of given) if (!asked.has(id) || !isPossible(questions.get(id)!, value)) throw new Refused("One of those answers isn't possible.");

    const turn = turnAt(db, theory, at) ?? startTurn(db, theory, at, 'open');
    for (const [id, value] of given) saveAnswer(db, turn.id, questions.get(id)!, value as Value, before.mode === 'missing');
    if (before.mode === 'clues') {
      makeCalls(db, turn, theories, now);
      return { reveals: [], state: describe(db, theory, now) };
    }
    if (before.mode !== 'first') setStatus(db, turn, given.length ? 'settled' : 'skipped');
    // Read the reveals first: describing the new state may already open the next day.
    const reveals = before.mode === 'missing' ? [] : revealsFor(db, theories, turn, new Set(given.map(([id]) => id)));
    return { reveals, state: describe(db, theory, now) };
  });
}

/** Leaves all missed days empty and moves on. */
export function skipMissing(db: DatabaseSync, now = new Date()): CardState {
  return together(db, () => {
    const { mode, missing, visit } = describe(db, null, now);
    if (mode === 'missing') missing.forEach((_, i) => startTurn(db, null, visit!.at + i, 'skipped'));
    return describe(db, null, now);
  });
}

export type PastEntry = { turn: number; title: string; answers: { question: number; value: number | null }[]; /** Per target: did the call come true? */ calls: { question: number; hit: boolean | null }[] };
export type TheoryPage = { id: number; name: string; pace: Theory['pace']; archived: boolean; targets: Ask[]; clues: Ask[]; entries: PastEntry[] };

/** Everything the theory's own page shows, newest entry first. */
export function theoryPage(db: DatabaseSync, id: number): TheoryPage {
  const theory = loadTheory(db, id);
  const daily = theory.pace === 'daily';
  const { archived_at } = db.prepare('SELECT archived_at FROM theories WHERE id = ?').get(id) as { archived_at: string | null };
  const list = asks(db, [theory], undefined);
  const past = history(db, theory);
  const rows = db
    .prepare(`SELECT id, day, number, status FROM turns WHERE theory_id IS ? AND status != 'open' ${daily ? 'AND day >= ?' : ''} ORDER BY day DESC, number DESC LIMIT 14`)
    .all(...(daily ? [null, dayOf(new Date(theory.created))] : [id])) as unknown as TurnRow[];
  const isTarget = (a: Ask): boolean => theory.targets.some((t) => Number(t.id) === a.id);
  return {
    id,
    name: theory.name,
    pace: theory.pace,
    archived: archived_at !== null,
    targets: list.filter(isTarget),
    clues: theory.clues.flatMap((c) => list.filter((a) => a.id === Number(c.id) && !isTarget(a))).concat(list.filter((a) => isTarget(a) && theory.clues.some((c) => Number(c.id) === a.id))),
    entries: rows.map((r) => {
      const turn = toTurn(r);
      const calls = callsOn(db, theory, turn);
      const answers = past.get(turn.at) ?? {};
      return {
        turn: turn.id,
        title: daily ? dayName(dayFrom(turn.at)) : `Entry ${turn.at}`,
        answers: list.map((a) => ({ question: a.id, value: answers[a.id] ?? null })),
        calls: theory.targets.map((t) => {
          const call = calls.get(t.id);
          const value = answers[t.id];
          return { question: Number(t.id), hit: call && typeof value === 'number' ? cameTrue(call.claim, value) : null };
        }),
      };
    }),
  };
}

/** Changes a recorded answer, or adds one that was skipped. The calls stay as they were made. */
export function correct(db: DatabaseSync, theoryId: number, turnId: number, questionId: number, value: unknown): void {
  together(db, () => {
    const theory = loadTheory(db, theoryId);
    const question = [...theory.targets, ...theory.clues].find((q) => Number(q.id) === questionId);
    const turn = db.prepare("SELECT id, day, number, status FROM turns WHERE id = ? AND status != 'open' AND theory_id IS ?").get(turnId, theory.pace === 'daily' ? null : theoryId) as TurnRow | undefined;
    if (!question || !turn) throw new Refused("That entry can't be changed.");
    if (!isPossible(question, value)) throw new Refused("That answer isn't possible.");
    const changed = db.prepare('UPDATE answers SET value = ?, corrected_at = ? WHERE turn_id = ? AND question_id = ?').run(value, new Date().toISOString(), turnId, questionId).changes;
    if (!changed) saveAnswer(db, turnId, question, value, !db.prepare('SELECT 1 FROM calls WHERE turn_id = ? AND question_id = ?').get(turnId, questionId));
    if (turn.status === 'skipped') setStatus(db, toTurn(turn), 'settled');
  });
}

