import type { DatabaseSync } from 'node:sqlite';
import { WEEKDAY } from '../engine/clues.ts';
import { Engine, optionName } from '../engine/engine.ts';
import type { Answers, Link, Question, Value } from '../engine/types.ts';
import { addDays, dayFrom, dayName, dayNumber, dayOf } from './days.ts';
import { theoryMap, type MapClue, type MapLink, type TheoryMap, type When } from './insights.ts';
import { loadTheory, type AskedQuestion, type Theory } from './theories.ts';
import { cardState, cluesFor, history, known, resultsOf, shiftsOf, turnsOf, type CardState } from './visits.ts';

/** What the pictures need to be drawn. Everything here only reads. */

/** How many colours there are for clues. */
export const COLOURS = 5;

/**
 * Each clue keeps its colour for good, even while others are removed. The first
 * five take theirs in order. A later one takes over from the clue that was
 * removed longest ago.
 */
export function colours(db: DatabaseSync, theory: number): Record<number, number> {
  const rows = db
    .prepare("SELECT question_id AS id, removed_at AS removed FROM theory_questions WHERE theory_id = ? AND role = 'clue' ORDER BY rowid")
    .all(theory) as { id: number; removed: string | null }[];
  const given: Record<number, number> = {};
  const free = rows.filter((r) => r.removed).sort((a, b) => (a.removed! < b.removed! ? -1 : 1)).map((r) => r.id);
  const taken = new Set<number>();
  // Clues in use never share a colour, so they choose before the removed ones.
  const claim = (id: number, wish: number | undefined): void => {
    const all = [...Array(COLOURS).keys()];
    const colour = wish !== undefined && !taken.has(wish) ? wish : (all.find((c) => !taken.has(c)) ?? 0);
    given[id] = colour;
    taken.add(colour);
  };
  const first = new Map(rows.slice(0, COLOURS).map((r, i) => [r.id, i]));
  const active = rows.filter((r) => !r.removed);
  for (const r of active) if (first.has(r.id)) claim(r.id, first.get(r.id));
  let next = 0;
  for (const r of active) if (!first.has(r.id)) claim(r.id, first.get(free.filter((id) => first.has(id))[next++]));
  rows.filter((r) => r.removed).forEach((r) => (given[r.id] = first.get(r.id) ?? 0));
  return given;
}

const isStopped = (db: DatabaseSync, id: number): boolean => (db.prepare('SELECT archived_at AS a FROM theories WHERE id = ?').get(id) as { a: string | null }).a !== null;

/** The moment a tree was planted. Answers brought in from before it was made count too. */
function bornAt(theory: Theory, past: Map<number, Answers>): number {
  if (theory.pace !== 'daily') return 1;
  const first = Math.min(...theory.targets.flatMap((t) => resultsOf(past, t.id).slice(0, 1).map((r) => r.at)));
  return Math.min(dayNumber(dayOf(new Date(theory.created))), first);
}

/** Days since it was planted, counting the first. For things that happen now and then, how often they did. */
function ageOf(theory: Theory, past: Map<number, Answers>, now: Date): number {
  const last = Math.max(0, ...theory.targets.flatMap((t) => resultsOf(past, t.id).slice(-1).map((r) => r.at)));
  return theory.pace === 'daily' ? Math.max(1, dayNumber(dayOf(now)) - bornAt(theory, past) + 1) : last;
}

export type Branch = {
  id: number;
  name: string;
  /** Missing for the result itself, which only gets a branch when there are no clues. */
  colour?: number;
  /** The age of the tree at each answer, oldest first. One leaf each. */
  leaves: number[];
  /** The ages between which this clue was a proven link. The last one may still be going on. */
  proven: [from: number, to: number | null][];
};
export type Grown = { id: number; name: string; pace: 'daily' | 'each_time'; paused: boolean; age: number; branches: Branch[] };

