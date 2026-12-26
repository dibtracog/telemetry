import { buildColumns, buildContrasts, encode, StageTracker, Variety, type Column, type Contrast } from './clues.ts';
import { AGE_WEIGHT, clamp, dot, fastCdf, invert, sigmoid } from './math.ts';
import { matchDepths } from './patterns.ts';
import { MEMORY, QUICK_MEMORY, WINDOW } from './settings.ts';
import type { Known, Link, Pace, Question } from './types.ts';

/** Tuned on fake users: smaller is slow to notice strong clues, larger makes it boast. */
const CLUE_DOUBT = { two: 1.5, more: 1 };
const WEEKDAY_DOUBT = 0.4;
const START_DOUBT = 2;
/** Imaginary results, spread evenly, that keep early guesses modest. */
const MODESTY = 6;

export type Chances = { usual: number[]; patterns: number[]; links: number[] };

/** Yes/no and pick-one targets. Outcomes are counted from 0. */
export class CategoryTarget {
  readonly outcomes: number;
  readonly columns: Column[];
  readonly contrasts: Contrast[];
  /** Two quick options are mirror images, so habits are also learned as repeating or switching. */
  readonly mirrored: boolean;
  readonly memory: number;
  private values: number[] = [];
  private rows: Float64Array[] = [];
  private gaps: boolean[] = [];
  private size: number;
  /** One regression per outcome, or a single one (for outcome 1) when there are two. */
  private models: { outcome: number; m: Float64Array; cov: Float64Array }[];
  private variety: Variety;
  private trackers: StageTracker[][];
  private averages: Float64Array;
  /** The usual distance of a number clue from its average, and 1 for everything else. */
  private spreads: Float64Array;

  constructor(outcomes: number, clues: Question[], pace: Pace) {
    this.outcomes = outcomes;
    this.mirrored = pace === 'quick' && outcomes === 2;
    this.memory = this.mirrored ? QUICK_MEMORY : MEMORY;
    this.columns = buildColumns(clues, pace);
    this.contrasts = buildContrasts(this.columns);
    this.size = this.columns.length + 1;
    const modelled = outcomes === 2 ? [1] : Array.from({ length: outcomes }, (_, k) => k);
    this.models = modelled.map((outcome) => ({ outcome, m: new Float64Array(this.size), cov: new Float64Array(this.size * this.size) }));
    this.variety = new Variety(this.columns);
    this.trackers = this.models.map(() => this.contrasts.map(() => new StageTracker()));
    this.averages = new Float64Array(this.size);
    this.spreads = new Float64Array(this.size).fill(1);
  }

  get count(): number {
    return this.values.length;
  }

  get past(): readonly number[] {
    return this.values;
  }

  get pastGaps(): boolean[] {
    return this.gaps;
  }

  private average = (column: number): number => this.averages[column];

  encode(known: Known): Float64Array {
    return encode(this.columns, known, this.average);
  }

  add(known: Known, value: number, gap: boolean): void {
    this.rows.push(this.encode(known));
    this.values.push(value);
    this.gaps.push(gap);
    if (!this.columns.length) return;
    this.variety.add(known);
    this.updateAverages();
    // Starting from the last answer, one step is enough once there is some history.
    const steps = this.count < 30 ? 4 : 1;
    for (const model of this.models) for (let s = 0; s < steps; s++) this.step(model);
    this.updateStages();
  }

  private updateAverages(): void {
    const n = this.count;
    this.averages.fill(0);
    let total = 0;
    for (let i = Math.max(0, n - WINDOW); i < n; i++) {
      const w = AGE_WEIGHT[n - 1 - i];
      total += w;
      for (let j = 0; j < this.size; j++) this.averages[j] += w * this.rows[i][j];
    }
    for (let j = 0; j < this.size; j++) this.averages[j] /= total;
    this.columns.forEach((c, i) => {
      if (c.kind !== 'number') return;
      let s = 0;
      for (let k = Math.max(0, n - WINDOW); k < n; k++) s += AGE_WEIGHT[n - 1 - k] * (this.rows[k][i + 1] - this.averages[i + 1]) ** 2;
      this.spreads[i + 1] = Math.sqrt(s / total) > 1e-9 * Math.max(1, Math.abs(this.averages[i + 1])) ? Math.sqrt(s / total) : 1;
    });
  }

