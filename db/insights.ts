import type { DatabaseSync } from 'node:sqlite';
import { WEEKDAY } from '../engine/clues.ts';
import { cameTrue } from '../engine/engine.ts';
import type { TrackRecord } from '../engine/honesty.ts';
import { observation, claimSentence, linkLabel, linkSentence, verdict, type Verdict } from '../engine/language.ts';
import { sameDayLinks } from '../engine/sameday.ts';
import type { Answers, Claim, Link, MethodName, Question, Value } from '../engine/types.ts';
import { dayFrom, dayName, dayNumber, dayOf } from './days.ts';
import { together } from './open.ts';
import { toCall, isPossible, loadTheory, Refused, stoppedTheories, type AskedQuestion, type Theory } from './theories.ts';
import { asks, callsOn, cluesFor, describe, edges, history, known, learn, recordOf, resultsOf, shiftsOf, showCall, spoken, type Ask, type ShownCall } from './visits.ts';

/** next: tonight's clues and tomorrow's result. same: things that go together on one day. entry: an entry's own clues. */
export type When = 'next' | 'same' | 'entry';
export type MapLink = { clue: number; target: number; when: When; stage: Link['stage']; /** Only links have a size. */ label?: string; strength: number };
export type MapClue = Ask & { value: Value | null };
export type TheoryMap = {
  id: number;
  /** What the calls are about, such as "Saturday 27 December". */
  about: string;
  clues: MapClue[];
  targets: { id: number; name: string; call: ShownCall | null }[];
  links: MapLink[];
  /** Every proven link in words, strongest first. */
  found: { when: When; target: number; sentence: string }[];
};

function spread(values: number[]): number {
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(values.length, 1);
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(values.length, 1));
}

/** 0 to 1: how much of the target's usual ups and downs one ordinary step of the clue is worth. */
function strengthOf(link: Link, target: Question, clue: Question | undefined, past: Map<number, Answers>): number {
  if (target.type !== 'number') return Math.min(1, Math.abs(link.effect) * 2);
  const values = (id: string): number[] => resultsOf(past, id).map((r) => r.value);
  const step = clue?.type === 'number' ? 2 * spread(values(clue.id)) : 1;
  return Math.min(1, (Math.abs(link.effect) * step) / (2 * spread(values(target.id)) || 1));
}

const RANK = { none: 0, maybe: 1, link: 2 };

/** All links of one target, next day and same day. */
function linksOf(theory: Theory, target: AskedQuestion, past: Map<number, Answers>): { link: Link; when: When; strength: number }[] {
  const clues = cluesFor(theory, target);
  const daily = theory.pace === 'daily';
  const rate = (when: When) => (link: Link) => ({ link, when, strength: strengthOf(link, target, clues.find((c) => c.id === link.clue), past) });
  const next = learn(theory, target, past).engine.links().map(rate(daily ? 'next' : 'entry'));
  if (!daily) return next;
  const days = resultsOf(past, target.id).map(({ at, value }) => ({ clues: past.get(at)!, results: { [target.id]: value } }));
  return [...next, ...sameDayLinks(target, clues, days).map(rate('same'))];
}

/** The open moment, or the one that would come next. */
function upcoming(db: DatabaseSync, theory: Theory, today: number): number {
  const { open, last } = edges(db, theory.pace === 'daily' ? null : theory.id);
  if (theory.pace !== 'daily') return open?.at ?? (last?.at ?? 0) + 1;
  return open?.at ?? today;
}

function clueValues(theory: Theory, past: Map<number, Answers>, at: number): Answers {
  return Object.assign({}, ...theory.targets.map((t) => known(theory, t, past, at).clues)) as Answers;
}

export function theoryMap(db: DatabaseSync, id: number, now = new Date()): TheoryMap {
  return together(db, () => {
    const theory = loadTheory(db, id);
    const today = dayNumber(dayOf(now));
    // Looking at a stopped theory must not start it asking or calling again.
    const stopped = stoppedTheories(db).some((t) => t.id === id);
    const state = stopped ? { about: '', calls: [] } : describe(db, theory.pace === 'daily' ? null : id, now);
    const past = history(db, theory);
    const at = upcoming(db, theory, today);
    const values = clueValues(theory, past, at);
    const list = asks(db, [theory], undefined);
    const all = theory.targets.flatMap((target) => linksOf(theory, target, past).map((l) => ({ ...l, target })));
    const pairs = new Map<string, MapLink>();
    for (const { link, when, strength, target } of all) {
      if (link.clue === WEEKDAY) continue;
      const key = `${link.clue} ${target.id} ${when}`;
      const old = pairs.get(key);
      if (old && (RANK[old.stage] > RANK[link.stage] || (old.stage === link.stage && old.strength >= strength))) continue;
      pairs.set(key, { clue: Number(link.clue), target: Number(target.id), when, stage: link.stage, strength, label: link.stage === 'link' ? linkLabel(link, target) : undefined });
    }
    return {
      id,
      about: state.about,
      clues: theory.clues.map((c) => ({ ...list.find((a) => a.id === Number(c.id))!, value: values[c.id] ?? null })),
      targets: theory.targets.map((t) => ({ id: Number(t.id), name: t.name, call: state.calls.find((c) => c.theory === id && c.target === Number(t.id)) ?? null })),
      links: [...pairs.values()],
      found: all
        .filter((l) => l.link.stage === 'link')
        .sort((a, b) => b.strength - a.strength)
        .map(({ link, when, target }) => ({ when, target: Number(target.id), sentence: linkSentence(link, target, theory.clues, when) })),
    };
  });
}

