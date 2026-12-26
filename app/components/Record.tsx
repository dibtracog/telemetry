import type { TrackRecord } from '../../engine/honesty.ts';
import { MIN_CALLS } from '../../engine/settings.ts';

const WORDS = {
  too_early: 'Too early to tell if I can read you.',
  edge: 'I can read you better than your usual.',
  no_edge: 'No edge over your usual yet.',
} as const;

export const percent = (p: number): string => `${Math.round(p * 100)}%`;

/** The surer the app is, the heavier its call is set. */
export const heaviness = (sure: number): number => Math.round(400 + (sure - 0.5) * 660);

export function Record({ record }: { record: TrackRecord }) {
  if (!record.calls) return null;
  return (
    <p className="mt-4 text-[15px] text-quiet">
      <span className="tabular-nums text-ink">
        Right {record.hits} of {record.calls}.
      </span>{' '}
      Guessing your usual gets {record.usualHits}. {record.verdict === 'too_early' && record.calls >= MIN_CALLS ? "I can't read you yet." : WORDS[record.verdict]}
    </p>
  );
}
