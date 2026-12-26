export type Pace = 'daily' | 'each_time' | 'quick';
export type AnswerType = 'yes_no' | 'pick_one' | 'number';
export type Win = 'higher' | 'lower' | 'yes' | 'no' | 'none';

/** Claim sentences written by the user's own AI during setup. */
export type Sayings = { under?: string; over?: string; yes?: string; no?: string; pick?: string };

export type Question = {
  id: string;
  name: string;
  type: AnswerType;
  unit?: string;
  options?: string[];
  win?: Win;
  sayings?: Sayings;
};

/** yes_no: 1 or 0. pick_one: the option's position. number: the number. */
export type Value = number;
export type Answers = Record<string, Value | null | undefined>;

/** What is known before the result: the clues and, for daily theories, the weekday (0-6). */
export type Known = { clues: Answers; weekday?: number };

/** One day or one turn. A turn without a result was skipped. */
export type Turn = Known & {
  results: Answers;
  /** Days are missing just before this one, so patterns must not reach across. */
  gapBefore?: boolean;
  /** Filled in afterwards: it teaches the engine, but no call was made. */
  late?: boolean;
};

export type MethodName = 'usual' | 'patterns' | 'links';
/** p is the method's own probability for the side that was called. */
export type Vote = { p: number; weight: number };

/** What the app claims. A number claim is about a line, the others about an option. */
export type Claim =
  | { kind: 'number'; side: 'under' | 'over'; line: number }
  | { kind: 'option'; option: number };

export type Reason =
  | { kind: 'link'; link: Link; value: Value }
  | { kind: 'pattern'; previous: string[]; hits: number; total: number }
  /** previous: whether each of the picks before switched sides, oldest first. */
  | { kind: 'switching'; previous: boolean[]; switched: boolean; hits: number; total: number }
  | { kind: 'usual' }
  | { kind: 'early' }
  | { kind: 'none' };

export type Call = {
  claim: Claim;
  sure: number;
  votes: Record<MethodName, Vote>;
  /** Would guessing the usual have made the same claim? */
  usualAgrees: boolean;
  /** For option claims: the option the usual would have picked. */
  usualOption?: number;
  reason: Reason;
  engineVersion: number;
};

export type LinkStage = 'none' | 'maybe' | 'link';

export type Link = {
  /** A clue's id, or "weekday". */
  clue: string;
  /** For pick-one clues and weekdays: which answer this is about. */
  option?: number;
  /** For pick-one targets: which outcome becomes more or less likely. */
  outcome?: number;
  stage: LinkStage;
  /** Change in the target. A share (-0.2 = 20 points) unless the target is a number. */
  effect: number;
  /** How sure the engine is of the direction, 0.5 to 1. */
  sure: number;
};

export type PastCall = { call: Call; result: Value; hit: boolean; usualHit: boolean };
