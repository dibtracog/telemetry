'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type PointerEvent } from 'react';
import type { TargetEntry, TargetPage, When } from '../../db/insights.ts';
import type { Day, Paint } from '../../db/picture.ts';
import type { Ask } from '../../db/visits.ts';
import { withUnit, type Verdict } from '../../engine/language.ts';
import { MIN_CALLS } from '../../engine/settings.ts';
import { Question } from './Answer.tsx';
import { post } from './controls.tsx';
import { useGo } from './Curtain.tsx';
import { Back, Line, Round, Scene, Spoken, Tap, useStage, Words } from './scene/Scene.tsx';
import { useHint } from './scene/hints.ts';
import { isTaken, useKeys } from './scene/motion.ts';
import { BLACK, clamp, inkOf, rangeOf, WHITE } from './scene/shapes.ts';
import { callWords, percent, plural, withItsUnit } from './words.ts';

type Props = { page: TargetPage; days: Day[]; asks: Ask[]; paint: Record<number, Paint> };

const HOW: Record<Verdict, string> = { called_it: 'Called it.', you_beat_me: 'You beat me.', i_was_wrong: 'I was wrong.' };

/** The one thing worth saying about this day. The latest day speaks for all of them, and an ordinary one says nothing. */
function noticed({ summary, entries, shifts }: TargetPage, entry: TargetEntry | undefined, latest: boolean): string {
  if (entry) {
    if (summary.stage === 'tracking' && entries.find((e) => e.value === summary.best) === entry) return 'Your best so far.';
    if (entry.call && summary.surprises.some((s) => s.turn === entry.turn)) return `This one surprised me. I was ${percent(entry.call.sure)} sure.`;
    const shift = shifts.find((s) => s.from === entry.title);
    if (shift) return `Something changed around here. ${shift.sentence}`;
  }
  return latest ? summary.recent : '';
}

/** One day's answers as bubbles. Tap one to put it right. */
function Answers({ day, asks, paint, onPick, onBack }: { day: Day; asks: Ask[]; paint: Props['paint']; onPick: (ask: Ask) => void; onBack: () => void }) {
  const { W, H } = useStage();
  useKeys((event) => {
    if (event.repeat || isTaken(event)) return;
    if (event.key === 'Escape' || event.key === 'Backspace') onBack();
    else if (/^[1-9]$/.test(event.key) && asks[Number(event.key) - 1]) onPick(asks[Number(event.key) - 1]);
    else return;
    event.preventDefault();
  });
  const columns = asks.length <= 4 ? asks.length : Math.ceil(asks.length / 2);
  const rows = Math.ceil(asks.length / columns);
  const r = Math.min(rows > 1 ? 142 : 190, (W - 160) / columns / 2 - 18);
  return (
    <>
      <Back onTap={onBack} />
      <Words x={W / 2} y={H * 0.17} size={84} width={W - 260} anchor="middle">
        {day.title}
      </Words>
      {asks.map((a, i) => {
        const row = Math.floor(i / columns);
        const of = Math.min(columns, asks.length - row * columns);
        const x = W / 2 + ((i % columns) - (of - 1) / 2) * (2 * r + 34);
        const y = H * 0.565 + (row - (rows - 1) / 2) * (2 * r + 24);
        const value = day.answers[a.id];
        const colour = inkOf(paint[a.id].colour);
        const has = value !== undefined;
        return (
          <Tap key={a.id} label={`${a.name}: ${has ? withItsUnit(a, value) : 'skipped'}. Change it`} onTap={() => onPick(a)}>
            <circle cx={x} cy={y} r={r} fill={has ? colour : BLACK} stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray={has ? undefined : '0 14'} />
            <Words x={x} y={y - r * 0.2} size={r * 0.27} width={r * 1.6} lines={2} thin anchor="middle" fill={has ? BLACK : colour}>
              {a.name}
            </Words>
            <Words x={x} y={y + r * 0.38} size={r * 0.42} width={r * 1.65} anchor="middle" fill={has ? BLACK : colour}>
              {has ? withItsUnit(a, value) : 'skipped'}
            </Words>
          </Tap>
        );
      })}
    </>
  );
}

function Fixing({ theory, day, ask, paint, onDone, onBack }: { theory: number; day: Day; ask: Ask; paint: Paint; onDone: () => void; onBack: () => void }) {
  const { W, H } = useStage();
  const [problem, setProblem] = useState('');
  useKeys((event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onBack();
  });
  const save = async (value: number): Promise<void> => {
    if (value === day.answers[ask.id]) return onBack();
    const sent = await post('/api/theories', { change: 'correct', theory, turn: day.turn, question: ask.id, value });
    if (sent.ok) onDone();
    else setProblem(sent.problem);
  };
  return (
    <>
      <Question key={problem} ask={ask} paint={paint} before={day.answers[ask.id] ?? null} title={day.title.split(' ')[0]} onGive={(v) => void save(v)} onBack={onBack} />
      <Back onTap={onBack} />
      <Words x={W / 2} y={80} size={40} anchor="middle" thin>
        {day.title}
      </Words>
      {problem && <Line y={H - 88}>{problem}</Line>}
    </>
  );
}

