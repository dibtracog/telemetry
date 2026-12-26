/** The drawing maths. Nothing in here touches the screen, so all of it can be tested. */

export const BLACK = '#000000';
export const WHITE = '#ffffff';
/** One for each clue, given out in this order. Red and green are close for some eyes, so a name always comes with them. */
export const COLOURS = ['#ff4b33', '#3f9dff', '#22b56b', '#ffc62e', '#ff8fd0'] as const;
export const GREY = '#9a9a9a';
export const inkOf = (colour: number | null | undefined, other: string = WHITE): string => (colour === null || colour === undefined ? other : COLOURS[colour % COLOURS.length]);

export type Point = readonly [x: number, y: number];
export type Circle = { x: number; y: number; r: number };

export const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();

/** The same numbers every time for the same seed. */
export function randomFrom(seed: number): () => number {
  let s = ((Math.abs(Math.floor(seed)) * 48271 + 12345) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * A neck that flows out of two bubbles. Each side is one true circle that
 * touches both of them, so it is smooth at any size. thick is half its width
 * at the thinnest place.
 */
export function neck(a: Circle, b: Circle, thick: number): string {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= Math.abs(a.r - b.r) || d === 0) return '';
  const w = Math.min(thick, a.r * 0.8, b.r * 0.8);
  // p is the radius of that outer circle, and along(p) where its centre sits on the line between the bubbles.
  const along = (p: number): number => ((a.r + p) ** 2 - (b.r + p) ** 2 + d * d) / (2 * d);
  const off = (p: number): number => along(p) ** 2 + (p + w) ** 2 - (a.r + p) ** 2;
  let low = 0;
  let high = 1;
  while (off(high) > 0 && high < 6000) high *= 1.08;
  for (let i = 0; i < 40; i++) {
    const m = (low + high) / 2;
    if (off(m) > 0) low = m;
    else high = m;
  }
  const p = low;
  const [fx, fy] = [along(p), p + w];
  const [c, s] = [(b.x - a.x) / d, (b.y - a.y) / d];
  const at = (u: number, v: number): string => `${f1(a.x + c * u - s * v)} ${f1(a.y + s * u + c * v)}`;
  const [ax, ay] = [(fx * a.r) / (a.r + p), (fy * a.r) / (a.r + p)];
  const [bx, by] = [d + ((fx - d) * b.r) / (b.r + p), (fy * b.r) / (b.r + p)];
  return `M${at(ax, ay)}A${f1(p)} ${f1(p)} 0 0 1 ${at(bx, by)}L${at(bx, -by)}A${f1(p)} ${f1(p)} 0 0 1 ${at(ax, -ay)}Z`;
}

/** The straight line between the edges of two bubbles, with a gap at both ends. */
export function between(a: Circle, b: Circle, gap = 14): [Point, Point] | null {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < a.r + b.r + 2 * gap + 4) return null;
  const [u, v] = [(b.x - a.x) / d, (b.y - a.y) / d];
  return [[a.x + u * (a.r + gap), a.y + v * (a.r + gap)], [b.x - u * (b.r + gap), b.y - v * (b.r + gap)]];
}

/** Part of a ring, clockwise from the top. share runs from 0 to 1. */
export function arc(x: number, y: number, r: number, share: number): string {
  const s = clamp(share, 0, 0.9999);
  const a = -Math.PI / 2 + s * 2 * Math.PI;
  return `M${f1(x)} ${f1(y - r)}A${f1(r)} ${f1(r)} 0 ${s > 0.5 ? 1 : 0} 1 ${f1(x + r * Math.cos(a))} ${f1(y + r * Math.sin(a))}`;
}

// ---- Bubbles that hold a number