/** What the calls would be with other clues. Only reads, and never saves. */
export function whatIf(db: DatabaseSync, id: number, flipped: Record<string, unknown>, now = new Date()): (ShownCall & { baseline: { claim: Claim; sure: number; source: 'saved' | 'estimate' } })[] {
  const theory = loadTheory(db, id);
  const past = history(db, theory);
  const today = dayNumber(dayOf(now));
  const at = upcoming(db, theory, today);
  const { open } = edges(db, theory.pace === 'daily' ? null : id);
  const saved = open ? callsOn(db,theory,open) : undefined;
  for (const [clue, value] of Object.entries(flipped)) {
    const question = theory.clues.find((c) => c.id === clue);
    if (!question || (value !== null && !isPossible(question, value))) throw new Refused("That clue can't be set to that.");
  }
  return theory.targets.flatMap((target) => {
    const { engine, last } = learn(theory, target, past);
    const { clues, ...rest } = known(theory, target, past, at);
    const mine = Object.fromEntries(Object.entries(flipped).filter(([clue]) => clue !== target.id)) as Answers;
    const call = engine.next({ ...rest, clues: { ...clues, ...mine } }, last !== at - 1);
    if (!call) return [];
    const words = claimSentence(call, target, theory.pace, at);
    const original = saved?.get(target.id);
    const base = original ?? engine.next({ ...rest, clues }, last !== at - 1)!;
    const shown = showCall(db, theory, target, { ...call, sentence: spoken(words.text, theory, at, today), wording: words.wording }, past);
    return [{ ...shown, baseline: { claim: base.claim, sure: base.sure, source: original ? 'saved' as const : 'estimate' as const } }];
  });
}

export type TargetEntry = { turn: number; title: string; value: Value; call?: { claim: Claim; sure: number; hit: boolean; verdict: Verdict } };
export type TargetPage = {
  theory: { id: number; name: string; pace: Theory['pace'] };
  question: Ask;
  record: TrackRecord;
  /** Oldest first. */
  entries: TargetEntry[];
  summary: {
    count: number;
    stage: 'empty' | 'early' | 'tracking';
    recent: string;
    best?: number;
    surprises: TargetEntry[];
  };
  /** How the newest call was reached. p is each method's chance that the call comes true. */
  votes: { sentence: string; sure: number; methods: { name: MethodName; p: number; weight: number }[] } | null;
  found: { when: When; sentence: string }[];
  shifts: { from: string; sentence: string }[];
};

/** One target close up. Undefined when the theory has no such target. */
export function targetPage(db: DatabaseSync, theory: Theory, questionId: number, now = new Date()): TargetPage | undefined {
  const target = theory.targets.find((t) => Number(t.id) === questionId);
  if (!target) return undefined;
  const daily = theory.pace === 'daily';
  const past = history(db, theory);
  const title = (at: number): string => (daily ? dayName(dayFrom(at)) : `Entry ${at}`);
  const turns = new Map(
    (db.prepare('SELECT id, day, number FROM turns WHERE theory_id IS ?').all(daily ? null : theory.id) as { id: number; day: string | null; number: number | null }[]).map((r) => [r.day === null ? r.number! : dayNumber(r.day), r.id]),
  );
  // Fetch this target's calls once instead of querying all targets for every entry.
  type Row = Parameters<typeof toCall>[0] & { turn_id: number };
  const saved = db.prepare('SELECT * FROM calls WHERE theory_id=? AND question_id=? ORDER BY id').all(theory.id, questionId) as unknown as Row[];
  const byTurn = new Map(saved.map(row => [row.turn_id, toCall(row)]));
  const entries = resultsOf(past, target.id).map(({ at, value }): TargetEntry => {
    const turn = turns.get(at)!;
    const call = byTurn.get(turn);
    return { turn, title: title(at), value, call: call && { claim: call.claim, sure: call.sure, hit: cameTrue(call.claim, value), verdict: verdict(call.claim, value, target) } };
  });
  const today = dayNumber(dayOf(now));
  const newest = db.prepare('SELECT t.id, t.day, t.number FROM calls c JOIN turns t ON t.id = c.turn_id WHERE c.theory_id = ? AND c.question_id = ? ORDER BY c.id DESC LIMIT 1').get(theory.id, questionId) as { id: number; day: string | null; number: number | null } | undefined;
  const about = newest && (newest.day === null ? newest.number! : dayNumber(newest.day));
  const call = newest && callsOn(db, theory, { id: newest.id, at: about!, status: 'open' }).get(target.id);
  return {
    theory: { id: theory.id, name: theory.name, pace: theory.pace },
    question: asks(db, [theory], undefined).find((a) => a.id === questionId)!,
    record: recordOf(db, theory, target),
    entries,
    summary: {
      count: entries.length,
      stage: !entries.length ? 'empty' : entries.length < 7 ? 'early' : 'tracking',
      recent: observation(target,entries.slice(-7).map(e => e.value)),
      best: entries.length && target.type === 'number' && (target.win === 'higher' || target.win === 'lower')
        ? entries.map(e => e.value).reduce((a,b) => target.win === 'higher' ? Math.max(a,b) : Math.min(a,b)) : undefined,
      surprises: entries.filter(e => e.call && !e.call.hit && e.call.sure >= 0.75).slice(-3).reverse(),
    },
    votes: call ? { sentence: spoken(call.sentence, theory, about!, today), sure: call.sure, methods: (['usual', 'patterns', 'links'] as const).map((name) => ({ name, ...call.votes[name] })) } : null,
    found: linksOf(theory, target, past)
      .filter((l) => l.link.stage === 'link')
      .sort((a, b) => b.strength - a.strength)
      .map(({ link, when }) => ({ when, sentence: linkSentence(link, target, theory.clues, when) })),
    shifts: shiftsOf(theory, target, past)
      .map((s) => ({ from: title(s.from), sentence: s.sentence }))
      .reverse(),
  };
}

