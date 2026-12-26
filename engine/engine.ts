import { CategoryTarget, type Chances } from './category.ts';
import { WEEKDAY, type Contrast } from './clues.ts';
import { Calibration, PickCalibration, Voting } from './honesty.ts';
import { clamp } from './math.ts';
import { NumberTarget, roundLines, type NumberForecast } from './number.ts';
import { BOLD, EARLY, EARLY_MAX_SURE, ENGINE_VERSION, MAX_SURE, MEMORY } from './settings.ts';
import type { Call, Claim, Known, Link, Pace, PastCall, Question, Reason, Turn, Value, Vote } from './types.ts';

/** A call plus the working behind it. raw holds the uncorrected chances, and pick is the one claimed. */
type Draft = { call: Call; raw: number[]; pick: number; numbers?: NumberForecast; chances?: Chances };

/** Did the result make the claim true? */
export function cameTrue(claim: Claim, result: Value): boolean {
  if (claim.kind === 'option') return result === claim.option;
  return claim.side === 'under' ? result < claim.line : result >= claim.line;
}

/** Would guessing the usual have been right, on the same line or the same options? */
export function usualCameTrue(call: Pick<Call, 'claim' | 'usualAgrees' | 'usualOption'>, result: Value): boolean {
  if (call.claim.kind === 'option') return call.usualOption === result;
  return cameTrue(call.claim, result) === call.usualAgrees;
}

/**
 * Learns one target. Feed it history in order with add(), then ask for the
 * next call. It holds no saved state: replay the history to get it back.
 */
export class Engine {
  readonly target: Question;
  readonly past: PastCall[] = [];
  private number: NumberTarget | null = null;
  private category: CategoryTarget | null = null;
  private voting = new Voting();
  private calibration = new Calibration(1.1, 8);
  private pickCalibration: PickCalibration | null = null;
  private useLinks: boolean;
  private skipped = false;

  constructor(target: Question, clues: Question[], pace: Pace) {
    this.target = target;
    this.useLinks = clues.length > 0 || pace === 'daily';
    if (target.type === 'number') {
      this.number = new NumberTarget(clues, pace);
    } else {
      const outcomes = target.type === 'yes_no' ? 2 : (target.options?.length ?? 0);
      if (outcomes < 2) throw new Error(`"${target.name}" needs at least two options`);
      this.category = new CategoryTarget(outcomes, clues, pace);
      // Tuned on fake users. Quick picks start close to a coin flip and must earn every point.
      const start = pace === 'quick' ? { level: 0, spread: 0.3, strength: 6 } : { level: 0.1, spread: 0.7, strength: 8 };
      this.pickCalibration = new PickCalibration(start, outcomes === 2 ? 0.5 : 0);
    }
  }

  get count(): number {
    return (this.number ?? this.category!).count;
  }

  add(turn: Turn): void {
    const result = turn.results[this.target.id];
    if (result === null || result === undefined) {
      this.skipped = true;
      return;
    }
    this.check(result);
    const gap = this.skipped || turn.gapBefore === true;
    this.skipped = false;
    if (this.count) {
      const draft = this.draft(turn, gap);
      const hit = cameTrue(draft.call.claim, result);
      if (!turn.late) this.past.push({ call: draft.call, result, hit, usualHit: usualCameTrue(draft.call, result) });
      if (this.pickCalibration) this.pickCalibration.add(draft.raw[draft.pick], hit);
      else this.calibration.add(draft.raw, hit ? 0 : 1);
      this.judgeMethods(draft, result);
    }
    (this.number ?? this.category!).add(turn, result, gap);
  }

  /** The next call, or null when there is no result to go on yet. */
  next(known: Known, gapBefore = false): Call | null {
    return this.count ? this.draft(known, gapBefore || this.skipped).call : null;
  }

  links(): Link[] {
    return (this.number ?? this.category!).links();
  }

  private check(result: Value): void {
    const outcomes = this.category?.outcomes;
    const valid = Number.isFinite(result) && (outcomes === undefined || (Number.isInteger(result) && result >= 0 && result < outcomes));
    if (!valid) throw new Error(`"${result}" is not a possible answer for "${this.target.name}"`);
  }