/** The size of a bubble for a value. Its area follows the amount, as eyes expect. */
export function radiusFor(value: number, scale: { min: number; max: number }, small: number, large: number): number {
  const share = (value - scale.min) / (scale.max - scale.min || 1);
  if (share <= 1) return mix(small, large, Math.sqrt(Math.max(0, share)));
  // Past the edge it still grows a little, so more always looks like more.
  return large + (large * 0.08 * (share - 1)) / (share - 1 + 0.5);
}

/** The value for a bubble pulled to this size. Past the edge it keeps counting. */
export function valueFor(radius: number, scale: { min: number; max: number; step: number }, small: number, large: number): number {
  const share = (radius - small) / (large - small);
  const raw = share <= 1 ? Math.max(0, share) ** 2 : 1 + (share - 1) * 1.5;
  return snap(scale.min + raw * (scale.max - scale.min), scale.step);
}

/**
 * The range a picture shows. One extreme value must not squash all the others
 * into a line, so anything far outside the middle of them stays at the edge.
 */
export function rangeOf(values: readonly number[]): [low: number, high: number] {
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.max(1, Math.floor(sorted.length / 10));
  const [a, b] = [sorted[cut], sorted[sorted.length - 1 - cut]];
  if (sorted.length < 8 || a === b) return [sorted[0], sorted.at(-1)!];
  const room = 3 * (b - a);
  return [sorted.find((v) => v >= a - room)!, sorted.findLast((v) => v <= b + room)!];
}

export function snap(value: number, step: number): number {
  const places = Math.max(0, 2 - Math.floor(Math.log10(step)));
  return Number((Math.round(value / step) * step).toFixed(places));
}

/** Large numbers are cut short on a bubble: 12.4k. */
export function short(value: number): string {
  const size = Math.abs(value);
  const cut = (n: number, end: string): string => `${Number(n.toFixed(Math.abs(n) >= 100 ? 0 : 1))}${end}`;
  if (size >= 999_500_000) return cut(value / 1e9, 'b');
  if (size >= 999_500) return cut(value / 1e6, 'm');
  if (size >= 10_000) return cut(value / 1e3, 'k');
  return String(Number(value.toFixed(size >= 100 ? 0 : size >= 10 ? 1 : 2)));
}

// ---- Words that have to fit

export type Fitted = { lines: string[]; size: number };
/** Breaks words over at most two lines, then makes them smaller, then cuts them. Never below the smallest size. */
export function fitWords(words: string, width: number, largest: number, smallest: number, measure: (text: string, size: number) => number, most = 2): Fitted {
  const wrap = (size: number): string[] => {
    const lines: string[] = [];
    for (const word of words.split(' ')) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(longer, size) <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  };
  if (measure(words, largest) <= width) return { lines: [words], size: largest };
  for (let size = largest; size >= smallest; size -= Math.max(1, largest / 24)) {
    const lines = wrap(size);
    if (lines.length <= most && lines.every((l) => measure(l, size) <= width)) return { lines, size };
  }
  const cut = (line: string): string => {
    if (measure(line, smallest) <= width) return line;
    let end = line.length;
    while (end > 1 && measure(`${line.slice(0, end)}…`, smallest) > width) end--;
    return `${line.slice(0, end).trimEnd()}…`;
  };
  const lines = wrap(smallest);
  if (lines.length <= most) return { lines: lines.map(cut), size: smallest };
  return { lines: [...lines.slice(0, most - 1).map(cut), cut(lines.slice(most - 1).join(' '))], size: smallest };
}

// ---- Trees

type Limb = { parent: number; /** How far along the parent it starts. */ from: number; angle: number; bend: number; length: number; width: number; depth: number; /** The age at which it starts to grow. */ born: number };
type Spot = { limb: number; along: number; angle: number; size: number; born: number };
type Bough = { limbs: Limb[]; spots: Spot[] };

/** A branch shows this many separate leaves. After that the leaves get fuller instead. */
export const MOST_LEAVES = 120;
const DEEP = [0, 3, 12, 34];
/** How long a limb takes to reach its full length, in days. */
const GROWS = [40, 45, 60, 80];