function Dots({ page, days, asks, paint }: Props) {
  const { W, H, small, at } = useStage();
  const go = useGo();
  const router = useRouter();
  const { question: q, entries, record } = page;
  const [picked, setPicked] = useState(days.length - 1);
  const [fixing, setFixing] = useState<'day' | number | null>(null);
  const pulling = useRef(false);
  const back = (): void => go(`/theory/${page.theory.id}`);

  const entryOf = new Map(entries.map((e) => [e.turn, e]));
  const number = q.type === 'number';
  const options = number ? [] : q.type === 'yes_no' ? ['no', 'yes'] : q.options!;
  const left = number ? 84 : 250;
  const right = W - 84;
  // As many days as fit, with room to see each one. Older ones slide in.
  const room = Math.max(2, Math.floor((right - left) / 21) + 1);
  const shown = Math.min(days.length, room);
  const [first, setFirst] = useState(Math.max(0, days.length - shown));
  const from = clamp(first, 0, Math.max(0, days.length - shown));
  const gap = shown > 1 ? Math.min(74, (right - left) / (shown - 1)) : 0;
  const x = (i: number): number => right - (Math.min(days.length, from + shown) - 1 - i) * gap;
  const all = number ? entries.flatMap((e) => [e.value, ...(e.call?.claim.kind === 'number' ? [e.call.claim.line] : [])]) : [];
  const [low, high] = number ? rangeOf(all) : [0, 1];
  const [top, bottom] = [H * 0.3, H * 0.76];
  const y = (value: number): number => bottom - (number ? (high === low ? 0.5 : clamp((value - low) / (high - low), 0, 1)) : options.length > 1 ? value / (options.length - 1) : 0.5) * (bottom - top);
  const r = clamp(gap * 0.36, 7, 15);

  const [hint, known] = useHint([{ key: 'drag', text: 'Drag across the days', when: days.length > 2 }]);
  const pick = (i: number): void => {
    if (i !== picked) known('drag');
    const next = clamp(i, 0, days.length - 1);
    setPicked(next);
    if (next < from) setFirst(next);
    else if (next >= from + shown) setFirst(next - shown + 1);
  };
  const near = (event: PointerEvent): void => pick(clamp(Math.round(from + shown - 1 - (right - at(event)[0]) / Math.max(1, gap)), from, from + shown - 1));
  useKeys((event) => {
    if (fixing !== null) return;
    if (event.key === 'ArrowLeft') pick(picked - (event.shiftKey ? 7 : 1));
    else if (event.key === 'ArrowRight') pick(picked + (event.shiftKey ? 7 : 1));
    else if (event.key === 'Home' && !event.shiftKey) pick(0);
    else if (event.key === 'End') pick(days.length - 1);
    else if ((event.key === 'Escape' || event.key === 'Backspace') && !event.repeat) back();
    else if (event.key === 'Enter' && !event.repeat && !isTaken(event) && days.length) setFixing('day');
    else return;
    event.preventDefault();
  });

  const day = days[Math.min(picked, days.length - 1)];
  if (!day)
    return (
      <>
        <Back onTap={back} />
        <Words x={120} y={80} size={40}>
          {q.name}
        </Words>
        <Words x={W / 2} y={H / 2} size={110} anchor="middle" width={W - 200}>
          No days yet
        </Words>
      </>
    );
  if (fixing === 'day') return <Answers day={day} asks={asks} paint={paint} onPick={(a) => setFixing(a.id)} onBack={() => setFixing(null)} />;
  const fix = asks.find((a) => a.id === fixing);
  if (fix)
    return (
      <Fixing
        theory={page.theory.id}
        day={day}
        ask={fix}
        paint={paint[fix.id]}
        onBack={() => setFixing('day')}
        onDone={() => {
          setFixing('day');
          router.refresh();
        }}
      />
    );

  const entry = entryOf.get(day.turn);
  const value = day.answers[q.id];
  const said = entry?.call ? `I said ${callWords(entry.call.claim, options)}` : value === undefined ? '' : 'no call';
  const verdict = entry?.call ? HOW[entry.call.verdict] : '';
  const notice = noticed(page, entry, picked >= days.length - 1);
  const spoken = `${day.title}: ${value === undefined ? 'skipped' : withItsUnit(q, value)}. ${entry?.call ? `${said}, ${percent(entry.call.sure)} sure, and that was ${entry.call.hit ? 'right' : 'wrong'}.` : 'I made no call.'}${notice ? ` ${notice}` : ''}`;
  return (
    <>
      <Back onTap={back} />
      <Words x={120} y={80} size={40} width={W * 0.4}>
        {q.name}
      </Words>
      {notice && (
        <g key={notice} className="appear">
          <Words x={120} y={142} size={34} width={W * 0.38} lines={2} thin fill="#a6a6a6">
            {notice}
          </Words>
        </g>
      )}
      <Words x={W - 56} y={132} size={104} anchor="end" width={W * 0.48}>
        {value === undefined ? 'skipped' : withItsUnit(q, value)}
      </Words>
      <Words x={W - 56} y={186} size={40} thin anchor="end" width={W * 0.5}>
        {`${day.title}${said ? `, ${said}` : ''}${verdict ? `. ${verdict}` : ''}`}
      </Words>

      {options.map((o, i) => (
        <Words key={o} x={56} y={y(i) + small * 0.36} size={34} width={left - 100} thin fill="#a6a6a6">
          {o}
        </Words>
      ))}
      <g
        role="slider"
        tabIndex={0}
        aria-label="Every day so far. Use the arrow keys to look at each one."
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={picked + 1}
        aria-valuetext={spoken}
        className="grab"
        onPointerDown={(event) => {
          pulling.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          near(event);
        }}
        onPointerMove={(event) => pulling.current && near(event)}
        onPointerUp={() => (pulling.current = false)}
        onPointerCancel={() => (pulling.current = false)}
      >
        <rect x={left - 40} y={top - 60} width={right - left + 80} height={bottom - top + 110} fill="transparent" />
        {days.slice(from, from + shown).map((d, k) => {
          const i = from + k;
          const e = entryOf.get(d.turn);
          const on = i === picked;
          const claim = e?.call?.claim;
          const mark = on ? WHITE : '#6b6b6b';
          const half = Math.max(8, Math.min(22, gap * 0.42));
          const cy = e ? y(e.value) : bottom + 34;
          return (
            <g key={d.turn}>
              {claim?.kind === 'number' && <path d={`M${x(i) - half} ${y(claim.line)}H${x(i) + half}M${x(i)} ${y(claim.line)}V${y(claim.line) + (claim.side === 'under' ? 16 : -16)}`} stroke={mark} strokeWidth={on ? 7 : 4} strokeLinecap="round" />}
              {claim?.kind === 'option' && <line x1={x(i) - half} x2={x(i) + half} y1={y(claim.option)} y2={y(claim.option)} stroke={mark} strokeWidth={on ? 9 : 6} strokeLinecap="round" />}
              {/* Far outside the picture: the dot waits at the edge, and an arrow says it goes on. */}
              {e && number && (e.value > high || e.value < low) && <path d={e.value > high ? `M${x(i) - 9} ${cy - r * 1.6 - 9}l9 -10l9 10` : `M${x(i) - 9} ${cy + r * 1.6 + 9}l9 10l9 -10`} fill="none" stroke={WHITE} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />}
              {e ? <circle cx={x(i)} cy={cy} r={on ? r * 1.6 : r} fill={e.call && !e.call.hit ? BLACK : WHITE} stroke={WHITE} strokeWidth={on ? 6 : clamp(r * 0.32, 2.5, 4)} /> : <circle cx={x(i)} cy={cy} r={on ? 9 : 4} fill={on ? WHITE : '#6b6b6b'} />}
            </g>
          );
        })}
      </g>
      {from > 0 && (
        <Words x={56} y={H * 0.255} size={30} thin fill="#a6a6a6">
          {`← ${from} earlier`}
        </Words>
      )}

      {hint && (
        <Words x={W / 2} y={H * 0.255} size={32} anchor="middle" thin fill="#a6a6a6" className="appear">
          {hint.text}
        </Words>
      )}

      {record.calls > 0 && (
        <>
          <Words x={56} y={H - 74} size={60}>{`${record.hits} of ${record.calls}`}</Words>
          <Words x={56} y={H - 30} size={32} thin>
            {`called right. Your usual alone: ${record.usualHits}`}
          </Words>
        </>
      )}
      <Tap label="Why? In words" onTap={() => document.getElementById('words')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
        <rect x={W / 2 + 60} y={H - 124} width={150} height={100} fill="transparent" />
        <Words x={W / 2 + 120} y={H - 74} size={40} anchor="middle">
          Why
        </Words>
        <path d={`M${W / 2 + 104} ${H - 50}L${W / 2 + 120} ${H - 34}L${W / 2 + 136} ${H - 50}`} fill="none" stroke={WHITE} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      </Tap>
      <Round x={W - 82} y={H - 88} r={44} sign="pencil" solid={false} thick={6} label={`Change ${day.title}`} onTap={() => setFixing('day')} />
      <Spoken live>{spoken}</Spoken>
    </>
  );
}

const METHODS = { usual: ['Your usual', 'where you normally land'], patterns: ['Patterns', 'what tends to follow your last few results'], links: ['Links', 'what your clues say'] } as const;
const WHEN: Record<When, string> = { next: 'Used in my calls.', same: 'Same day only, so not used in my calls.', entry: 'Used in my calls.' };

/** The whole reasoning in words, for anyone who scrolls down. */
function InWords({ page }: { page: TargetPage }) {
  const { votes, found, shifts, record, entries, summary, question: q } = page;
  const options = q.type === 'yes_no' ? ['no', 'yes'] : q.options;
  const H2 = 'text-[40px] font-bold tracking-tight';
  return (
    <div id="words" className="bg-black text-white">
      <div className="mx-auto max-w-[1100px] space-y-20 px-8 py-24 text-[22px]">
        {summary.stage !== 'empty' && (
          <section>
            <h2 className={H2}>What stands out</h2>
            <p className="mt-4 max-w-[46ch]">
              {summary.recent} {summary.stage === 'early' && <span className="text-soft">{`I'm still learning. ${plural(summary.count, 'result')} so far.`}</span>}
            </p>
            {summary.stage === 'tracking' && summary.best !== undefined && <p className="mt-4">{`Your best so far is ${withUnit(summary.best, q.unit)}.`}</p>}
            {summary.surprises.length > 0 && (
              <>
                <p className="mt-10">{summary.surprises.length === 1 ? 'The last day that surprised me:' : 'The last days that surprised me:'}</p>
                <ul className="mt-4 space-y-4">
                  {summary.surprises.map((s) => (
                    <li key={s.turn}>
                      {`${s.title}: ${withItsUnit(q, s.value)}.`} <span className="text-soft">{`I said ${callWords(s.call!.claim, options)}, ${percent(s.call!.sure)} sure.`}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
        {record.calls > 0 && (
          <section>
            <h2 className={H2}>Am I any good?</h2>
            <p className="mt-4 max-w-[46ch]">
              {`I called ${record.hits} of ${record.calls} right. Always guessing your usual would have got ${record.usualHits}. ${record.verdict === 'edge' ? 'So I know something about you.' : record.verdict === 'no_edge' ? "So far I'm no better than that." : record.calls < MIN_CALLS ? "It's too early to say which is better." : 'The gap is still too small to trust.'}`}
            </p>
          </section>
        )}
        {votes && (
          <section>
            <h2 className={H2}>How I got to my latest call</h2>
            <p className="mt-4">{`${votes.sentence} ${percent(votes.sure)} sure.`}</p>
            <p className="mt-2 max-w-[56ch] text-soft">Three methods vote. The ones that were closest lately get more say. Then I check myself against my track record.</p>
            <dl className="mt-10 space-y-8">
              {votes.methods.map((m) => (
                <div key={m.name} className="grid items-center gap-x-10 gap-y-3 md:grid-cols-[320px_minmax(0,1fr)_170px]">
                  <dt>
                    <strong>{METHODS[m.name][0]}</strong>
                    <span className="block text-[18px] text-soft">{METHODS[m.name][1]}</span>
                  </dt>
                  <dd className="flex items-center gap-4">
                    <span className="h-6 rounded-full bg-white" style={{ width: `${m.p * 78}%`, opacity: m.weight < 0.005 ? 0.25 : 1 }} />
                    <span className="tabular-nums">{percent(m.p)}</span>
                  </dd>
                  <dd className="text-[18px] text-soft">{m.weight < 0.005 ? 'no say' : `${percent(m.weight)} of the say`}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {found.length > 0 && (
          <section>
            <h2 className={H2}>What it is linked to</h2>
            <ul className="mt-4 space-y-4">
              {found.map((f) => (
                <li key={f.when + f.sentence}>
                  {f.sentence} <span className="text-soft">{WHEN[f.when]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {shifts.length > 0 && (
          <section>
            <h2 className={H2}>How you changed</h2>
            <ul className="mt-4 space-y-4">
              {shifts.map((s) => (
                <li key={s.from + s.sentence}>
                  {s.sentence} <span className="text-soft">{`Around ${s.from}.`}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!votes && !found.length && !entries.length && <p>Nothing to explain yet. It starts after your first answers.</p>}
        <button type="button" className="pill line" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          Back up
        </button>
      </div>
    </div>
  );
}

/** Every day so far for one result, and how the calls did. */
export function Days(props: Props) {
  return (
    <Scene inside label={`${props.page.question.name}, every day so far`} below={<InWords page={props.page} />}>
      <Dots {...props} />
    </Scene>
  );
}
