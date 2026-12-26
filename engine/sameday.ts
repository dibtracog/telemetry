import { CategoryTarget } from './category.ts';
import { NumberTarget } from './number.ts';
import { boundedHistory } from './resilience.ts';
import { SAME_DAY_PROOF } from './settings.ts';
import type { Link, Question, Turn } from './types.ts';

/**
 * What goes together on the same day, for daily theories. The calls never use
 * it: tonight's clues can't help predict a day that is already over.
 */
export function sameDayLinks(target: Question, clues: Question[], days: Turn[]): Link[] {
  const others = clues.filter((c) => c.id !== target.id);
  if (!others.length) return [];
  const outcomes = target.type === 'yes_no' ? 2 : (target.options?.length ?? 0);
  const learner = target.type === 'number' ? new NumberTarget(others, 'each_time', SAME_DAY_PROOF) : new CategoryTarget(outcomes, others, 'each_time', SAME_DAY_PROOF);
  for (const { known, result } of boundedHistory(target, others, days)) learner.add(known, result, false);
  return learner.count ? learner.links() : [];
}
