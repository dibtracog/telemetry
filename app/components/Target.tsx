'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { TargetEntry, TargetPage, When } from '../../db/insights.ts';
import type { Ask } from '../../db/visits.ts';
import { formatNumber, withUnit } from '../../engine/language.ts';
import type { Claim } from '../../engine/types.ts';
import { Button } from './controls.tsx';
import { Correct, shownValue } from './Correct.tsx';
import { percent, Record } from './Record.tsx';

const H2 = 'loud text-[30px] sm:text-[38px]';
const HEIGHT = 340;
/** Room above and below, so dots at the edges aren't cut off. */
const ROOM = 20;
const METHODS = { usual: ['Your usual', 'where you normally land'], patterns: ['Patterns', 'what tends to follow your last few results'], links: ['Links', 'what your clues say'] } as const;
const WHEN: Record<When, string> = { next: 'Used in my calls.', same: 'Same day only, so not used in my calls.', entry: 'Used in my calls.' };

function claimWords(claim: Claim, q: Ask): string {
  if (claim.kind === 'option') return shownValue(q, claim.option);
  const n = withUnit(claim.line, q.unit);
  return claim.side === 'under' ? `under ${n}` : `${n} or more`;
}

function outcome(entry: TargetEntry): string {
  if (!entry.call) return 'I made no call.';
  return { called_it: 'I called it.', you_beat_me: 'You beat me.', i_was_wrong: 'I was wrong.' }[entry.call.verdict];
}