/** One main branch, fully grown. An answer always finds a spot that is already there. */
function boughOf(random: () => number, angle: number, spread: number, thick: number): Bough {
  const limbs: Limb[] = [];
  const spots: Spot[] = [];
  const within = (lo: number, hi: number): number => mix(lo, hi, random());
  const grow = (parent: number, from: number, a: number, length: number, width: number, depth: number, born: number): void => {
    const limb = limbs.length;
    const held = clamp(a, angle - spread, angle + spread);
    limbs.push({ parent, from, angle: held, bend: within(-0.22, 0.22), length, width, depth, born });
    const tips = depth === 0 ? 5 : depth === 3 ? 6 : 4;
    for (let i = 0; i < tips; i++) spots.push({ limb, along: depth === 0 ? mix(0.55, 1, i / (tips - 1)) : i < 2 ? 1 : within(0.35, 1), angle: held + within(-1.25, 1.25), size: within(0.8, 1.2), born: born + (i + 1) * (depth === 0 ? 1 : 2.5) + within(0, 2) });
    if (depth === 3) return;
    const kids = depth < 2 ? 2 : random() < 0.45 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const turn = kids === 2 ? (i ? 1 : -1) * within(0.26, 0.48) : (i - 1) * within(0.38, 0.55);
      grow(limb, 1, held + turn, length * within(0.68, 0.84), width * 0.6, depth + 1, DEEP[depth + 1] + within(0, DEEP[depth + 1] * 0.6));
    }
  };
  grow(-1, 0, angle, 142, thick, 0, 0);
  // Some branches fork less than others, but every one has room for all its leaves.
  const twigs = limbs.flatMap((l, i) => (l.depth >= 2 ? [i] : []));
  while (spots.length < MOST_LEAVES) {
    const limb = twigs[Math.floor(random() * twigs.length)];
    spots.push({ limb, along: within(0.3, 1), angle: limbs[limb].angle + within(-1.25, 1.25), size: within(0.8, 1.2), born: limbs[limb].born + within(12, 60) });
  }
  spots.sort((a, b) => a.born - b.born);
  // The first leaves point outwards, so a sprout looks like one.
  spots.slice(0, 3).forEach((s, i) => (s.angle = angle + [0, 0.62, -0.62][i] + within(-0.12, 0.12)));
  // The nth answer comes on day n at the earliest, so the nth spot must exist by then.
  spots.forEach((s, i) => (s.born = Math.min(s.born, i + 1)));
  return { limbs, spots: spots.slice(0, MOST_LEAVES) };
}

export type Plan = { boughs: Bough[]; lean: number; joins: number[] };

/** The grown tree of a theory. The same theory always gets the same one. */
export function planTree(seed: number, branches: number): Plan {
  const random = randomFrom(seed * 7919 + 77);
  const n = Math.max(1, branches);
  const wide = n === 1 ? 0 : n === 2 ? 0.75 : n === 3 ? 0.98 : 1.06;
  const spread = n === 1 ? 0.9 : clamp((wide * 2) / (n - 1) / 1.45, 0.38, 0.62);
  const boughs = Array.from({ length: n }, (_, i) => {
    const side = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    return boughOf(random, -Math.PI / 2 + side * wide + mix(-0.05, 0.05, random()), spread, n === 1 ? 46 : mix(24, 33, Math.abs(side)));
  });
  // On a young tree the leaves come off the stem at different heights.
  const joins = Array.from({ length: n }, (_, i) => mix(0.62, 1, n === 1 ? 1 : 1 - Math.abs((i / (n - 1)) * 2 - 1) * 0.75 - (i % 2 ? 0 : 0.25)));
  return { boughs, lean: mix(-0.03, 0.03, random()), joins };
}

/** How big a tree is at an age, from 0 to 1. It never stops growing, only slows down. */
export const sizeAt = (age: number): number => 0.15 + 0.62 * (1 - Math.exp(-Math.max(0, age) / 62)) + 0.23 * (1 - Math.exp(-Math.max(0, age) / 420));

