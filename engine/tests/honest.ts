import assert from 'node:assert/strict';
import { replay } from '../engine.ts';
import type { PastCall, Question, Turn } from '../types.ts';
import { share } from './fakes.ts';

export const RUNS = 80;
/** The settings were tuned on seeds 1-40, so these are people the engine has never met. */
const FIRST_SEED = 1000;

export function gather(make: (seed: number) => Turn[], target: Question, clues: Question[], from = 15): PastCall[][] {
  return Array.from({ length: RUNS }, (_, i) => replay(target, clues, 'daily', make(FIRST_SEED + i)).past.slice(from));
}

export const rate = (calls: PastCall[], pick: (c: PastCall) => number): number => calls.reduce((s, c) => s + pick(c), 0) / calls.length;
export const summary = (calls: PastCall[]): { sure: number; hits: number; usual: number } => ({
  sure: rate(calls, (c) => c.call.sure),
  hits: rate(calls, (c) => +c.hit),
  usual: rate(calls, (c) => +c.usualHit),
});
export const say = (s: { sure: number; hits: number; usual: number }): string => `claimed ${share(s.sure, 1)}, true ${share(s.hits, 1)}, usual ${share(s.usual, 1)}`;

/** Within 7 points overall. In each band of certainty it may be too modest, but never boastful by more than 7. */
export function checkHonest(calls: PastCall[], note: (s: string) => void): void {
  const s = summary(calls);
  note(say(s));
  assert.ok(Math.abs(s.sure - s.hits) <= 0.07, say(s));
  for (let low = 0.5; low < 0.95; low += 0.1) {
    const band = calls.filter((c) => c.call.sure >= low && c.call.sure < low + 0.1);
    if (band.length < 300) continue;
    const b = summary(band);
    note(`  ${Math.round(low * 100)}s: claimed ${share(b.sure, 1)}, true ${share(b.hits, 1)} (${band.length} calls)`);
    assert.ok(b.sure - b.hits <= 0.07, `band ${low.toFixed(1)}: ${say(b)}`);
  }
}
