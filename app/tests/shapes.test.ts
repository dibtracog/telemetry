import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countAt, crumple, drawTree, fitWords, leafPath, MOST_LEAVES, neck, pile, planTree, provenAt, radiusFor, rangeOf, short, snap, valueFor } from '../components/scene/shapes.ts';
import { sameClaim } from '../components/words.ts';

const near = (a: number, b: number, by: number, why: string): void => assert.ok(Math.abs(a - b) <= by, `${why}: ${a} is not ${b}`);

test('a neck touches both bubbles without a corner, at every size', () => {
  for (const r of [74, 98, 122, 165])
    for (const R of [80, 214, 250])
      for (const d of [r + R + 30, r + R + 160, r + R + 400])
        for (const thick of [6, 18, 40])
          for (const angle of [0, 0.7, 2.4, 4.9]) {
            const [a, b] = [{ x: 300, y: 400, r }, { x: 300 + d * Math.cos(angle), y: 400 + d * Math.sin(angle), r: R }];
            const path = neck(a, b, thick);
            const m = path.match(/^M(\S+) (\S+)A(\S+) \S+ 0 0 1 (\S+) (\S+)L(\S+) (\S+)A\S+ \S+ 0 0 1 (\S+) (\S+)Z$/)!;
            assert.ok(m, path);
            const [ax, ay, p, bx, by] = m.slice(1).map(Number);
            near(Math.hypot(ax - a.x, ay - a.y), a.r, 0.2, 'starts on the first bubble');
            near(Math.hypot(bx - b.x, by - b.y), b.r, 0.2, 'ends on the second');
            // The circle of the side touches a bubble when its centre lies on the same line as the bubble's centre and the touching point.
            const [ox, oy] = [a.x + ((ax - a.x) * (a.r + p)) / a.r, a.y + ((ay - a.y) * (a.r + p)) / a.r];
            near(Math.hypot(ox - b.x, oy - b.y), b.r + p, 2 + p / 200, 'the same circle touches the second bubble too');
          }
  assert.equal(neck({ x: 0, y: 0, r: 50 }, { x: 5, y: 0, r: 100 }, 20), '');
});

test('the same theory always grows the same tree, and growing only adds', () => {
  const at = (age: number, n = 4) => drawTree(planTree(7, n), age, Array(n).fill(age));
  assert.deepEqual(at(38), at(38));
  assert.notDeepEqual(at(38).leaves, drawTree(planTree(8, 4), 38, [38, 38, 38, 38]).leaves);
  let last = 0;
  for (const age of [1, 5, 12, 38, 90, 200, 365, 1000]) {
    for (const n of [1, 2, 3, 4, 5]) {
      const tree = at(age, n);
      assert.equal(tree.leaves.length, n);
      for (const branch of tree.leaves) assert.equal(branch.length, Math.min(age, MOST_LEAVES));
      assert.ok(!`${tree.trunk}${tree.wood}${tree.leaves.flat().map((l) => leafPath(l)).join('')}`.includes('NaN'));
      assert.ok(tree.top < 0 && tree.half > 0);
    }
    assert.ok(-at(age).top > last, `taller at ${age}`);
    last = -at(age).top;
  }
  // A clue without answers has a branch but no leaves.
  assert.deepEqual(drawTree(planTree(7, 2), 10, [10, 0]).leaves[1], []);
});

test('leaves and proof follow the age of the tree', () => {
  assert.deepEqual([0, 1, 4, 9].map((age) => countAt([1, 2, 4, 7], age)), [0, 1, 3, 4]);
  const spans: [number, number | null][] = [[13, 20], [30, null]];
  assert.deepEqual([12, 13, 19, 20, 29, 30, 99].map((age) => provenAt(spans, age)), [false, true, true, false, false, true, true]);
});

