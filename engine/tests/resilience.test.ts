import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Engine, replay } from '../engine.ts';
import { sameDayLinks } from '../sameday.ts';
import { allShifts } from '../shifts.ts';
import type { Question, Turn } from '../types.ts';
import { exercise, tired, tiredUser } from './fakes.ts';

const turn = (exercise: number): Turn => ({ clues: {}, results: { exercise } });
const constant = (n: number, x: number) => Array.from({ length: n }, () => turn(x));
function line(engine: Engine): number {
  const claim = engine.next({ clues: {} })!.claim;
  assert.equal(claim.kind, 'number');
  return claim.line;
}

test('an extreme result stays in the record without dominating later calls', () => {
  for (const spike of [1e9, -1e9]) {
    for (const start of [0, 1, 50]) {
      const days = constant(70, 10);
      days[start] = turn(spike);
      const engine = replay(exercise, [], 'each_time', days);
      assert.equal(engine.restarts, 0);
      if (start) assert.equal(engine.past[start - 1].result, spike);
      assert.equal(days[start].results.exercise, spike);
      for (const { call } of engine.past.slice(Math.max(7, start))) {
        assert.ok(call.claim.kind === 'number' && Math.abs(call.claim.line - 10) <= 2);
      }
    }
  }
});

test('a short burst is not a new routine, but a sustained step and its return are', () => {
  const engine = replay(exercise, [], 'each_time', constant(50, 10));
  const old = structuredClone(engine.past);
  for (const x of [1e9, 1e9, 1e9, 10, 10, 10, 10]) engine.add(turn(x));
  assert.equal(engine.restarts, 0);
  assert.ok(line(engine) <= 12);
  for (const day of constant(15, 100)) engine.add(day);
  assert.ok(Math.abs(line(engine) - 100) <= 2);
  for (const day of constant(10, 10)) engine.add(day);
  assert.ok(Math.abs(line(engine) - 10) <= 2);
  assert.equal(engine.restarts, 2);
  assert.equal(engine.count, 82);
  assert.equal(engine.past.length, 81);
  assert.deepEqual(engine.past.slice(0, old.length), old);
});

test('a single exceptional numeric clue cannot erase evidence or change an earlier call', () => {
  const clue: Question = { id: 'cups', name: 'Cups', type: 'number' };
  const turns = Array.from({ length: 80 }, (_, i) => ({ clues: { cups: i % 5 }, results: { exercise: 10 + 6 * (i % 5) } }));
  const engine = replay(exercise, [clue], 'each_time', turns);
  const before = engine.next({ clues: { cups: 2 } });
  const odd = { clues: { cups: 1e9 }, results: { exercise: 22 } };
  engine.next(odd);
  assert.deepEqual(engine.next({ clues: { cups: 2 } }), before);
  engine.add(odd);
  assert.equal(odd.clues.cups, 1e9);
  assert.ok(engine.links()[0].effect > 2);
  assert.ok(Number.isFinite(engine.next(odd)!.sure));
});

test('new options need repeated evidence, and skipped answers break a run', () => {
  for (const type of ['yes_no', 'pick_one'] as const) {
    const target = { ...exercise, type, options: ['a', 'b', 'c'] };
    const engine = replay(target, [], 'each_time', constant(100, 0));
    const next = type === 'yes_no' ? 1 : 2;
    engine.add(turn(next));
    engine.add(turn(next));
    assert.ok(engine.next({ clues: {} })!.sure <= 0.6);
    engine.add({ clues: {}, results: {} });
    engine.add(turn(next));
    assert.equal(engine.restarts, 0);
    engine.add(turn(next));
    engine.add(turn(next));
    assert.equal(engine.restarts, 1);
    assert.deepEqual(engine.next({ clues: {} })!.claim, { kind: 'option', option: next });
  }
});

test('same-day analysis and change detection tolerate isolated extremes', () => {
  const days = tiredUser(8, 160, () => 18);
  days[71].results.exercise = 1e9;
  assert.equal(sameDayLinks(exercise, [tired], days)[0].stage, 'link');
  const stepped = [...constant(80, 20), ...constant(80, 60)];
  stepped[62] = turn(-1e9);
  assert.ok(allShifts(exercise, [], stepped).some(s => s.seen >= 80 && s.now > s.before));
});

test('a restart is deterministic, uses only past results and scores against actual values', () => {
  const days = [...constant(60, 20), ...constant(25, 120)];
  const model = new Engine(exercise, [], 'each_time');
  for (const day of days) {
    const prediction = model.next(day);
    model.add(day);
    if (prediction) assert.deepEqual(model.past.at(-1)!.call, prediction);
  }
  assert.deepEqual(model.past, replay(exercise, [], 'each_time', days).past);
});