/** One tree with its whole life, so it can be drawn at any age. */
export function treeOverTime(db: DatabaseSync, theory: Theory, now = new Date()): Grown {
  const past = history(db, theory);
  const born = bornAt(theory, past);
  const colour = colours(db, theory.id);
  const agesOf = (q: Question): number[] => resultsOf(past, q.id).filter((r) => r.at >= born).map((r) => r.at - born + 1);
  const branches = theory.clues.map((c): Branch => ({ id: Number(c.id), name: c.name, colour: colour[Number(c.id)], leaves: agesOf(c), proven: [] }));
  // The engine learns answer by answer, and is asked after each one what it has proven.
  const proof = new Map<string, Map<number, Set<string>>>();
  for (const target of theory.targets) {
    const clues = cluesFor(theory, target);
    if (!clues.length) continue;
    const engine = new Engine(target, clues, theory.pace);
    for (const { at, turn } of turnsOf(theory, target, past)) {
      engine.add(turn);
      const age = at - born + 1;
      for (const link of engine.links()) {
        if (link.stage !== 'link' || link.clue === WEEKDAY) continue;
        const days = proof.get(link.clue) ?? new Map<number, Set<string>>();
        days.set(age, (days.get(age) ?? new Set()).add(target.id));
        proof.set(link.clue, days);
      }
    }
  }
  const ages = [...new Set(theory.targets.flatMap(agesOf))].sort((a, b) => a - b);
  for (const b of branches) {
    const days = proof.get(String(b.id));
    if (!days) continue;
    for (const age of ages) {
      const open = b.proven.at(-1);
      const going = open !== undefined && open[1] === null;
      if (days.has(age) && !going) b.proven.push([age, null]);
      if (!days.has(age) && going) open[1] = age;
    }
  }
  if (!branches.length) branches.push(...theory.targets.map((t): Branch => ({ id: Number(t.id), name: t.name, leaves: agesOf(t), proven: [[0, null]] })));
  return { id: theory.id, name: theory.name, pace: theory.pace as Grown['pace'], paused: isStopped(db, theory.id), age: ageOf(theory, past, now), branches };
}

/** Growing every tree again takes a while with years of answers, so each is remembered until something changes. */
const remembered = new Map<string, { stamp: string; tree: Grown }>();
function stampOf(db: DatabaseSync, now: Date): string {
  const count = (sql: string): unknown => (db.prepare(sql).get() as { n: unknown }).n;
  return [
    count('SELECT COUNT(*) || ifnull(MAX(entered_at), 0) || ifnull(MAX(corrected_at), 0) || ifnull(TOTAL(value), 0) AS n FROM answers'),
    count("SELECT group_concat(theory_id || ' ' || question_id || role || ifnull(removed_at, '')) AS n FROM theory_questions"),
    count("SELECT group_concat(id || name || ifnull(archived_at, '')) AS n FROM theories"),
    count('SELECT group_concat(id || name) AS n FROM questions'),
    dayOf(now),
  ].join('|');
}

/** Every tree in the order it was planted, with paused ones at the end. */
export function forest(db: DatabaseSync, now = new Date()): Grown[] {
  const rows = db.prepare("SELECT id FROM theories WHERE pace != 'quick' ORDER BY archived_at IS NOT NULL, id").all() as { id: number }[];
  const stamp = stampOf(db, now);
  return rows.map(({ id }) => {
    const key = `${db.location()} ${id}`;
    const old = remembered.get(key);
    if (old?.stamp === stamp) return old.tree;
    const tree = treeOverTime(db, loadTheory(db, id), now);
    remembered.set(key, { stamp, tree });
    return tree;
  });
}

/** How far a bubble goes, and how finely it moves. */
export type Scale = { min: number; max: number; step: number; /** The latest answers, oldest first. */ recent: number[]; /** Pick one: how often each option was the answer. */ counts?: number[] };

const STEPS = [0.1, 0.25, 0.5, 1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000, 50_000, 100_000, 1_000_000];
const isOn = (value: number, step: number): boolean => Math.abs(value / step - Math.round(value / step)) < 1e-6;

function fromUnit(unit = ''): Pick<Scale, 'min' | 'max' | 'step'> {
  if (/^min/i.test(unit)) return { min: 0, max: 120, step: 5 };
  if (/^h(ou)?rs?$|^h$/i.test(unit)) return { min: 0, max: 12, step: 0.5 };
  return { min: 0, max: 10, step: 1 };
}

export function scaleOf(q: Question, values: number[]): Scale {
  const recent = values.slice(-7);
  if (q.type !== 'number') {
    const counts = Array<number>(q.type === 'yes_no' ? 2 : q.options!.length).fill(0);
    for (const v of values) counts[v]++;
    return { min: 0, max: counts.length - 1, step: 1, recent, counts };
  }
  const guess = fromUnit(q.unit);
  if (values.length < 3) {
    // One large early answer already shows that the usual range is too small.
    const most = Math.max(guess.max, ...values.map((v) => v * 1.5));
    const least = Math.min(0, ...values.map((v) => v * 1.5));
    if (most === guess.max && least === 0) return { ...guess, recent };
    const step = STEPS.findLast((s) => s <= Math.max((most - least) / 20, guess.step)) ?? guess.step;
    return { min: Math.floor(least / step) * step, max: Math.ceil(most / step) * step, step, recent };
  }
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(high, 0) - Math.min(low, 0) || 1;
  // The roughest step that nearly all past answers sit on, but never so rough or fine that pulling is no use.
  const fits = STEPS.filter((s) => s <= span / 3 && s >= span / 250 && values.filter((v) => isOn(v, s)).length >= values.length * 0.8);
  const step = fits.at(-1) ?? STEPS.find((s) => s >= span / 100) ?? 1;
  const room = span * 0.25;
  return { min: low < 0 ? Math.floor((low - room) / step) * step : 0, max: Math.ceil((Math.max(high, 0) + room) / step) * step, step, recent };
}