export type Leaf = { x: number; y: number; angle: number; size: number };
export type Drawn = { trunk: string; wood: string; /** Leaves for each branch, oldest first. */ leaves: Leaf[][]; /** The middle of each branch's leaves, and its top. */ heads: { x: number; y: number; top: number; left: number; right: number; bottom: number }[]; top: number; half: number };

const grown = (age: number, born: number, days: number): number => {
  const t = clamp((age - born) / days, 0, 1);
  return 1 - (1 - t) ** 2.2;
};

/**
 * A tree at an age, standing on (0, 0), in units where a full one is about 600
 * high. counts says how many leaves each branch has by then.
 */
export function drawTree(plan: Plan, age: number, counts: readonly number[]): Drawn {
  const s = sizeAt(age);
  const young = Math.exp(-Math.max(0, age - 1) / 9);
  const trunk = 205 * s * (1 + 1.5 * young);
  const thick = s * mix(25, 7, Math.exp(-age / 30));
  const topX = plan.lean * trunk;
  const wood: string[] = [];
  const foot = thick * mix(3.4, 1.3, young);
  const stem =
    `M${f1(-foot)} 2C${f1(-foot * 0.5)} ${f1(-trunk * 0.03)} ${f1(-thick * 1.25)} ${f1(-trunk * 0.3)} ${f1(-thick)} ${f1(-trunk * 0.6)}L${f1(topX - thick * 0.86)} ${f1(-trunk)}A${f1(thick * 0.86)} ${f1(thick * 0.86)} 0 0 1 ${f1(topX + thick * 0.86)} ${f1(-trunk)}L${f1(thick)} ${f1(-trunk * 0.6)}C${f1(thick * 1.3)} ${f1(-trunk * 0.3)} ${f1(foot * 0.54)} ${f1(-trunk * 0.03)} ${f1(foot * 1.06)} 2Z`;
  let top = -trunk;
  let half = foot;
  const heads: Drawn['heads'] = [];
  const leaves = plan.boughs.map((bough, b) => {
    const ends: { x: number; y: number; angle: number; at: (t: number) => Point; dir: (t: number) => number }[] = [];
    const start = mix(1, plan.joins[b], young);
    bough.limbs.forEach((limb, i) => {
      const parent = limb.parent < 0 ? null : ends[limb.parent];
      const [x, y] = parent ? parent.at(limb.from) : [topX * start, -trunk * start];
      const g = grown(age, limb.born, GROWS[limb.depth]);
      const length = limb.length * s * (limb.depth === 0 ? mix(0.12, 1, g) : g) * (1 + 0.4 * young);
      const base = limb.angle;
      const n = 6;
      const points: Point[] = [[x, y]];
      for (let k = 1; k <= n; k++) {
        const a = base + limb.bend * ((k / n) * 2 - 1);
        const [px, py] = points[k - 1];
        points.push([px + (Math.cos(a) * length) / n, py + (Math.sin(a) * length) / n]);
      }
      const at = (t: number): Point => {
        const k = Math.min(n - 1, Math.floor(clamp(t, 0, 1) * n));
        const u = clamp(t, 0, 1) * n - k;
        return [mix(points[k][0], points[k + 1][0], u), mix(points[k][1], points[k + 1][1], u)];
      };
      ends[i] = { x: points[n][0], y: points[n][1], angle: base + limb.bend, at, dir: (t) => base + limb.bend * (t * 2 - 1) };
      if (length < 1.5) return;
      // A limb is as thick at its start as its parent is at the end, and narrows on the way.
      const wide = Math.max(limb.depth === 0 ? 1.6 : 1.1, limb.width * s * 0.5 * mix(0.35, 1, 1 - Math.exp(-age / 45)));
      const left: string[] = [];
      const right: string[] = [];
      points.forEach(([px, py], k) => {
        const a = base + limb.bend * ((k / n) * 2 - 1) + Math.PI / 2;
        const w = wide * mix(1, 0.62, k / n);
        left.push(`${f1(px + Math.cos(a) * w)} ${f1(py + Math.sin(a) * w)}`);
        right.unshift(`${f1(px - Math.cos(a) * w)} ${f1(py - Math.sin(a) * w)}`);
      });
      const [ex, ey] = points[n];
      const cap = wide * 0.62;
      wood.push(`M${left.join('L')}L${right.join('L')}Z`, `M${f1(ex - cap)} ${f1(ey)}a${f1(cap)} ${f1(cap)} 0 1 1 ${f1(2 * cap)} 0a${f1(cap)} ${f1(cap)} 0 1 1 ${f1(-2 * cap)} 0Z`);
    });
    const count = counts[b] ?? 0;
    const fuller = 1 + 0.22 * clamp((count - MOST_LEAVES) / 240, 0, 1);
    const big = mix(1.08, 1.95, Math.exp(-Math.max(0, age - 1) / 16)) * mix(1, 0.92, s);
    const head = { x: 0, y: 0, top: Infinity, left: Infinity, right: -Infinity, bottom: -Infinity };
    const out = bough.spots.slice(0, Math.min(count, MOST_LEAVES)).map((spot): Leaf => {
      const e = ends[spot.limb];
      const [x, y] = e.at(spot.along);
      const size = big * spot.size * fuller * (0.62 + 0.38 * s) * 1.05;
      head.x += x;
      head.y += y;
      head.top = Math.min(head.top, y + Math.min(0, Math.sin(spot.angle)) * 34 * size);
      head.bottom = Math.max(head.bottom, y + Math.max(0, Math.sin(spot.angle)) * 34 * size);
      head.left = Math.min(head.left, x + Math.min(0, Math.cos(spot.angle)) * 34 * size);
      head.right = Math.max(head.right, x + Math.max(0, Math.cos(spot.angle)) * 34 * size);
      return { x, y, angle: spot.angle, size };
    });
    if (out.length) {
      head.x /= out.length;
      head.y /= out.length;
      top = Math.min(top, head.top);
      half = Math.max(half, -head.left, head.right);
    } else {
      const e = ends[0];
      Object.assign(head, { x: e.x, y: e.y, top: e.y, bottom: e.y, left: e.x, right: e.x });
    }
    heads.push(head);
    return out;
  });
  return { trunk: stem, wood: wood.join(''), leaves, heads, top, half };
}

