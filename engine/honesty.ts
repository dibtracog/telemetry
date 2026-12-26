import { clamp, DECAY, logit, sigmoid } from './math.ts';
import { MIN_CALLS, VOTE_SHARPNESS } from './settings.ts';
import type { PastCall } from './types.ts';

/** Gives the methods that have been closest lately more say. */
export class Voting {
  private losses = [0, 0, 0];
  private recentExcess = 0;

  /** linksCount: Links has no say until there is a clue to use. */
  weights(linksCount: boolean): number[] {
    const best = Math.min(...(linksCount ? this.losses : this.losses.slice(0, 2)));
    const raw = this.losses.map((l, i) => (i === 2 && !linksCount ? 0 : Math.exp(-VOTE_SHARPNESS * (l - best))));
    const sum = raw.reduce((s, w) => s + w, 0);
    return raw.map((w) => w / sum);
  }

  add(losses: number[]): void {
    this.losses = this.losses.map((l, i) => l * DECAY + losses[i]);
  }

  /** A formerly reliable numeric link can reverse. Stop spending its accumulated
   * advantage when its recent Brier loss has fallen behind the usual method. */
  addNumeric(losses: number[]): void {
    this.add(losses);
    this.recentExcess = this.recentExcess * 0.9 + losses[2] - losses[0];
    if (this.recentExcess > 0.45 && this.losses[2] < this.losses[0]) {
      this.losses[2] = this.losses[0];
    }
  }
}

const GRID = Array.from({ length: 16 }, (_, i) => i / 10);
const FORGET = 0.98;

/**
 * Corrects "% sure" against the record. A trust of 1 keeps the raw chances,
 * 0 turns them into a coin flip. It starts at a set value and must be earned.
 */
export class Calibration {
  private scores = GRID.map(() => 0);
  private start: number;
  private strength: number;

  constructor(start: number, strength: number) {
    this.start = start;
    this.strength = strength;
  }

  get trust(): number {
    let best = 0;
    let top = -Infinity;
    GRID.forEach((t, i) => {
      const score = this.scores[i] - this.strength * (t - this.start) ** 2;
      if (score > top) [top, best] = [score, t];
    });
    return best;
  }

  static apply(chances: number[], trust: number): number[] {
    const raw = chances.map((p) => clamp(p, 0.01, 0.99) ** trust);
    const sum = raw.reduce((s, p) => s + p, 0);
    return raw.map((p) => p / sum);
  }

  add(chances: number[], outcome: number): void {
    const odds = chances.length === 2 ? Math.log(clamp(chances[1 - outcome], 0.01, 0.99) / clamp(chances[outcome], 0.01, 0.99)) : undefined;
    GRID.forEach((t, i) => {
      const score = odds === undefined ? Math.log(Calibration.apply(chances, t)[outcome]) : -Math.log1p(Math.exp(t * odds));
      this.scores[i] = this.scores[i] * FORGET + score;
    });
  }
}

export type TrackRecord = {
  calls: number;
  hits: number;
  usualHits: number;
  verdict: 'too_early' | 'edge' | 'no_edge';
};

/** Compares the calls with guessing the usual, on the same lines and the same days. */
export function trackRecord(past: Pick<PastCall, 'hit' | 'usualHit'>[]): TrackRecord {
  let hits = 0;
  let usualHits = 0;
  let onlyApp = 0;
  let onlyUsual = 0;
  for (const c of past) {
    if (c.hit) hits++;
    if (c.usualHit) usualHits++;
    if (c.hit && !c.usualHit) onlyApp++;
    if (!c.hit && c.usualHit) onlyUsual++;
  }
  const calls = past.length;
  let verdict: TrackRecord['verdict'] = 'too_early';
  if (calls >= MIN_CALLS) {
    // Only days where the two disagreed can tell them apart.
    const gap = (onlyApp - onlyUsual) / Math.sqrt(Math.max(onlyApp + onlyUsual, 1));
    if (gap >= 2) verdict = 'edge';
    else if (hits <= usualHits) verdict = 'no_edge';
  }
  return { calls, hits, usualHits, verdict };
}

const LEVELS = Array.from({ length: 19 }, (_, i) => (i - 6) / 10);
const SPREADS = Array.from({ length: 11 }, (_, i) => (i + 2) / 10);

/**
 * The same job for picking an option. It has two dials: the level, for being
 * too shy or boastful overall, and the spread, for boasting only at the top.
 */
export class PickCalibration {
  private scores = LEVELS.flatMap((level) => SPREADS.map((spread) => ({ level, spread, prior: 0, fit: 0 })));
  private best = this.scores[0];
  private floor: number;

  /** floor: with two options, being under 50% sure would mean picking the other one. */
  constructor(start: { level: number; spread: number; strength: number }, floor: number) {
    this.floor = floor;
    for (const s of this.scores) s.prior = -start.strength * ((s.level - start.level) ** 2 + (s.spread - start.spread) ** 2);
    this.choose();
  }

  private choose(): void {
    for (const s of this.scores) if (s.prior + s.fit > this.best.prior + this.best.fit) this.best = s;
  }

  apply(p: number): number {
    return Math.max(this.floor, sigmoid(this.best.level + this.best.spread * logit(clamp(p, 0.01, 0.99))));
  }

  add(p: number, hit: boolean): void {
    const z = logit(clamp(p, 0.01, 0.99));
    for (const s of this.scores) {
      const q = Math.max(this.floor, sigmoid(s.level + s.spread * z));
      s.fit = s.fit * FORGET + Math.log(hit ? q : 1 - q);
    }
    this.choose();
  }
}
