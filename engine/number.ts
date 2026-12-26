import { buildColumns, buildContrasts, contrastVector, encode, StageTracker, Variety, type Column, type Contrast } from './clues.ts';
import { carryOver, FRESH, proofLeft, type Carry } from './drift.ts';
import { AGE_WEIGHT, DECAY, dot, fastCdf, invert, quadratic } from './math.ts';
import { matchDepths } from './patterns.ts';
import { MAYBE_SURE, MEMORY, WINDOW } from './settings.ts';
import type { Known, Link, Pace, Question } from './types.ts';

/** How doubtful the engine starts out about clues and weekdays, relative to the normal spread. */
const CLUE_DOUBT = 0.6;
const WEEKDAY_DOUBT = 0.25;

type Fit = { m: Float64Array; cov: Float64Array; mean: number; spread: number; noise: number };

/** Chances, by method, of landing below a line. */
export type Below = { usual: number; patterns: number; links: number };

export type NumberForecast = {
  estimate: number;
  mean: number;
  scale: number;
  below(line: number): Below;
  median: number;
  low: number;
  high: number;
  smallest: number;
  spread: number;
  resolution: number;
};

export class NumberTarget {
  readonly columns: Column[];
  readonly contrasts: Contrast[];
  private values: number[] = [];
  private rows: Float64Array[] = [];
  private gaps: boolean[] = [];
  private size: number;
  private g: Float64Array;
  private b: Float64Array;
  private yy = 0;
  private fit: Fit | null = null;
  private variety: Variety;
  private trackers: StageTracker[];
  private decimals = 0;
  private proof: number;
  private residualCarry?: Carry;
  private effects: ({ effect: number; sure: number } | undefined)[] = [];
  private scratch: Float64Array;
  private matrices: Float64Array[];
  /** Positions of the recent results, from smallest to largest. */
  private order: number[] = [];
  /** The recent results in time order, and how far the regression was off for each. */
  private window = new Float64Array(WINDOW);
  private misses = new Float64Array(WINDOW);

  /** proof: how many times stricter than normal a link must be proven. */
  constructor(clues: Question[], pace: Pace, proof = 1) {
    this.proof = proof;
    this.columns = buildColumns(clues, pace);
    this.contrasts = buildContrasts(this.columns);
    this.size = this.columns.length + 1;
    this.g = new Float64Array(this.size * this.size);
    this.b = new Float64Array(this.size);
    this.scratch = new Float64Array(this.size);
    this.matrices = Array.from({length: 4}, () => new Float64Array(this.size * this.size));
    this.variety = new Variety(this.columns);
    this.trackers = this.contrasts.map(() => new StageTracker());
  }

  get count(): number {
    return this.values.length;
  }

  private average = (column: number): number => (this.g[0] ? this.g[column] / this.g[0] : 0);

  encode(known: Known): Float64Array {
    return encode(this.columns, known, this.average);
  }

  add(known: Known, value: number, gap: boolean): void {
    const d = this.size;
    const row = this.encode(known);
    for (let i = 0; i < d; i++) {
      this.b[i] = this.b[i] * DECAY + row[i] * value;
      for (let j = 0; j < d; j++) this.g[i * d + j] = this.g[i * d + j] * DECAY + row[i] * row[j];
    }
    this.yy = this.yy * DECAY + value * value;
    this.values.push(value);
    this.rows.push(row);
    this.gaps.push(gap);
    while (this.decimals < 3 && Math.abs(value * 10 ** this.decimals - Math.round(value * 10 ** this.decimals)) > 1e-6) this.decimals++;
    this.reorder();
    this.variety.add(known);
    this.refit();
    this.measureMisses();
    this.effects.length = 0;
    this.residualCarry = undefined;
    this.updateStages();
  }