export function scales(db: DatabaseSync, theory: Theory): Record<number, Scale> {
  const past = history(db, theory);
  return Object.fromEntries([...theory.targets, ...theory.clues].map((q) => [Number(q.id), scaleOf(q, resultsOf(past, q.id).map((r) => r.value))]));
}

export type Group = { name: string; /** One result for each day in this group. */ values: number[]; /** For a number, the average. Otherwise the share of the watched outcome. */ mean: number | null };
export type LinkDays = {
  clue: { id: number; name: string; colour: number };
  target: { id: number; name: string; unit?: string; type: Question['type'] };
  when: When;
  stage: Link['stage'];
  groups: Group[];
  /** What the shares count, such as "yes" or "home". Missing for numbers. */
  outcome?: { value: number; name: string };
  /** First group minus last, or the largest gap between options. */
  difference: number | null;
};

const mean = (values: number[]): number | null => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);

/** Where to cut a number clue so that both halves have as many days as possible. */
function cutOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  let best = Infinity;
  let cut = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1]) continue;
    const off = Math.abs(i - sorted.length / 2);
    if (off < best) [best, cut] = [off, sorted[i]];
  }
  return cut;
}

/** The days behind one link, split by the clue. */
export function linkDays(db: DatabaseSync, theory: Theory, clueId: number, targetId: number, when: When, links: { clue: number; target: number; when: When; stage: Link['stage'] }[]): LinkDays | undefined {
  const clue = theory.clues.find((c) => Number(c.id) === clueId);
  const target = theory.targets.find((t) => Number(t.id) === targetId);
  if (!clue || !target || clue.id === target.id) return undefined;
  const past = history(db, theory);
  const pairs = resultsOf(past, target.id).flatMap(({ at, value }): [Value, Value][] => {
    const before = when === 'same' ? past.get(at)?.[clue.id] : known(theory, target, past, at).clues[clue.id];
    return typeof before === 'number' ? [[before, value]] : [];
  });
  let groups: Group[];
  if (clue.type === 'number') {
    const cut = cutOf(pairs.map(([c]) => c));
    groups = [
      { name: 'lots', values: pairs.filter(([c]) => c >= cut).map(([, v]) => v), mean: null },
      { name: 'little', values: pairs.filter(([c]) => c < cut).map(([, v]) => v), mean: null },
    ];
  } else {
    const names = clue.type === 'yes_no' ? [[1, 'yes'], [0, 'no']] as const : clue.options!.map((o, i) => [i, o] as const);
    groups = names.map(([value, name]) => ({ name, values: pairs.filter(([c]) => c === value).map(([, v]) => v), mean: null }));
  }
  let outcome: LinkDays['outcome'];
  if (target.type === 'number') groups = groups.map((g) => ({ ...g, mean: mean(g.values) }));
  else {
    const share = (g: Group, value: number): number | null => mean(g.values.map((v) => (v === value ? 1 : 0)));
    const gap = (value: number): number => {
      const all = groups.map((g) => share(g, value)).filter((s) => s !== null);
      return all.length < 2 ? 0 : Math.max(...all) - Math.min(...all);
    };
    // With several options, the one this clue moves the most is the one worth showing.
    const value = target.type === 'yes_no' ? 1 : target.options!.map((_, i) => i).reduce((a, b) => (gap(b) > gap(a) ? b : a));
    outcome = { value, name: optionName(target, value) };
    groups = groups.map((g) => ({ ...g, mean: share(g, value) }));
  }
  const means = groups.map((g) => g.mean).filter((m) => m !== null);
  const difference = means.length < 2 ? null : groups.length === 2 ? means[0] - means[1] : Math.max(...means) - Math.min(...means);
  return {
    clue: { id: clueId, name: clue.name, colour: colours(db, theory.id)[clueId] },
    target: { id: targetId, name: target.name, unit: target.unit, type: target.type },
    when,
    stage: links.find((l) => l.clue === clueId && l.target === targetId && l.when === when)?.stage ?? 'none',
    groups,
    outcome,
    difference,
  };
}