  private judgeMethods(draft: Draft, result: Value): void {
    if (this.number) {
      const f = draft.numbers!;
      const lines = this.number.testLines();
      const losses = [0, 0, 0];
      for (const line of lines) {
        const b = f.below(line);
        const truth = result < line ? 1 : 0;
        [b.usual, b.patterns, b.links].forEach((p, i) => (losses[i] += (p - truth) ** 2 / lines.length));
      }
      this.voting.add(losses);
    } else {
      const f = draft.chances!;
      this.voting.add([f.usual, f.patterns, f.links].map((ps) => ps.reduce((s, p, k) => s + (p - (k === result ? 1 : 0)) ** 2, 0) / 2));
    }
  }

  private draft(known: Known, gap: boolean): Draft {
    return this.number ? this.draftNumber(this.number, known, gap) : this.draftOption(this.category!, known, gap);
  }

  private limit(sure: number): number {
    return Math.min(sure, this.count < EARLY ? EARLY_MAX_SURE : MAX_SURE);
  }

  private draftNumber(target: NumberTarget, known: Known, gap: boolean): Draft {
    const row = target.encode(known);
    const f = target.forecast(row, gap);
    const weights = this.voting.weights(this.useLinks);
    const trust = this.calibration.trust;
    const options = roundLines(f).flatMap((line) => {
      const b = f.below(line);
      const mixed = clamp(weights[0] * b.usual + weights[1] * b.patterns + weights[2] * b.links, 0.01, 0.99);
      return (['under', 'over'] as const).map((side) => {
        const at = (p: number): number => (side === 'under' ? p : 1 - p);
        const raw = at(mixed);
        return { line, side, raw, sure: this.limit(Calibration.apply([raw, 1 - raw], trust)[0]), votes: [at(b.usual), at(b.patterns), at(b.links)] };
      });
    });
    const bold = options.filter((o) => o.sure >= BOLD).sort((a, b) => a.votes[0] - b.votes[0]);
    const near = options.filter((o) => o.raw >= 0.5).sort((a, b) => Math.abs(a.line - f.median) - Math.abs(b.line - f.median) || b.raw - a.raw);
    const best = bold[0] ?? near[0];
    const claim: Claim = { kind: 'number', side: best.side, line: best.line };
    const pushes = target.pushes(row).map((p) => (best.side === 'under' ? -p : p));
    return {
      call: this.finish(claim, best.sure, best.votes, weights, best.votes[0] >= 0.5, known, pushes, () => this.numberPattern(target, claim, f, gap)),
      raw: [best.raw, 1 - best.raw],
      pick: 0,
      numbers: f,
    };
  }

  private draftOption(target: CategoryTarget, known: Known, gap: boolean): Draft {
    const row = target.encode(known);
    const f = target.forecast(row, gap);
    const weights = this.voting.weights(this.useLinks);
    const raw = f.usual.map((_, k) => weights[0] * f.usual[k] + weights[1] * f.patterns[k] + weights[2] * f.links[k]);
    const option = raw.indexOf(Math.max(...raw));
    const sure = this.limit(this.pickCalibration!.apply(raw[option]));
    const claim: Claim = { kind: 'option', option };
    const usualOption = f.usual.indexOf(Math.max(...f.usual));
    const call = this.finish(claim, sure, [f.usual[option], f.patterns[option], f.links[option]], weights, usualOption === option, known, target.pushes(row, option), () =>
      this.optionPattern(target, option, gap),
    );
    return {
      call: { ...call, usualOption },
      raw,
      pick: option,
      chances: f,
    };
  }

  private finish(
    claim: Claim,
    sure: number,
    chances: number[],
    weights: number[],
    usualAgrees: boolean,
    known: Known,
    pushes: number[],
    pattern: () => Reason | null,
  ): Call {
    const vote = (i: number): Vote => ({ p: chances[i], weight: weights[i] });
    return {
      claim,
      sure,
      votes: { usual: vote(0), patterns: vote(1), links: vote(2) },
      usualAgrees,
      reason: this.reason(claim, chances, weights, usualAgrees, known, pushes, pattern),
      engineVersion: ENGINE_VERSION,
    };
  }

  /** Names whatever pushed the call most, or nothing when that isn't clear. */
  private reason(claim: Claim, chances: number[], weights: number[], usualAgrees: boolean, known: Known, pushes: number[], pattern: () => Reason | null): Reason {
    if (this.count < EARLY) return { kind: 'early' };
    const patternPush = weights[1] * (chances[1] - chances[0]);
    const linkPush = weights[2] * (chances[2] - chances[0]);
    if (linkPush > 0.03 && linkPush >= patternPush) {
      const link = this.strongestLink(claim, known, pushes);
      if (link) return link;
    }
    if (patternPush > 0.03) {
      const found = pattern();
      if (found) return found;
    }
    return usualAgrees && chances[0] >= 0.6 ? { kind: 'usual' } : { kind: 'none' };
  }