  private reorder(): void {
    const newest = this.values.length - 1;
    if (newest >= WINDOW) this.order.splice(this.order.indexOf(newest - WINDOW), 1);
    let lo = 0;
    let hi = this.order.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.values[this.order[mid]] <= this.values[newest]) lo = mid + 1;
      else hi = mid;
    }
    this.order.splice(lo, 0, newest);
  }

  private measureMisses(): void {
    const { m, mean } = this.fit!;
    const start = Math.max(0, this.values.length - WINDOW);
    for (let i = start; i < this.values.length; i++) {
      this.window[i - start] = this.values[i];
      this.misses[i - start] = this.values[i] - mean - dot(m, this.rows[i]);
    }
  }

  /** Bayesian linear regression from running totals. Every clue starts at "no effect". */
  private refit(): void {
    const d = this.size;
    const total = this.g[0];
    const mean = this.b[0] / total;
    const floor = (10 ** -this.decimals * 0.5) ** 2;
    const variance = Math.max(this.yy / total - mean * mean, floor);
    const centred = new Float64Array(d);
    for (let i = 0; i < d; i++) centred[i] = this.b[i] - mean * this.g[i];
    const prior = new Float64Array(d);
    prior[0] = 1 / (9 * variance);
    this.columns.forEach((c, i) => {
      const k = i + 1;
      const doubt = c.kind === 'weekday' ? WEEKDAY_DOUBT : CLUE_DOUBT;
      let scale = 1;
      if (c.kind === 'number') scale = Math.max(this.g[k * d + k] / total - this.average(k) ** 2, 1e-9);
      prior[k] = scale / (variance * doubt * doubt);
    });
    let noise = this.fit ? Math.max(Math.min(this.fit.noise, variance), floor) : variance;
    const [a, l, li, cov] = this.matrices;
    const m = new Float64Array(d);
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < d * d; i++) a[i] = this.g[i] / noise;
      for (let i = 0; i < d; i++) a[i * d + i] += prior[i];
      invert(a, d, l, li, cov);
      for (let i = 0; i < d; i++) {
        let s = 0;
        for (let j = 0; j < d; j++) s += cov[i * d + j] * centred[j];
        m[i] = s / noise;
      }
      let used = 0;
      for (let i = 0; i < d * d; i++) used += cov[i] * this.g[i];
      const misses = Math.max(total * variance - 2 * dot(m, centred) + quadratic(this.g, m, d), 0);
      noise = Math.max((misses + 2.4 * variance) / (Math.max(total - used / noise, 1) + 3), floor);
    }
    this.fit = { m, cov, mean, spread: Math.sqrt(variance), noise };
  }

  private effect(i: number, forStage = false): { effect: number; sure: number } {
    const { m, cov } = this.fit!;
    if (this.effects[i]) return this.effects[i]!;
    const v = contrastVector(this.contrasts[i], this.scratch, this.average);
    const effect = dot(m, v);
    const deviation = Math.sqrt(Math.max(quadratic(cov, v, this.size), 1e-12));
    const upper = fastCdf(Math.abs(effect) / deviation);
    // Drift can only reduce confidence. A weak clue cannot advance its stage,
    // but links() still computes its exact value if a caller requests it.
    if (forStage && upper < MAYBE_SURE) return { effect, sure: upper };
    const start = Math.max(0, this.count - WINDOW);
    const size = this.count - start;
    const c = this.columns[i];
    const clue = c.kind === 'weekday' ? FRESH : carryOver(size, j => this.rows[start+j][i+1]);
    const misses = c.kind === 'weekday' ? FRESH : (this.residualCarry ??= carryOver(size, j => this.misses[j]));
    const left = proofLeft(size, clue, misses);
    const result = { effect, sure: fastCdf(left * Math.abs(effect) / deviation) };
    this.effects[i] = result;
    return result;
  }

  private updateStages(): void {
    this.contrasts.forEach((c, i) => {
      if (!this.variety.enough(i)) return this.trackers[i].update(0, false, 1);
      this.trackers[i].update(this.effect(i, true).sure, true, (c.group.length > 2 ? c.group.length : 1) * this.proof);
    });
  }

  links(provenOnly = false): Link[] {
    if (!this.fit) return [];
    const links: Link[] = [];
    this.contrasts.forEach((c, i) => {
      const stage = this.trackers[i].stage;
      if (!provenOnly || stage === 'link') links.push({ clue: c.clue, option: c.option, stage, ...this.effect(i) });
    });
    return links;
  }

  /** How far each clue moves this particular forecast away from an average one. */
  pushes(row: Float64Array): number[] {
    const { m } = this.fit!;
    return this.contrasts.map((c) => {
      const columns = c.group.length ? c.group : [c.column];
      let s = 0;
      for (const k of columns) s += m[k] * (row[k] - this.average(k));
      return s;
    });
  }

  forecast(row: Float64Array, gapNow: boolean): NumberForecast {
    const { m, cov, mean, spread, noise } = this.fit!;
    const { misses, order, window } = this;
    const all = this.values;
    const n = all.length;
    const start = Math.max(0, n - WINDOW);
    const size = n - start;
    const resolution = 10 ** -this.decimals;

    let total = 0;
    for (let i = 0; i < size; i++) total += AGE_WEIGHT[i];
    const quantile = (q: number): number => {
      let seen = 0;
      for (const i of order) {
        seen += AGE_WEIGHT[n - 1 - i];
        if (seen >= q * total) return all[i];
      }
      return all[order[size - 1]];
    };
    const median = quantile(0.5);

    // Usual and Patterns look at the same past results, with different weights.
    const usual = new Float64Array(size);
    for (let i = 0; i < size; i++) usual[i] = AGE_WEIGHT[size - 1 - i] / (total + 2);
    let patterns = usual;
    let vague = 2 / (total + 2);
    const vagueUsual = vague;
    const depths = matchDepths(n, start, (p, q) => all[p] < median === all[q] < median, this.gaps, gapNow);
    for (let k = 1; k <= MEMORY; k++) {
      let matched = 0;
      for (let i = start; i < n; i++) if (depths[i - start] >= k) matched += AGE_WEIGHT[n - 1 - i];
      if (!matched) break;
      const next = k === 1 ? new Float64Array(size) : patterns;
      for (let i = 0; i < size; i++) next[i] = ((depths[i] >= k ? AGE_WEIGHT[size - 1 - i] : 0) + 6 * patterns[i]) / (matched + 6);
      patterns = next;
      vague = (6 * vague) / (matched + 6);
    }

    // Links: the regression's estimate, spread out by its own past misses.
    const doubt = quadratic(cov, row, this.size);
    const estimate = mean + dot(m, row);
    const noiseSpread = Math.sqrt(noise);
    const width = Math.max(0.3 * noiseSpread, resolution * 0.25);
    const wide = Math.sqrt(doubt + width * width);
    const wideAll = Math.sqrt(doubt + noise);
    const vagueSpread = Math.max(1.1 * spread, resolution * 0.25);

    const perWidth = 1 / width;
    const perWide = 1 / wide;
    // Several scoring quantiles often coincide with each other or a candidate line.
    const evaluated = new Map<number, Below>();
    const below = (line: number): Below => {
      const cached = evaluated.get(line);
      if (cached) return cached;
      const edge = line - resolution / 2;
      let u = 0;
      let p = 0;
      let l = 0;
      for (let i = 0; i < size; i++) {
        const c = fastCdf((edge - window[i]) * perWidth);
        u += usual[i] * c;
        p += patterns[i] * c;
        l += AGE_WEIGHT[size - 1 - i] * fastCdf((edge - estimate - misses[i]) * perWide);
      }
      const v = fastCdf((edge - mean) / vagueSpread);
      const result = {
        usual: u + vagueUsual * v,
        patterns: p + vague * v,
        links: (l + 3 * fastCdf((edge - estimate) / wideAll)) / (total + 3),
      };
      evaluated.set(line, result);
      return result;
    };

    return {
      below,
      estimate,
      mean,
      scale: wideAll,
      median,
      low: quantile(0.05),
      high: quantile(0.95),
      smallest: all[order[0]],
      spread,
      resolution,
    };
  }

  /** Lines used to judge how close each method was. */
  testLines(): number[] {
    return [0.1, 0.3, 0.5, 0.7, 0.9].map((q) => this.values[this.order[Math.floor(q * (this.order.length - 1))]]);
  }

  get past(): readonly number[] {
    return this.values;
  }

  get pastGaps(): boolean[] {
    return this.gaps;
  }
}

/** Round numbers a person would pick, spaced to suit the spread of the results. */
export function roundLines(f: NumberForecast): number[] {
  const spread = Math.max(f.spread, f.resolution);
  const rough = spread / 3;
  let step = f.resolution;
  let best = Infinity;
  const top = Math.ceil(Math.log10(rough)) + 1;
  for (let e = Math.floor(Math.log10(rough)) - 1; e <= top; e++) {
    for (const base of [1, 2, 5]) {
      const s = base * 10 ** e;
      const off = Math.abs(Math.log(s / rough));
      if (s >= f.resolution - 1e-9 && off < best) {
        best = off;
        step = s;
      }
    }
  }
  const tidy = (x: number): number => Number(x.toFixed(6));
  const lines: number[] = [];
  for (let k = Math.ceil(f.low / step - 1e-9); k * step <= f.high + step + 1e-9 && lines.length < 16; k++) {
    // Nothing has ever landed below the smallest result, so a line there dares no one.
    if (k * step > f.smallest + 1e-9) lines.push(tidy(k * step));
  }
  return lines.length ? lines : [tidy((Math.floor(f.high / step + 1e-9) + 1) * step)];
}