  /**
   * One Newton step of Bayesian logistic regression. Every clue starts at "no
   * effect". Number clues are measured from their average, in usual distances,
   * because marks out of 100 would otherwise send the steps out of control. The
   * answer is stored in the clue's own unit.
   */
  private step(model: { outcome: number; m: Float64Array; cov: Float64Array }): void {
    const d = this.size;
    const n = this.count;
    const a = new Float64Array(d * d);
    const gradient = new Float64Array(d);
    const centre = this.averages.map((x, j) => (this.columns[j - 1]?.kind === 'number' ? x : 0));
    const row = new Float64Array(d);
    const m = model.m.map((x, j) => x * this.spreads[j]);
    m[0] = dot(model.m, centre) + model.m[0];
    for (let i = Math.max(0, n - WINDOW); i < n; i++) {
      for (let j = 0; j < d; j++) row[j] = (this.rows[i][j] - centre[j]) / this.spreads[j];
      const w = AGE_WEIGHT[n - 1 - i];
      const p = sigmoid(dot(m, row));
      const miss = w * ((this.values[i] === model.outcome ? 1 : 0) - p);
      const h = w * Math.max(p * (1 - p), 1e-4);
      for (let j = 0; j < d; j++) {
        const x = row[j];
        if (!x) continue;
        gradient[j] += miss * x;
        const hx = h * x;
        for (let k = 0; k <= j; k++) a[j * d + k] += hx * row[k];
      }
    }
    for (let j = 0; j < d; j++) {
      const column = this.columns[j - 1];
      let precision = 1 / START_DOUBT ** 2;
      if (column) precision = 1 / (column.kind === 'weekday' ? WEEKDAY_DOUBT : this.outcomes === 2 ? CLUE_DOUBT.two : CLUE_DOUBT.more) ** 2;
      a[j * d + j] += precision;
      gradient[j] -= precision * m[j];
      for (let k = 0; k < j; k++) a[k * d + j] = a[j * d + k];
    }
    const cov = invert(a, d);
    for (let j = 0; j < d; j++) {
      let s = 0;
      for (let k = 0; k < d; k++) s += cov[j * d + k] * gradient[k];
      m[j] += clamp(s, -2, 2);
    }
    // Back to the clue's own unit. The starting point takes up what the averages had taken out.
    const back = new Float64Array(d * d);
    for (let j = 0; j < d; j++) back[j * d + j] = 1 / this.spreads[j];
    for (let j = 1; j < d; j++) back[j] = -centre[j] / this.spreads[j];
    for (let j = 0; j < d; j++) {
      model.m[j] = 0;
      for (let k = 0; k < d; k++) model.m[j] += back[j * d + k] * m[k];
    }
    model.cov.fill(0);
    for (let i = 0; i < d; i++) for (let k = 0; k < d; k++) {
      if (!back[i * d + k]) continue;
      for (let j = 0; j < d; j++) for (let l = 0; l < d; l++) if (back[j * d + l]) model.cov[i * d + j] += back[i * d + k] * cov[k * d + l] * back[j * d + l];
    }
  }

  /** Change in the outcome's share, with the other clues at their average. For a number clue: when it is clearly above its average. */
  private effect(model: { m: Float64Array; cov: Float64Array }, c: Contrast): { effect: number; sure: number } {
    const d = this.size;
    const on = Float64Array.from(this.averages);
    const off = Float64Array.from(this.averages);
    if (c.group.length) {
      let rest = 0;
      for (const g of c.group) if (g !== c.column) rest += this.averages[g];
      for (const g of c.group) {
        on[g] = g === c.column ? 1 : 0;
        off[g] = g === c.column || !rest ? 0 : this.averages[g] / rest;
      }
    } else if (this.columns[c.column - 1].kind === 'flag') {
      on[c.column] = 1;
      off[c.column] = 0;
    } else on[c.column] += this.spreads[c.column];
    let shift = 0;
    let variance = 0;
    for (let i = 0; i < d; i++) {
      const vi = on[i] - off[i];
      if (!vi) continue;
      shift += vi * model.m[i];
      for (let j = 0; j < d; j++) variance += vi * model.cov[i * d + j] * (on[j] - off[j]);
    }
    return {
      effect: sigmoid(dot(model.m, on)) - sigmoid(dot(model.m, off)),
      sure: fastCdf(Math.abs(shift) / Math.sqrt(Math.max(variance, 1e-12))),
    };
  }

