import type { TrackRecord } from '../../engine/honesty.ts';
import { MIN_CALLS } from '../../engine/settings.ts';

const WORDS = {
  too_early: 'Too early to tell if I can read you.',
  edge: 'I can read you better than your usual.',
  no_edge: 'No edge over your usual yet.',
} as const;

export const percent = (p: number): string => `${Math.round(p * 100)}%`;

export function Record({ record }: { record: TrackRecord }) {
  if (!record.calls) return null;
  return (
    <p className="max-w-[52ch] text-[15px]">
      <strong className="font-semibold tabular-nums">
        Right {record.hits} of {record.calls}.
      </strong>{' '}
      Guessing your usual gets {record.usualHits}. {record.verdict === 'too_early' && record.calls >= MIN_CALLS ? "I can't read you yet." : WORDS[record.verdict]}
    </p>
  );
}
