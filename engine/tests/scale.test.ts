import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameTrue, replay, usualCameTrue } from '../engine.ts';
import type { Question, Turn } from '../types.ts';
import { Dice } from './fakes.ts';

const marks: Question = { id: 'marks', name: 'Marks', type: 'number' };
const attendance: Question = { id: 'attendance', name: 'Attendance', type: 'number' };
const pass: Question = { id: 'pass', name: 'Pass', type: 'yes_no', win: 'yes' };
const grade: Question = { id: 'pass', name: 'Grade', type: 'pick_one', options: ['low', 'middle', 'high'] };
const score: Question = { id: 'pass', name: 'Score', type: 'number' };

/** Needs both: 40 marks and 75 attendance. */
function students(seed: number, entries: number, result: (m: number, a: number) => number, units = (x: number): number => x): Turn[] {
  const dice = new Dice(seed);
  const between = (low: number, high: number): number => Math.round(low + dice.roll() * (high - low));
  return Array.from({ length: entries }, () => {
    const [m, a] = [between(15, 95), between(60, 98)];
    return { clues: { marks: units(m), attendance: units(a) }, results: { pass: result(m, a) } };
  });
}
const both = (m: number, a: number): number => (m >= 40 && a >= 75 ? 1 : 0);
const third = (m: number): number => (m < 40 ? 0 : m < 65 ? 1 : 2);

function share(target: Question, result: (m: number, a: number) => number): { app: number; usual: number } {
  let [calls, app, usual] = [0, 0, 0];
  for (let seed = 1; seed <= 20; seed++) {
    for (const { call, result: r } of replay(target, [marks, attendance], 'each_time', students(seed, 100, result)).past.slice(30)) {
      calls++;
      if (cameTrue(call.claim, r)) app++;
      if (usualCameTrue(call, r)) usual++;
    }
  }
  return { app: app / calls, usual: usual / calls };
}

test('clues with large numbers teach a yes/no target', () => {
  const { app, usual } = share(pass, both);
  assert.ok(app > 0.78 && app > usual + 0.15, `app ${app.toFixed(2)}, usual ${usual.toFixed(2)}`);
});

test('clues with large numbers teach a pick-one target', () => {
  const { app, usual } = share(grade, third);
  assert.ok(app > usual + 0.15, `app ${app.toFixed(2)}, usual ${usual.toFixed(2)}`);
});

test('the unit of a clue changes no call', () => {
  for (const [target, result] of [[pass, both], [grade, third], [score, (m: number, a: number) => m + a]] as const) {
    const plain = replay(target, [marks, attendance], 'each_time', students(4, 80, result)).past;
    for (const units of [(x: number) => x / 100, (x: number) => x * 1000]) {
      const other = replay(target, [marks, attendance], 'each_time', students(4, 80, result, units)).past;
      other.forEach(({ call }, i) => {
        assert.deepEqual(call.claim, plain[i].call.claim);
        assert.ok(Math.abs(call.sure - plain[i].call.sure) < 0.01, `call ${i}: ${call.sure} and ${plain[i].call.sure}`);
      });
    }
  }
});

test('a link to a large number is found, points the right way, and has a readable size', () => {
  const links = replay(pass, [marks, attendance], 'each_time', students(2, 150, both)).links();
  for (const link of links) {
    assert.equal(link.stage, 'link');
    assert.ok(link.effect > 0.05 && link.effect < 0.7, `${link.clue}: ${link.effect}`);
  }
});

test('a clue that never changes does no harm', () => {
  const turns = students(3, 60, both).map((t) => ({ ...t, clues: { ...t.clues, attendance: 5000 } }));
  for (const { call } of replay(pass, [marks, attendance], 'each_time', turns).past) assert.ok(Number.isFinite(call.sure) && call.sure >= 0.5 && call.sure < 1);
});