  private updateStages(): void {
    this.models.forEach((model, k) =>
      this.contrasts.forEach((c, i) => {
        if (!this.variety.enough(i)) return this.trackers[k][i].update(0, false, 1);
        const comparisons = (c.group.length > 2 ? c.group.length : 1) * this.models.length;
        this.trackers[k][i].update(this.effect(model, c).sure, true, comparisons);
      }),
    );
  }

  links(): Link[] {
    if (!this.count) return [];
    return this.models.flatMap((model, k) =>
      this.contrasts.map((c, i) => ({
        clue: c.clue,
        option: c.option,
        outcome: this.outcomes === 2 ? undefined : model.outcome,
        stage: this.trackers[k][i].stage,
        ...this.effect(model, c),
      })),
    );
  }

  /** How far each clue moves this forecast towards an outcome. */
  pushes(row: Float64Array, outcome: number): number[] {
    const model = this.models.find((x) => x.outcome === outcome) ?? this.models[0];
    const sign = model.outcome === outcome ? 1 : -1;
    return this.contrasts.map((c) => {
      const columns = c.group.length ? c.group : [c.column];
      let s = 0;
      for (const k of columns) s += model.m[k] * (row[k] - this.averages[k]);
      return sign * s;
    });
  }

  /** Whether each past pick switched sides, or null when the one before it is unknown. */
  switches(): (boolean | null)[] {
    return this.values.map((v, i) => (i === 0 || this.gaps[i] ? null : v !== this.values[i - 1]));
  }

  /**
   * The chances from repeating and switching alone. "After two the same, you
   * switch" is one habit here, not one for each side, so it shows up sooner.
   */
  private switching(start: number): number[] {
    const n = this.count;
    const switched = this.switches();
    const depths = matchDepths(n, start, (p, q) => switched[p] !== null && switched[p] === switched[q], this.gaps, false);
    let chance = 0.5;
    // Each step back compares two picks, so it already covers one more pick.
    for (let k = 0; k < this.memory; k++) {
      let yes = 0;
      let total = 0;
      for (let i = start; i < n; i++) {
        if (switched[i] === null || depths[i] < k) continue;
        const w = AGE_WEIGHT[n - 1 - i];
        total += w;
        if (switched[i]) yes += w;
      }
      if (!total) break;
      chance = (yes + MODESTY * chance) / (total + MODESTY);
    }
    const last = this.values[n - 1];
    return [0, 1].map((o) => (o === last ? 1 - chance : chance));
  }

  forecast(row: Float64Array, gapNow: boolean): Chances {
    const n = this.count;
    const start = Math.max(0, n - WINDOW);
    const depths = matchDepths(n, start, (p, q) => this.values[p] === this.values[q], this.gaps, gapNow);
    let chances: number[] = Array(this.outcomes).fill(1 / this.outcomes);
    let usual = chances;
    for (let k = 0; k <= this.memory; k++) {
      const seen: number[] = Array(this.outcomes).fill(0);
      let total = 0;
      for (let i = start; i < n; i++) {
        if (depths[i] < k) continue;
        const w = AGE_WEIGHT[n - 1 - i];
        seen[this.values[i]] += w;
        total += w;
      }
      if (!total) break;
      const previous = chances;
      chances = seen.map((s, o) => (s + MODESTY * previous[o]) / (total + MODESTY));
      if (k === 0) usual = chances;
    }

    if (this.mirrored && !gapNow && n > 1) {
      const other = this.switching(start);
      chances = chances.map((p, o) => (p + other[o]) / 2);
    }

    let links = usual;
    if (this.columns.length) {
      if (this.outcomes === 2) {
        const p = sigmoid(dot(this.models[0].m, row));
        links = [1 - p, p];
      } else {
        const raw = this.models.map((model) => sigmoid(dot(model.m, row)));
        const sum = raw.reduce((s, p) => s + p, 0);
        links = raw.map((p) => p / sum);
      }
    }
    return { usual, patterns: chances, links };
  }
}
