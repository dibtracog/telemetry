import type { Claim } from '../../engine/types.ts';
import { formatNumber } from '../../engine/language.ts';

const HEIGHT = 232;
const TOP = 86;
const BOTTOM = 46;

/** The line to beat, drawn to scale. Your result starts on the line and travels to where it landed. */
function Line({ line, range, result }: { line: number; range: [number, number]; result?: number }) {
  const [low, high] = range;
  const y = (v: number): number => (high === low ? (TOP + HEIGHT - BOTTOM) / 2 : TOP + ((high - v) / (high - low)) * (HEIGHT - TOP - BOTTOM));
  const words = `The line is at ${formatNumber(line)}.${result === undefined ? '' : ` You landed on ${formatNumber(result)}.`}`;
  return (
    <div role="img" aria-label={words} className="relative mt-4 overflow-hidden font-dial text-[52px] leading-none sm:text-[72px]" style={{ height: HEIGHT }}>
      <div className="absolute inset-x-0 h-[3px] bg-ink" style={{ top: y(line) - 1.5 }} />
      <span className="absolute left-0 pb-2 tabular-nums" style={{ bottom: HEIGHT - y(line) }}>
        {formatNumber(line)}
      </span>
      {result !== undefined && (
        <div className="absolute right-0" style={{ top: y(result) }}>
          <div className="travel" style={{ '--from': `${y(line) - y(result)}px` } as React.CSSProperties}>
            <div className="flex -translate-y-1/2 items-center gap-3 bg-card pl-3 text-you">
              <span className="size-4 rounded-full bg-you" />
              <span className="tabular-nums">{formatNumber(result)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Options have no line: the app's pick is underlined, and your dot lands on yours. */
function Options({ names, pick, result }: { names: string[]; pick?: number; result?: number }) {
  const words = [pick === undefined ? '' : `I picked ${names[pick]}.`, result === undefined ? '' : `It was ${names[result]}.`].join(' ');
  return (
    <div role="img" aria-label={words} className="mt-8 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))]">
      {names.map((name, i) => (
        <div key={name} className="text-center font-dial text-[24px] leading-tight">
          <span className="block rounded border border-edge/50 px-2 py-4 break-words">{name}</span>
          <span className={`draw mx-auto mt-3 block h-[3px] w-3/5 rounded-full ${pick === i ? 'bg-ink' : ''}`} />
          <span className={`mx-auto mt-2 block size-3.5 rounded-full ${result === i ? 'appear bg-you' : ''}`} />
        </div>
      ))}
    </div>
  );
}

export function Picture({ claim, options, range, result }: { claim: Claim; options?: string[]; range?: [number, number]; result?: number }) {
  if (claim.kind === 'number') return <Line line={claim.line} range={range ?? [claim.line, claim.line]} result={result} />;
  return <Options names={options ?? []} pick={claim.option} result={result} />;
}