  private strongestLink(claim: Claim, known: Known, pushes: number[]): Reason | null {
    const contrasts: Contrast[] = (this.number ?? this.category!).contrasts;
    const links = this.links();
    let best: Reason | null = null;
    let most = 0;
    contrasts.forEach((c, i) => {
      const value = c.clue === WEEKDAY ? known.weekday : known.clues[c.clue];
      if (value === null || value === undefined) return;
      // For pick-one clues and weekdays, only the answer that was given can be a reason.
      if (c.option !== undefined && c.option !== value) return;
      // With three or more options, each has its own links. Only the called one's explain the call.
      const about = (l: Link): boolean => l.outcome === undefined || (claim.kind === 'option' && l.outcome === claim.option);
      const link = links.find((l) => l.clue === c.clue && l.option === c.option && l.stage === 'link' && about(l));
      if (link && pushes[i] > most) {
        most = pushes[i];
        best = { kind: 'link', link, value };
      }
    });
    return best;
  }

  /** The longest recent run that has come up before and usually led the same way. */
  private findPattern(past: readonly number[], gaps: boolean[], gap: boolean, same: (a: number, b: number) => boolean, right: (v: number) => boolean, name: (v: number) => string, memory: number): Reason | null {
    if (gap) return null;
    const n = past.length;
    for (let k = memory; k >= 1; k--) {
      if (n <= k) continue;
      let blocked = false;
      for (let q = 0; q < k - 1; q++) if (gaps[n - 1 - q]) blocked = true;
      if (blocked) continue;
      let total = 0;
      let hits = 0;
      for (let i = k; i < n; i++) {
        let match = true;
        for (let q = 0; q < k && match; q++) match = !gaps[i - q] && same(past[i - 1 - q], past[n - 1 - q]);
        if (!match) continue;
        total++;
        if (right(past[i])) hits++;
      }
      if (total >= 5 && hits / total >= 0.6) return { kind: 'pattern', previous: past.slice(n - k).map(name), hits, total };
    }
    return null;
  }

  private numberPattern(target: NumberTarget, claim: Claim, f: NumberForecast, gap: boolean): Reason | null {
    const low = (v: number): boolean => v < f.median;
    return this.findPattern(target.past, target.pastGaps, gap, (a, b) => low(a) === low(b), (v) => cameTrue(claim, v), (v) => (low(v) ? 'low' : 'high'), MEMORY);
  }

  private optionPattern(target: CategoryTarget, option: number, gap: boolean): Reason | null {
    const habit = target.mirrored && !gap ? this.switchingHabit(target, option) : null;
    return habit ?? this.findPattern(target.past, target.pastGaps, gap, (a, b) => a === b, (v) => v === option, (v) => optionName(this.target, v), target.memory);
  }

  /** The same, for repeating and switching: "after two the same, you switched". */
  private switchingHabit(target: CategoryTarget, option: number): Reason | null {
    const all = target.switches();
    const n = all.length;
    const switched = option !== target.past[n - 1];
    for (let k = target.memory - 1; k >= 0; k--) {
      const previous = all.slice(n - k);
      if (n <= k || previous.includes(null)) continue;
      let total = 0;
      let hits = 0;
      for (let i = k; i < n; i++) {
        if (all[i] === null || !previous.every((s, q) => all[i - k + q] === s)) continue;
        total++;
        if (all[i] === switched) hits++;
      }
      if (total >= 5 && hits / total >= 0.6) return { kind: 'switching', previous: previous as boolean[], switched, hits, total };
    }
    return null;
  }
}

export function optionName(q: Question, value: Value): string {
  if (q.type === 'yes_no') return value === 1 ? 'yes' : 'no';
  return q.options?.[value] ?? String(value);
}

/** Relearns a target from its whole history. */
export function replay(target: Question, clues: Question[], pace: Pace, turns: Turn[]): Engine {
  const engine = new Engine(target, clues, pace);
  for (const turn of turns) engine.add(turn);
  return engine;
}