test('pulling a bubble to the size of a value gives that value', () => {
  for (const scale of [{ min: 0, max: 120, step: 5 }, { min: 0, max: 12, step: 0.5 }, { min: 0, max: 10, step: 1 }, { min: -20, max: 40, step: 1 }, { min: 0, max: 2500, step: 50 }])
    for (let v = scale.min; v <= scale.max; v += scale.step) assert.equal(valueFor(radiusFor(v, scale, 120, 348), scale, 120, 348), snap(v, scale.step));
  const scale = { min: 0, max: 100, step: 1 };
  assert.ok(valueFor(400, scale, 120, 348) > 100, 'past the edge it keeps counting');
  assert.ok(radiusFor(500, scale, 120, 348) < 348 * 1.1, 'and never leaves the screen');
  assert.equal(snap(0.30000000000000004, 0.1), 0.3);
});

test('numbers and words are cut to fit, never below the smallest size', () => {
  assert.deepEqual([35, 7.25, 1500, 12_400, 999_999, 2_500_000, -4].map(short), ['35', '7.25', '1500', '12.4k', '1m', '2.5m', '-4']);
  const measure = (text: string, size: number): number => text.length * size * 0.6;
  const long = 'Weekend plans with friends or family now';
  for (const width of [90, 160, 300, 900]) {
    const { lines, size } = fitWords(long, width, 60, 26, measure);
    assert.ok(size >= 26 && lines.length <= 2);
    for (const line of lines) assert.ok(measure(line, size) <= width || line.length <= 2, line);
  }
  assert.deepEqual(fitWords('Sleep', 900, 60, 26, measure), { lines: ['Sleep'], size: 60 });
});

test('paper crumples from a flat card into a ball', () => {
  const reach = (t: number): number => Math.max(...crumple(350, 450, 104, t).flatMap((f) => f.points.split(' ').map((p) => Math.hypot(...(p.split(',').map(Number) as [number, number])))));
  near(reach(0), Math.hypot(175, 225), 3, 'flat');
  assert.ok(reach(1) < 125, `a ball is small: ${reach(1)}`);
});

test('dots in a pile never overlap and stay close to their value', () => {
  const y = (v: number): number => 700 - v * 4;
  for (const values of [[10, 10, 10, 10, 12, 13, 13], Array.from({ length: 90 }, (_, i) => (i % 7) * 10), Array.from({ length: 60 }, (_, i) => i * 0.7)]) {
    const dots = pile(values, y, 11);
    dots.forEach((a, i) => {
      assert.ok(Math.abs(a.y - y(values[i])) <= 11.01);
      for (const b of dots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 11 * 0.9);
    });
  }
});

test('one extreme result never flattens the picture of the others', () => {
  const usual = [30, 35, 38, 40, 42, 45, 47, 50, 55, 60];
  assert.deepEqual(rangeOf(usual), [30, 60], 'nothing unusual, nothing cut');
  assert.deepEqual(rangeOf([...usual, 1_000_000]), [30, 60]);
  assert.deepEqual(rangeOf([-1_000_000, ...usual]), [30, 60]);
  assert.deepEqual(rangeOf([10, 20, 1000]), [10, 1000], 'too few to know what is usual');
  assert.deepEqual(rangeOf([5, 5, 5, 5, 5, 5, 5, 5, 5, 9]), [5, 9], 'mostly the same value still shows the other one');
  assert.deepEqual(rangeOf([7]), [7, 7]);
});

test('two calls say the same thing only when side and line, or the option, match', () => {
  const over = { kind: 'number', side: 'over', line: 45 } as const;
  assert.ok(sameClaim(over, { ...over }));
  assert.ok(!sameClaim(over, { ...over, line: 40 }));
  assert.ok(!sameClaim(over, { ...over, side: 'under' }));
  assert.ok(sameClaim({ kind: 'option', option: 1 }, { kind: 'option', option: 1 }));
  assert.ok(!sameClaim({ kind: 'option', option: 1 }, { kind: 'option', option: 0 }));
  assert.ok(!sameClaim(over, { kind: 'option', option: 0 }));
});