export type Day = { turn: number; at: number; title: string; answers: Record<number, Value> };

/** Every finished day or time, with all its answers, so that any of them can be put right. */
export function days(db: DatabaseSync, theory: Theory): Day[] {
  const daily = theory.pace === 'daily';
  const past = history(db, theory);
  const born = bornAt(theory, past);
  const rows = db.prepare("SELECT id, day, number FROM turns WHERE theory_id IS ? AND status != 'open' ORDER BY day, number").all(daily ? null : theory.id) as { id: number; day: string | null; number: number | null }[];
  return rows
    .map((r) => ({ turn: r.id, at: r.day === null ? r.number! : dayNumber(r.day) }))
    .filter((r) => r.at >= born)
    .map(({ turn, at }) => ({ turn, at, title: daily ? dayName(dayFrom(at)) : `Time ${at}`, answers: Object.fromEntries(Object.entries(past.get(at) ?? {}).filter(([, v]) => typeof v === 'number')) as Record<number, Value> }));
}

/** "today", "tomorrow", or the weekday a call is about. */
export function whenOf(about: string, now = new Date()): string {
  if (about.startsWith('Entry')) return 'this time';
  const today = dayOf(now);
  if (about === dayName(today)) return 'today';
  return about === dayName(addDays(today, 1)) ? 'tomorrow' : about.split(' ')[0];
}

export type Paint = { colour: number | null; scale: Scale; /** The theory it is asked for first. */ theory: number };

/** How to draw every question that can be asked in one visit. Results are white, clues have their own colour. */
export function paints(db: DatabaseSync, theories: Theory[]): Record<number, Paint> {
  const all: Record<number, Paint> = {};
  for (const theory of theories) {
    const scale = scales(db, theory);
    const colour = colours(db, theory.id);
    const add = (q: AskedQuestion, c: number | null): void => void (all[Number(q.id)] ??= { colour: c, scale: scale[Number(q.id)], theory: theory.id });
    theory.targets.forEach((t) => add(t, null));
    theory.clues.forEach((c) => add(c, colour[Number(c.id)]));
  }
  // A result of one theory can be a clue in another. It is still what is being predicted, so it stays white.
  for (const theory of theories) for (const t of theory.targets) all[Number(t.id)].colour = null;
  return all;
}


export type InsideClue = MapClue & { colour: number; scale: Scale };
export type InsideView = {
  id: number;
  name: string;
  pace: 'daily' | 'each_time';
  age: number;
  today: string;
  mode: CardState['mode'] | 'paused';
  /** What gets answered next, such as "Friday 26 December". Empty when nothing can be. */
  asking: string;
  /** "today", "tomorrow", a weekday, or "this time". */
  when: string;
  clues: InsideClue[];
  targets: TheoryMap['targets'];
  links: MapLink[];
  /** Changes in you that have only just become clear. */
  news: string[];
};

/** Everything on the black screen of one theory. */
export function insideView(db: DatabaseSync, theory: Theory, now = new Date()): InsideView {
  const paused = isStopped(db, theory.id);
  const daily = theory.pace === 'daily';
  const map = theoryMap(db, theory.id, now);
  const state = paused ? null : cardState(db, daily ? null : theory.id, now);
  const colour = colours(db, theory.id);
  const scale = scales(db, theory);
  const past = history(db, theory);
  return {
    id: theory.id,
    name: theory.name,
    pace: theory.pace as InsideView['pace'],
    age: ageOf(theory, past, now),
    today: dayOf(now),
    mode: state?.mode ?? 'paused',
    asking: state?.visit?.title ?? '',
    when: map.about ? whenOf(map.about, now) : '',
    clues: map.clues.map((c) => ({ ...c, colour: colour[c.id], scale: scale[c.id] })),
    targets: map.targets,
    links: map.links,
    news: paused ? [] : theory.targets.flatMap((t) => shiftsOf(theory, t, past).filter((s) => s.ago < 3).map((s) => s.sentence)),
  };
}

/** What the evening still asks for, in a few words. Null when there is nothing to do. */
export function dueToday(db: DatabaseSync, now = new Date()): { words: string } | null {
  const { mode, visit, missing } = cardState(db, null, now);
  if (!visit) return null;
  if (mode === 'missing') return { words: missing.length === 1 ? '1 day missing' : `${missing.length} days missing` };
  return { words: mode === 'ask' ? `Fill in ${visit.title.split(' ')[0]}` : mode === 'first' ? 'Answer today' : 'Day done' };
}
