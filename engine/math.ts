import { HALF_LIFE, WINDOW } from './settings.ts';

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const logit = (p: number): number => Math.log(p / (1 - p));
export const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

export const DECAY = Math.pow(0.5, 1 / HALF_LIFE);
/** AGE_WEIGHT[k] is the weight of a result with k newer results after it. */
export const AGE_WEIGHT = Float64Array.from({ length: WINDOW + 1 }, (_, k) => Math.pow(DECAY, k));

/** Share of a bell curve below z. */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804 * Math.exp((-z * z) / 2);
  const p = d * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

const TABLE_MAX = 6;
/** Small enough for the table to stay in the processor's fastest memory. */
const TABLE_STEPS = 128;
const TABLE = Float64Array.from({ length: 2 * TABLE_MAX * TABLE_STEPS + 1 }, (_, i) => normalCdf(i / TABLE_STEPS - TABLE_MAX));

/** normalCdf from a table. Accurate to about 0.002, and much faster in long sums. */
export function fastCdf(z: number): number {
  if (z <= -TABLE_MAX) return 0;
  if (z >= TABLE_MAX) return 1;
  return TABLE[((z + TABLE_MAX) * TABLE_STEPS + 0.5) | 0];
}

/** Inverse of a symmetric positive-definite n x n matrix stored row by row. */
export function invert(a: Float64Array, n: number,
  l: Float64Array = new Float64Array(n*n), li: Float64Array = new Float64Array(n*n), out: Float64Array = new Float64Array(n*n),
): Float64Array {
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = a[i * n + j];
      for (let k = 0; k < j; k++) s -= l[i * n + k] * l[j * n + k];
      l[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / l[j * n + j];
    }
  }
  for (let i = 0; i < n; i++) {
    li[i * n + i] = 1 / l[i * n + i];
    for (let j = 0; j < i; j++) {
      let s = 0;
      for (let k = j; k < i; k++) s -= l[i * n + k] * li[k * n + j];
      li[i * n + j] = s / l[i * n + i];
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = 0;
      for (let k = i; k < n; k++) s += li[k * n + i] * li[k * n + j];
      out[i * n + j] = s;
      out[j * n + i] = s;
    }
  }
  return out;
}

/** v' M v */
export function quadratic(m: Float64Array, v: Float64Array, n: number): number {
  let s = 0;
  for (let i = 0; i < n; i++) {
    if (!v[i]) continue;
    for (let j = 0; j < n; j++) s += v[i] * m[i * n + j] * v[j];
  }
  return s;
}

export function dot(a: Float64Array, b: Float64Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