/** A leaf 34 long with its stalk at (0, 0), as an outline. open runs from 0, a bud, to 1. */
export function leafPath({ x, y, angle, size }: Leaf, open = 1): string {
  const [c, s] = [Math.cos(angle) * size * open, Math.sin(angle) * size * open];
  const at = (u: number, v: number): string => `${f1(x + c * u - s * v)} ${f1(y + s * u + c * v)}`;
  return `M${at(0, 0)}C${at(8, -11)} ${at(24, -11)} ${at(34, 0)}C${at(24, 11)} ${at(8, 11)} ${at(0, 0)}Z`;
}

/** How many answers a branch had at an age. */
export const countAt = (ages: readonly number[], age: number): number => ages.reduce((n, a) => (a <= age ? n + 1 : n), 0);
export const provenAt = (spans: readonly (readonly [number, number | null])[], age: number): boolean => spans.some(([from, to]) => age >= from && (to === null || age < to));

// ---- Paper

export type Facet = { points: string; light: number };
const COLS = 5;
const ROWS = 6;

/**
 * A sheet of paper on its way to being a ball. t = 0 is flat, 1 is a ball.
 * Every fold keeps its place on the way, so it reads as one sheet.
 */
export function crumple(width: number, height: number, radius: number, t: number, seed = 5): Facet[] {
  const random = randomFrom(seed);
  const e = clamp(t, 0, 1);
  const grid: [number, number, number][] = [];
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= COLS; i++) {
      const [u, v] = [(i / COLS) * 2 - 1, (j / ROWS) * 2 - 1];
      // From a square to a disc, so the corners fold in.
      const [dx, dy] = [u * Math.sqrt(1 - (v * v) / 2), v * Math.sqrt(1 - (u * u) / 2)];
      const jitter = Math.sin(Math.PI * Math.min(1, e * 1.15)) * 0.13 + e * 0.05;
      const far = Math.hypot(dx, dy);
      const turn = e * 0.9 * (random() - 0.35);
      const [cx, cy] = [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
      grid.push([
        mix((u * width) / 2, cx * radius, e) + (random() - 0.5) * width * jitter,
        mix((v * height) / 2, cy * radius, e) + (random() - 0.5) * height * jitter,
        (random() * 0.9 + e * Math.sqrt(Math.max(0, 1 - far * far))) * radius * Math.min(1, e * 2.2),
      ]);
    }
  const facets: Facet[] = [];
  const add = (a: number, b: number, c: number): void => {
    const [A, B, D] = [grid[a], grid[b], grid[c]];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const w = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const long = Math.hypot(...n) || 1;
    const up = n[2] < 0 ? -1 : 1;
    const lit = clamp((((n[0] * up) / long) * -0.45 + ((n[1] * up) / long) * -0.55 + ((n[2] * up) / long) * 0.7 + 0.1) / 1.05, 0, 1);
    facets.push({ points: [A, B, D].map(([x, y]) => `${f1(x)},${f1(y)}`).join(' '), light: mix(1, mix(0.62, 1.1, lit), Math.min(1, e * 3)) });
  };
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = j * (COLS + 1) + i;
      if ((i + j) % 2) {
        add(a, a + 1, a + COLS + 1);
        add(a + 1, a + COLS + 2, a + COLS + 1);
      } else {
        add(a, a + 1, a + COLS + 2);
        add(a, a + COLS + 2, a + COLS + 1);
      }
    }
  return facets;
}

