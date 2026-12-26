import type { Round } from '../../db/quick.ts';

const STEP = 11;
const ROW = 22;
const COLUMNS = 40;

/** The last rounds, oldest on the left. A dot on a dash means the app called it. */
export function Tape({ rounds, options }: { rounds: Round[]; options: string[] }) {
  const height = options.length * ROW;
  const called = rounds.filter((r) => r.call?.hit).length;
  return (
    <figure className="mt-5">
      <div className="flex gap-3">
        <div aria-hidden className="grid text-[13px] leading-none text-quiet" style={{ gridTemplateRows: `repeat(${options.length}, 1fr)` }}>
          {options.map((o) => (
            <span key={o} className="self-center">
              {o}
            </span>
          ))}
        </div>
        <svg role="img" aria-label={`The last ${rounds.length} rounds. I called ${called} of them.`} viewBox={`0 0 ${COLUMNS * STEP} ${height}`} className="w-full min-w-0 flex-1">
          {rounds.map((r, i) => {
            const x = i * STEP + STEP / 2;
            const y = (option: number): number => option * ROW + ROW / 2;
            const mine = r.call ? `, me ${options[r.call.option]} at ${Math.round(r.call.sure * 100)}% sure` : '';
            return (
              <g key={r.number}>
                <title>{`Round ${r.number}: you ${options[r.answer]}${mine}`}</title>
                <rect x={i * STEP} width={STEP} height={height} fill="transparent" />
                {r.call && <path d={`M${x - 4.25} ${y(r.call.option)}h8.5`} className="stroke-ink" strokeWidth={2} />}
                <circle cx={x} cy={y(r.answer)} r={2.8} className="fill-you" />
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-2 text-[13px] text-quiet">Dots are you, dashes are me.</figcaption>
    </figure>
  );
}
