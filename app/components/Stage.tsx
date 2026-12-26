import { formatNumber, type Verdict } from '../../engine/language.ts';
import type { Claim, Value } from '../../engine/types.ts';

type Picture = { claim: Claim; options?: string[]; results: Value[]; /** Your newest result, once it is known. */ result?: Value };

/** How far down its ground a dot sits, in percent. The line itself is where the two grounds meet. */
function height(value: number, claim: Claim, edges: [number, number], above: boolean, options: string[]): number {
  if (claim.kind === 'option') {
    const others = options.map((_, i) => i).filter((i) => i !== claim.option);
    return value === claim.option ? 50 : ((others.indexOf(value) + 0.5) / others.length) * 100;
  }
  const { line } = claim;
  const far = above ? edges[1] : edges[0];
  const share = far === line ? 0.5 : (value - line) / (far - line);
  const away = 14 + 72 * Math.min(1, Math.max(0, share));
  return above ? 100 - away : away;
}

const isMine = (claim: Claim, value: Value): boolean => (claim.kind === 'option' ? value === claim.option : claim.side === 'under' ? value < claim.line : value >= claim.line);

/** Your past results on one ground, oldest on the left. The scale is written where it applies. */
function Dots({ mine, above, picture }: { mine: boolean; above: boolean; picture: Picture }) {
  const { claim, options = [], results, result } = picture;
  const all = result === undefined ? results : [...results, result];
  const line = claim.kind === 'number' ? claim.line : 0;
  const edges: [number, number] = [Math.min(line, ...all), Math.max(line, ...all)];
  const end = above ? edges[1] : edges[0];
  const at = (value: Value): number => height(value, claim, edges, above, options);
  const names = claim.kind === 'option' ? options.map((name, i) => ({ name, i })).filter(({ i }) => (i === claim.option) === mine) : [];
  return (
    <div aria-hidden="true" className="relative w-[84px] shrink-0 sm:w-[30vw] sm:max-w-[440px]">
      {all.map((value, i) =>
        isMine(claim, value) === mine ? (
          i === results.length ? (
            <span key="new" className="land absolute z-10 size-7 -translate-1/2 rounded-full border-[3px] border-white bg-you sm:size-10" style={{ left: '88%', top: `${at(value)}%`, ['--from' as string]: above ? '100%' : '0%' }} />
          ) : (
            <span key={i} className="absolute size-2 -translate-1/2 rounded-full bg-you outline-2 outline-white/80 sm:size-3" style={{ left: `${(82 * (i + 1 + 30 - results.length)) / 31}%`, top: `${at(value)}%` }} />
          )
        ) : null,
      )}
      {claim.kind === 'number' && end !== claim.line && (
        <span className={`absolute right-0 text-[13px] tabular-nums ${above ? 'top-2' : 'bottom-2'}`}>{formatNumber(end)}</span>
      )}
      {claim.kind === 'number' && above && <span className="absolute right-0 bottom-0.5 font-dial text-[17px] font-bold tabular-nums">{formatNumber(claim.line)}</span>}
      {names.map(({ name, i }) => (
        <span key={i} className="absolute right-0 max-w-full truncate text-[13px]" style={{ top: `calc(${at(i)}% + 12px)` }}>
          {name}
        </span>
      ))}
    </div>
  );
}

const TAKEN = 0.7;
/** The surer the app is, the more ground its call takes. */
const ground = (sure: number): number => 0.5 + (sure - 0.5) * 0.45;

/**
 * The picture the whole app is built on. The screen is split by the line: blue
 * is where the app says you will land, and the rest is yours to take.
 */
export function Stage({ picture, sure, verdict, mine, yours }: { picture: Picture; sure: number; verdict?: Verdict; mine: React.ReactNode; yours: React.ReactNode }) {
  const { claim } = picture;
  // Below the line is below: a claim to stay under it holds the bottom.
  const mineOnTop = claim.kind === 'option' || claim.side === 'over';
  const before = ground(sure);
  const share = verdict === undefined ? before : verdict === 'called_it' ? TAKEN : 1 - TAKEN;
  const look = verdict === 'you_beat_me' ? 'bg-you text-on-you [&_.bg-you]:bg-on-you' : verdict === 'i_was_wrong' ? 'bg-ink text-canvas' : '';
  const half = (isMineHalf: boolean): React.ReactNode => {
    const above = isMineHalf === mineOnTop;
    return (
      <section
        className={`gutter flex min-h-fit basis-0 gap-4 sm:gap-10 ${verdict ? 'take' : ''} ${isMineHalf ? 'bg-app text-on-app' : look}`}
        style={{ flexGrow: isMineHalf ? share : 1 - share, ['--from' as string]: isMineHalf ? before : 1 - before }}
      >
        <div className={`flex min-w-0 grow flex-col gap-4 py-6 sm:py-7 ${above ? 'justify-end' : 'justify-start'}`}>{isMineHalf ? mine : yours}</div>
        <Dots mine={isMineHalf} above={above} picture={picture} />
      </section>
    );
  };
  return (
    <div className="flex min-h-[540px] grow flex-col border-y border-edge">
      {half(mineOnTop)}
      {half(!mineOnTop)}
    </div>
  );
}
