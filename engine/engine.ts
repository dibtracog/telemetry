import { CategoryTarget, type Chances } from './category.ts';
import { WEEKDAY, type Contrast } from './clues.ts';
import { Calibration, PickCalibration, Voting } from './honesty.ts';
import { clamp } from './math.ts';
import { NumberTarget, roundLines, type NumberForecast } from './number.ts';
import { ChangeWatch, MIN_SAMPLE, Ranges, RECENT, START } from './resilience.ts';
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
  private voting!: Voting;
  private calibration!: Calibration;
  private pickCalibration: PickCalibration | null = null;
  private useLinks: boolean;
  private skipped = false;
  private clues: Question[];
  private pace: Pace;
  private ranges: Ranges;
  private watch!: ChangeWatch;
  private recent: { known: Known; result: number; gap: boolean }[] = [];
  private total = 0;
  private changes = 0;

  /** Diagnostic only. These internal resets are not user-facing shift claims. */
  get restarts(): number { return this.changes; }

  constructor(target: Question, clues: Question[], pace: Pace) {
    this.target = target;
    this.useLinks = clues.length > 0 || pace === 'daily';
    this.clues = clues;
    this.pace = pace;
    this.ranges = new Ranges(target, clues);
    this.startModel();
  }

  private startModel(): void {
    const { target, clues, pace } = this;
    this.voting = new Voting();
    this.calibration = new Calibration(1.1, 8);
    this.watch = new ChangeWatch();
    if (target.type === 'number') {
      this.number = new NumberTarget(clues, pace);
    } else {
      const outcomes = target.type === 'yes_no' ? 2 : (target.options?.length ?? 0);
      if (outcomes < 2) throw new Error(`"${target.name}" needs at least two options`);
      this.category = new CategoryTarget(outcomes, clues, pace);
      // Tuned on fake users.
      this.pickCalibration = new PickCalibration({ level: 0.1, spread: 0.7, strength: 8 }, outcomes === 2 ? 0.5 : 0);
    }
  }

  get count(): number {
    return this.total;
  }

  private get sampleSize(): number {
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
    if (gap) this.watch = new ChangeWatch();
    let restart = 0;
    const input = this.ranges.known(turn);
    if (this.count) {
      const draft = this.draft(input, gap);
      const hit = cameTrue(draft.call.claim, result);
      if (!turn.late) this.past.push({ call: draft.call, result, hit, usualHit: usualCameTrue(draft.call, result) });
      if (this.pickCalibration) this.pickCalibration.add(draft.raw[draft.pick], hit);
      else this.calibration.add(draft.raw, hit ? 0 : 1);
      this.judgeMethods(draft, result);
      if (this.sampleSize >= (this.changes ? 10 : 24)) {
        const f = draft.numbers;
        restart = f ? this.watch.numeric(result, f.estimate, f.mean, f.scale)
          : this.watch.option(result, draft.chances!.usual[result]);
      }
    }
    this.total++;
    this.recent.push({ known: { clues: { ...turn.clues }, weekday: turn.weekday }, result, gap });
    if (this.recent.length > RECENT) this.recent.shift();
    if (restart) {
      // Relearn only after scoring the last call. Keep the public record intact.
      this.changes++;
      this.recent = this.recent.slice(-restart);
      this.ranges = new Ranges(this.target, this.clues);
      for (const item of this.recent) this.ranges.add(item.known, item.result);
      this.rebuild();
      return;
    }
    this.ranges.add(turn, result);
    // A spike before we had a scale must not dominate all subsequent calls.
    if ((this.sampleSize === MIN_SAMPLE - 1 || this.sampleSize === START - 1) && this.recent.some(r =>
      this.ranges.value(r.result) !== r.result || this.ranges.known(r.known) !== r.known)) {
      this.rebuild();
      return;
    }
    (this.number ?? this.category!).add(input, this.ranges.value(result), gap);
  }

  private rebuild(): void {
    this.startModel();
    for (const r of this.recent) {
      (this.number ?? this.category!).add(this.ranges.known(r.known), this.ranges.value(r.result), r.gap);
    }
  }

  /** The next call, or null when there is no result to go on yet. */
  next(known: Known, gapBefore = false): Call | null {
    return this.count ? this.draft(this.ranges.known(known), gapBefore || this.skipped).call : null;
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
      this.voting.addNumeric(losses);
    } else {
      const f = draft.chances!;
      this.voting.add([f.usual, f.patterns, f.links].map((ps) => ps.reduce((s, p, k) => s + (p - (k === result ? 1 : 0)) ** 2, 0) / 2));
    }
  }

  private draft(known: Known, gap: boolean): Draft {
    return this.number ? this.draftNumber(this.number, known, gap) : this.draftOption(this.category!, known, gap);
  }

  private limit(sure: number): number {
    return Math.min(sure, this.sampleSize < EARLY ? EARLY_MAX_SURE : MAX_SURE);
  }

  private draftNumber(target: NumberTarget, known: Known, gap: boolean): Draft {
    const row = target.encode(known);
    const f = target.forecast(row, gap);
    const weights = this.voting.weights(this.useLinks && !this.watch.distrust(f.estimate, f.mean));
    const trust = this.calibration.trust;
    // The opposite side has probability <= 50%, so it cannot be bold.
    // Pick the best line in one pass, keeping the original tie order.
    type Candidate = { line: number; side: 'under' | 'over'; raw: number; sure: number; votes: number[] };
    let bold: Candidate | undefined;
    let near: Candidate | undefined;
    for (const line of roundLines(f)) {
      const b = f.below(line);
      const mixed = clamp(weights[0] * b.usual + weights[1] * b.patterns + weights[2] * b.links, 0.01, 0.99);
      const under = mixed >= 0.5;
      const raw = under ? mixed : 1 - mixed;
      const yes = raw ** trust;
      const sure = this.limit(yes / (yes + (1 - raw) ** trust));
      const votes = under ? [b.usual, b.patterns, b.links] : [1-b.usual, 1-b.patterns, 1-b.links];
      const candidate: Candidate = { line, side: under ? 'under' : 'over', raw, sure, votes };
      if (sure >= BOLD && (!bold || votes[0] < bold.votes[0])) bold = candidate;
      const distance = Math.abs(line - f.median);
      if (!near || distance < Math.abs(near.line - f.median) || (distance === Math.abs(near.line - f.median) && raw > near.raw)) near = candidate;
    }
    const best = bold ?? near!;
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
    const calibrated = this.pickCalibration!.apply(raw[option]);
    // Weak binary votes are often sampling noise. Taper their margin continuously
    // down to zero at a tie, leaving decisive forecasts unchanged.
    const margin = raw.length === 2 && this.sampleSize >= 15 ? clamp((Math.max(raw[option], calibrated) - 0.5) / 0.15, 0, 1) : 1;
    const sure = this.limit(margin === 1 ? calibrated : 0.5 + margin * (calibrated - 0.5));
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
      sure: this.watch.uncertain ? Math.min(sure, EARLY_MAX_SURE) : sure,
      votes: { usual: vote(0), patterns: vote(1), links: vote(2) },
      usualAgrees,
      reason: this.reason(claim, chances, weights, usualAgrees, known, pushes, pattern),
      engineVersion: ENGINE_VERSION,
    };
  }

  /** Names whatever pushed the call most, or nothing when that isn't clear. */
  private reason(claim: Claim, chances: number[], weights: number[], usualAgrees: boolean, known: Known, pushes: number[], pattern: () => Reason | null): Reason {
    if (this.sampleSize < EARLY) return { kind: 'early' };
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
    const links = this.number ? this.number.links(true) : this.category!.links();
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
  private findPattern(past: readonly number[], gaps: boolean[], gap: boolean, same: (a: number, b: number) => boolean, right: (v: number) => boolean, name: (v: number) => string): Reason | null {
    if (gap) return null;
    const n = past.length;
    for (let k = MEMORY; k >= 1; k--) {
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
    return this.findPattern(target.past, target.pastGaps, gap, (a, b) => low(a) === low(b), (v) => cameTrue(claim, v), (v) => (low(v) ? 'low' : 'high'));
  }

  private optionPattern(target: CategoryTarget, option: number, gap: boolean): Reason | null {
    return this.findPattern(target.past, target.pastGaps, gap, (a, b) => a === b, (v) => v === option, (v) => optionName(this.target, v));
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
