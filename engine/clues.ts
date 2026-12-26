import { IN_A_ROW, LINK_SURE, MAYBE_SURE } from './settings.ts';
import type { Known, LinkStage, Pace, Question } from './types.ts';

export const WEEKDAY = 'weekday';

/** One column of numbers the regression sees. Column 0 is always the plain starting point. */
export type Column = { clue: string; kind: 'flag' | 'number' | 'option' | 'weekday'; option?: number };

export function buildColumns(clues: Question[], pace: Pace): Column[] {
  const columns: Column[] = [];
  for (const c of clues) {
    if (c.type === 'pick_one') (c.options ?? []).forEach((_, option) => columns.push({ clue: c.id, kind: 'option', option }));
    else columns.push({ clue: c.id, kind: c.type === 'number' ? 'number' : 'flag' });
  }
  if (pace === 'daily') for (let d = 0; d < 7; d++) columns.push({ clue: WEEKDAY, kind: 'weekday', option: d });
  return columns;
}

/** Turns what is known into a row. Unknown clues get their average, so they have no effect. */
export function encode(columns: Column[], known: Known, average: (column: number) => number): Float64Array {
  const row = new Float64Array(columns.length + 1);
  row[0] = 1;
  columns.forEach((c, i) => {
    const value = c.kind === 'weekday' ? known.weekday : known.clues[c.clue];
    if (value === null || value === undefined) row[i + 1] = average(i + 1);
    else row[i + 1] = c.kind === 'option' || c.kind === 'weekday' ? (value === c.option ? 1 : 0) : value;
  });
  return row;
}

/** A question the links can answer, such as "tired against not tired" or "Friday against other days". */
export type Contrast = { clue: string; option?: number; column: number; group: number[] };

export function buildContrasts(columns: Column[]): Contrast[] {
  return columns.map((c, i) => ({
    clue: c.clue,
    option: c.option,
    column: i + 1,
    group: c.option === undefined ? [] : columns.flatMap((o, j) => (o.clue === c.clue ? [j + 1] : [])),
  }));
}

/** Fills v with the weights that turn the regression's numbers into the size of one contrast. */
export function contrastVector(c: Contrast, v: Float64Array, average: (column: number) => number): Float64Array {
  v.fill(0);
  v[c.column] = 1;
  if (c.group.length) {
    let rest = 0;
    for (const g of c.group) if (g !== c.column) rest += average(g);
    if (rest > 0) for (const g of c.group) if (g !== c.column) v[g] = -average(g) / rest;
  }
  return v;
}

/** Counts whether a clue has varied enough to compare its answers. */
export class Variety {
  private yes: number[];
  private known: number[];
  private values: Set<number>[];
  private columns: Column[];

  constructor(columns: Column[]) {
    this.columns = columns;
    this.yes = columns.map(() => 0);
    this.known = columns.map(() => 0);
    this.values = columns.map(() => new Set());
  }

  add(known: Known): void {
    this.columns.forEach((c, i) => {
      const value = c.kind === 'weekday' ? known.weekday : known.clues[c.clue];
      if (value === null || value === undefined) return;
      this.known[i]++;
      if (c.kind === 'number') {
        if (this.values[i].size < 3) this.values[i].add(value);
      } else if (c.option === undefined ? value === 1 : value === c.option) this.yes[i]++;
    });
  }

  enough(i: number): boolean {
    if (this.columns[i].kind === 'number') return this.known[i] >= 10 && this.values[i].size >= 3;
    return this.yes[i] >= 5 && this.known[i] - this.yes[i] >= 5;
  }
}

/** Decides when a link may be shown. It needs several sure results in a row, and is dropped when doubt returns. */
export class StageTracker {
  stage: LinkStage = 'none';
  private maybeRun = 0;
  private linkRun = 0;

  /** comparisons: how many answers compete to look special, which makes flukes likelier. */
  update(sure: number, enough: boolean, comparisons: number): void {
    const maybe = 1 - (1 - MAYBE_SURE) / comparisons;
    const link = 1 - (1 - LINK_SURE) / comparisons;
    this.maybeRun = enough && sure >= maybe ? this.maybeRun + 1 : 0;
    this.linkRun = enough && sure >= link ? this.linkRun + 1 : 0;
    if (this.linkRun >= IN_A_ROW) this.stage = 'link';
    else if (this.stage === 'link' && this.maybeRun > 0) this.stage = 'link';
    else this.stage = this.maybeRun >= IN_A_ROW ? 'maybe' : 'none';
  }
}