/** Every result against the line it had to beat. */
function History({ page }: { page: TargetPage }) {
  const { question: q, entries } = page;
  const [picked, setPicked] = useState(entries.length - 1);
  const [editing, setEditing] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const entry = entries[Math.min(picked, entries.length - 1)];
  const number = q.type === 'number';
  const options = number ? [] : q.type === 'yes_no' ? ['no', 'yes'] : q.options!;
  const all = number ? entries.flatMap((e) => [e.value, ...(e.call?.claim.kind === 'number' ? [e.call.claim.line] : [])]) : [];
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const y = (value: number): number => {
    const share = number ? (high === low ? 0.5 : (value - low) / (high - low)) : (value + 0.5) / options.length;
    return HEIGHT - ROOM - share * (HEIGHT - 2 * ROOM);
  };
  const move = (step: number): void => {
    setEditing(false);
    setPicked(Math.min(entries.length - 1, Math.max(0, picked + step)));
  };

  useEffect(() => {
    scroller.current!.scrollLeft = scroller.current!.scrollWidth;
  }, []);

  return (
    <section>
      <div className="flex border-y border-edge">
        <div ref={scroller} className="min-w-0 grow overflow-x-auto">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Your results. Use the arrow keys to look at each one."
            aria-valuemin={1}
            aria-valuemax={entries.length}
            aria-valuenow={picked + 1}
            aria-valuetext={`${entry.title}: ${shownValue(q, entry.value)}. ${outcome(entry)}`}
            className="flex min-w-full"
            style={{ height: HEIGHT }}
            onKeyDown={(event) => {
              const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
              if (!step) return;
              event.preventDefault();
              move(step);
            }}
          >
            {entries.map((e, i) => {
              const { call } = e;
              return (
                <div
                  key={e.turn}
                  onClick={() => {
                    setPicked(i);
                    setEditing(false);
                  }}
                  className={`relative h-full max-w-24 min-w-4 flex-1 cursor-pointer ${i === picked ? 'bg-well' : 'hover:bg-well/60'}`}
                >
                  {call?.claim.kind === 'number' && (
                    <span className="absolute inset-x-px h-7 bg-app/25" style={call.claim.side === 'under' ? { top: y(call.claim.line), borderTop: '3px solid var(--app)' } : { top: y(call.claim.line) - 28, borderBottom: '3px solid var(--app)' }} />
                  )}
                  {call?.claim.kind === 'option' && <span className="absolute inset-x-px -translate-y-1/2 bg-app" style={{ top: y(call.claim.option), height: Math.min(56, (HEIGHT / options.length) * 0.6) }} />}
                  <span className={`absolute left-1/2 size-3 -translate-1/2 rounded-full outline-2 outline-canvas ${call && !call.hit ? 'border-[3px] border-you bg-canvas' : 'bg-you'}`} style={{ top: y(e.value) }} />
                </div>
              );
            })}
          </div>
        </div>
        <div aria-hidden="true" className="relative w-14 shrink-0 text-right text-[13px] text-quiet tabular-nums" style={{ height: HEIGHT }}>
          {(number ? [...new Set([low, high])].map((v) => [v, formatNumber(v)] as const) : options.map((o, i) => [i, o] as const)).map(([v, name]) => (
            <span key={v} className="absolute right-0 max-w-full -translate-y-1/2 truncate" style={{ top: y(v) }}>
              {name}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-[15px] text-quiet">{entries.some((e) => e.call) ? 'Dots are you, and blue is where I said you would land. A hollow dot is a call I got wrong.' : 'Dots are you. My calls join in from the next one.'}</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[18px]">
        <p>
          <strong className="font-semibold">{entry.title}:</strong> <span className="text-you-ink">{q.type === 'number' ? withUnit(entry.value, q.unit) : shownValue(q, entry.value)}</span>. {entry.call && `I said ${claimWords(entry.call.claim, q)}, ${percent(entry.call.sure)} sure. `}
          {outcome(entry)}
        </p>
        <Button kind="quiet" onClick={() => setEditing(true)}>
          Correct it
        </Button>
      </div>
      {editing && (
        <div className="mt-4">
          <Correct key={entry.turn} theory={page.theory.id} turn={entry.turn} q={q} title={entry.title} value={entry.value} onDone={() => setEditing(false)} />
        </div>
      )}
    </section>
  );
}

/** One target up close: every result, how the call was reached, and what changed. */
export function Target({ page }: { page: TargetPage }) {
  const router = useRouter();
  const { question: q, votes, found, shifts, record, entries } = page;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') router.push(`/theory/${page.theory.id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page.theory.id, router]);

  return (
    <div className="gutter mx-auto w-full max-w-[1240px] space-y-14 pt-6 pb-16">
      <div>
        <Link prefetch={false} href={`/theory/${page.theory.id}`} className="inline-flex min-h-11 items-center text-[15px] text-quiet underline underline-offset-4 hover:text-ink">
          Back to the map
        </Link>
        <h1 className="loud mt-1 text-[clamp(40px,6vw,84px)]">{q.name}</h1>
        <div className="mt-3">{record.calls ? <Record record={record} /> : <p className="text-quiet">{entries.length ? 'No judged calls yet.' : 'No results yet.'}</p>}</div>
      </div>
      {entries.length > 0 && <History page={page} />}

      {votes && (
        <section>
          <h2 className={H2}>How I got to my latest call</h2>
          <p className="mt-2 text-[18px]">
            {votes.sentence} <span className="text-quiet">{percent(votes.sure)} sure.</span>
          </p>
          <p className="mt-1 max-w-[62ch] text-quiet">Three methods vote. The ones that were closest lately get more say, and then I check myself against my track record.</p>
          <dl className="mt-5 max-w-[860px]">
            {votes.methods.map((m) => (
              <div key={m.name} className="grid items-center gap-x-6 gap-y-1 border-t border-edge py-3 sm:grid-cols-[250px_minmax(0,1fr)_110px]">
                <dt className="leading-snug">
                  <strong className="font-semibold">{METHODS[m.name][0]}</strong>
                  <span className="block text-[14px] text-quiet">{METHODS[m.name][1]}</span>
                </dt>
                <dd className="flex items-center gap-3">
                  <span className="h-7 bg-app" style={{ width: `${m.p * 78}%`, opacity: m.weight < 0.005 ? 0.25 : 1 }} />
                  <span className="font-dial text-[19px] font-bold tabular-nums">{percent(m.p)}</span>
                </dd>
                <dd className="text-[15px] text-quiet tabular-nums">{m.weight < 0.005 ? 'no say' : `${percent(m.weight)} of the say`}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {found.length > 0 && (
        <section>
          <h2 className={H2}>What it's linked to</h2>
          <ul className="mt-3 space-y-3">
            {found.map((f) => (
              <li key={f.sentence} className="text-[18px]">
                {f.sentence} <span className="text-[15px] text-quiet">{WHEN[f.when]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shifts.length > 0 && (
        <section>
          <h2 className={H2}>How you changed</h2>
          <ul className="mt-3 space-y-3">
            {shifts.map((s) => (
              <li key={s.from + s.sentence} className="text-[18px]">
                {s.sentence} <span className="text-[15px] text-quiet">Around {s.from}.</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