/** A colour made darker (below 1) or lighter (above 1). */
export function shade(hex: string, light: number): string {
  const parts = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${parts.map((q) => Math.round(light < 1 ? q * light : q + (255 - q) * (light - 1))).join()})`;
}

// ---- Dots that pile up without hiding each other

/**
 * Where to put a dot for each value so that none overlap. Values with room
 * between them stack up to three dots high, so a pile never gets too wide.
 */
export function pile(values: readonly number[], y: (v: number) => number, size: number): { x: number; y: number }[] {
  const levels = [...new Set(values)].map(y).sort((a, b) => a - b);
  const room = Math.min(Infinity, ...levels.slice(1).map((l, i) => l - levels[i]));
  const rows = clamp(Math.floor((room * 0.86) / size), 1, 3);
  const out = values.map(() => ({ x: 0, y: 0 }));
  if (rows > 1) {
    const seen = new Map<number, number[]>();
    values.forEach((v, i) => seen.set(v, [...(seen.get(v) ?? []), i]));
    for (const [v, at] of seen) {
      const columns = Math.ceil(at.length / rows);
      at.forEach((i, k) => {
        const column = Math.floor(k / rows);
        const high = Math.min(rows, at.length - column * rows);
        out[i] = { x: (column - (columns - 1) / 2) * size, y: y(v) + ((k % rows) - (high - 1) / 2) * size };
      });
    }
    return out;
  }
  const placed: Point[] = [];
  const order = values.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  for (const [v, i] of order) {
    let k = 0;
    let x = 0;
    do {
      x = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * size || 0;
      k++;
    } while (placed.some(([px, py]) => Math.hypot(px - x, py - y(v)) < size * 0.97));
    placed.push([x, y(v)]);
    out[i] = { x, y: y(v) };
  }
  return out;
}
