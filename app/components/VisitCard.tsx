'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { dayOf } from '../../db/days.ts';
import type { Ask, CardState, Reveal, Settled } from '../../db/visits.ts';
import { formatNumber } from '../../engine/language.ts';
import { Button, readNumber } from './controls.tsx';
import { Picture } from './pictures.tsx';
import { heaviness, percent, Record as TrackRecord } from './Record.tsx';

type Phase = { kind: 'rest' } | { kind: 'ask'; index: number } | { kind: 'reveal'; index: number };

const resting = (state: CardState): Phase => (state.mode === 'ask' ? { kind: 'ask', index: 0 } : { kind: 'rest' });

function split(sentence: string): [string, string] {
  const end = sentence.indexOf('. ');
  return end < 0 ? [sentence, ''] : [sentence.slice(0, end + 1), sentence.slice(end + 2)];
}

async function post(url: string, body: unknown): Promise<{ status: number; data: unknown }> {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}

export function VisitCard({ initial }: { initial: CardState }) {
  const [state, setState] = useState(initial);
  const [phase, setPhase] = useState<Phase>(resting(initial));
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [reveals, setReveals] = useState<Reveal[]>([]);
  const [shown, setShown] = useState(0);
  const [text, setText] = useState('');
  const [doubt, setDoubt] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const daily = state.theory === null;
  const { visit, mode, calls } = state;
  const ask = phase.kind === 'ask' ? visit?.asks[phase.index] : undefined;
  const reveal = phase.kind === 'reveal' ? reveals[phase.index] : undefined;
  const call = calls[shown];

  const goTo = useCallback((next: Phase, saved: Record<string, number | null>, asks: Ask[] | undefined) => {
    setPhase(next);
    setDoubt(null);
    setProblem('');
    const before = next.kind === 'ask' && asks ? saved[asks[next.index].id] : undefined;
    setText(typeof before === 'number' ? formatNumber(before) : '');
  }, []);

  const arrive = useCallback(
    (next: CardState, phaseNow?: Phase) => {
      setState(next);
      setAnswers({});
      setShown(0);
      goTo(phaseNow ?? resting(next), {}, next.visit?.asks);
    },
    [goTo],
  );

  const send = async (given: Record<string, number | null>): Promise<void> => {
    setBusy(true);
    try {
      const { status, data } = await post('/api/visit', { theory: state.theory, at: visit!.at, answers: given });
      if (status === 400) return setProblem((data as { error: string }).error);
      if (status !== 200 && status !== 409) throw new Error(String(status));
      const settled = data as Settled;
      setReveals(settled.reveals);
      // While filling in missed days, go straight on to the next one.
      const more = mode === 'missing' && settled.state.mode === 'missing';
      arrive(settled.state, settled.reveals.length ? { kind: 'reveal', index: 0 } : more ? { kind: 'ask', index: 0 } : undefined);
      if (status === 409) setProblem('That was already answered somewhere else. This is where things stand now.');
    } catch {
      setProblem("That wasn't saved. Check that the app is still running, then try again.");
    } finally {
      setBusy(false);
    }
  };

  const give = (value: number | null): void => {
    if (!ask || phase.kind !== 'ask' || busy) return;
    const next = { ...answers, [ask.id]: value };
    setAnswers(next);
    if (phase.index + 1 < visit!.asks.length) goTo({ kind: 'ask', index: phase.index + 1 }, next, visit!.asks);
    else void send(next);
  };

  const confirmNumber = (): void => {
    const value = readNumber(text);
    if (value === null) return setProblem('Type a number, or press S to skip.');
    const [low, high] = ask!.expected ?? [-Infinity, Infinity];
    if ((value < low || value > high) && doubt !== value) {
      setProblem('');
      return setDoubt(value);
    }
    give(value);
  };

  const back = (): void => {
    if (phase.kind === 'ask' && phase.index > 0) goTo({ kind: 'ask', index: phase.index - 1 }, answers, visit!.asks);
  };

  const begin = (): void => {
    if (visit && !busy) goTo({ kind: 'ask', index: 0 }, answers, visit.asks);
  };

  const next = (): void => {
    if (phase.kind !== 'reveal') return;
    goTo(phase.index + 1 < reveals.length ? { kind: 'reveal', index: phase.index + 1 } : resting(state), {}, visit?.asks);
  };

  const skipDays = async (): Promise<void> => {
    setBusy(true);
    try {
      const { status, data } = await post('/api/missing', {});
      if (status !== 200) throw new Error(String(status));
      arrive(data as CardState);
    } catch {
      setProblem("That didn't work. Check that the app is still running, then try again.");
    } finally {
      setBusy(false);
    }
  };

  const onKey = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || busy) return;
    const target = event.target as HTMLElement;
    if (event.key === 'Enter' && target.closest('a, button')) return;
    const key = event.key.toLowerCase();
    const act = (what: () => void): void => {
      event.preventDefault();
      what();
    };
    if (ask) {
      if (key === 's') return act(() => give(null));
      if (key === 'escape' && mode !== 'ask') return act(() => goTo({ kind: 'rest' }, {}, undefined));
      if (key === 'backspace' && !text) return act(back);
      if (ask.type === 'number') return key === 'enter' ? act(confirmNumber) : undefined;
      if (ask.type === 'yes_no') return key === 'y' ? act(() => give(1)) : key === 'n' ? act(() => give(0)) : undefined;
      const option = Number(key) - 1;
      if (Number.isInteger(option) && option >= 0 && option < (ask.options?.length ?? 0)) act(() => give(option));
      return;
    }
    if (phase.kind === 'reveal') return key === 'enter' ? act(next) : undefined;
    if (key === 'enter' && visit) return act(begin);
    if (key === 's' && mode === 'missing') return act(() => void skipDays());
    if (calls.length > 1 && (key === 'arrowleft' || key === 'arrowright')) act(() => setShown((shown + (key === 'arrowright' ? 1 : calls.length - 1)) % calls.length));
  };
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent): void => latest.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  useEffect(() => {
    if (ask?.type === 'number') input.current?.focus();
  }, [ask]);

  // Left open overnight, the card moves on to the new day by itself, but never in the middle of an answer.
  useEffect(() => {
    if (!daily || phase.kind !== 'rest') return;
    const look = (): void => {
      if (!document.hidden && dayOf(new Date()) !== state.today) window.location.reload();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [daily, phase.kind, state.today]);

  const names = (
    <span>
      {state.names.map((t, i) => (
        <span key={t.id}>
          {i > 0 && ', '}
          <Link href={`/theory/${t.id}`} className="underline decoration-edge/60 underline-offset-4 hover:decoration-quiet">
            {t.name}
          </Link>
        </span>
      ))}
    </span>
  );
  const h1 = 'font-dial text-[34px] leading-[1.1] text-balance sm:text-[40px]';
  let head: [React.ReactNode, React.ReactNode];
  let body: React.ReactNode;
  let keys = '';

  if (ask && phase.kind === 'ask') {
    head = [visit!.title, `${phase.index + 1} of ${visit!.asks.length}`];
    keys = ask.type === 'number' ? 'Enter to confirm, S to skip.' : ask.type === 'yes_no' ? 'Press Y or N, or S to skip.' : `Press 1 to ${ask.options!.length}, or S to skip.`;
    body = (
      <>
        <h1 className={`${h1} mt-7`}>{ask.wording}</h1>
        {ask.type === 'number' ? (
          <div className="mt-8">
            <div className="flex items-baseline gap-3 rounded border border-edge bg-well px-4 py-3 focus-within:border-you">
              <input
                ref={input}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setDoubt(null);
                  setProblem('');
                }}
                inputMode="decimal"
                autoComplete="off"
                aria-label={ask.wording}
                className="w-full min-w-0 bg-transparent font-dial text-[72px] leading-none text-you tabular-nums outline-none"
              />
              {ask.unit && <span className="font-dial text-[24px] text-quiet">{ask.unit}</span>}
            </div>
            <p role="status" className="mt-3 min-h-6">
              {doubt !== null && `${formatNumber(doubt)}, really? That's far from anything so far. Press Enter again to keep it.`}
            </p>
            <Button kind="main" className="mt-2" disabled={busy} onClick={confirmNumber}>
              {doubt !== null ? 'Yes, keep it' : 'Confirm'}
            </Button>
          </div>
        ) : (
          <div className={`mt-8 grid gap-3 ${ask.type === 'yes_no' || ask.options!.length > 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {(ask.type === 'yes_no' ? [['Yes', 1] as const, ['No', 0] as const] : ask.options!.map((o, i) => [o, i] as const)).map(([name, value]) => (
              <Button key={name} disabled={busy} onClick={() => give(value)} className={`py-5 font-dial text-[26px] leading-tight break-words ${answers[ask.id] === value ? 'border-you' : ''}`}>
                {name}
              </Button>
            ))}
          </div>
        )}
        <div className="mt-6 flex gap-5">
          {phase.index > 0 && (
            <Button kind="quiet" onClick={back}>
              Back
            </Button>
          )}
          <Button kind="quiet" onClick={() => give(null)}>
            Skip
          </Button>
        </div>
      </>
    );
  } else if (reveal) {
    const [headline, detail] = split(reveal.sentence);
    head = [reveal.name, reveals.length > 1 ? `${(phase as { index: number }).index + 1} of ${reveals.length}` : ''];
    keys = 'Press Enter to go on.';
    body = (
      <div key={(phase as { index: number }).index}>
        <div aria-live="polite" className={`mt-7 ${reveal.call ? 'appear' : ''}`}>
          <h1 className={h1} style={{ fontWeight: reveal.call ? heaviness(reveal.call.sure) : 500 }}>
            {headline}
          </h1>
          <p className="mt-3">{detail}</p>
        </div>
        {reveal.call && <Picture claim={reveal.call.claim} options={reveal.options} range={reveal.range} result={reveal.result} />}
        {reveal.call?.reason && <p className="mt-4 text-quiet">{reveal.call.reason}</p>}
        {/* The next entry has no call to show the record with until its clues are in. */}
        {!daily && reveal.call && <TrackRecord record={reveal.call.record} />}
        <Button kind="main" className="mt-6" onClick={next}>
          Go on
        </Button>
      </div>
    );
  } else if (mode === 'missing') {
    const { missing } = state;
    head = [names, ''];
    keys = 'Press Enter to fill them in, or S to skip them.';
    body = (
      <>
        <h1 className={`${h1} mt-7`}>{missing.length === 1 ? 'One day is missing.' : `${missing.length} days are missing.`}</h1>
        <p className="mt-3">{missing.length === 1 ? missing[0] : `${missing[0]} to ${missing.at(-1)}`}.</p>
        <p className="mt-1 text-quiet">Filling in helps me learn, but it won't count for or against me, because I made no call.</p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Button kind="main" disabled={busy} onClick={begin}>
            Fill in {visit!.title.split(' ')[0]}
          </Button>
          <Button disabled={busy} onClick={() => void skipDays()}>
            {missing.length === 1 ? 'Skip it' : 'Skip them all'}
          </Button>
        </div>
      </>
    );
  } else {
    const ready = daily ? 'My day is done' : 'It happened';
    head = call
      ? [
          <Link key="name" href={`/theory/${call.theory}`} className="underline decoration-edge/60 underline-offset-4 hover:decoration-quiet">
            {call.name}
          </Link>,
          `${percent(call.sure)} sure`,
        ]
      : [names, ''];
    keys = [visit && (mode === 'first' ? 'Press Enter to answer.' : mode === 'clues' ? 'Press Enter to give the clues.' : daily ? 'Press Enter when your day is done.' : 'Press Enter when you know how it went.'), calls.length > 1 && 'Press ← or → for the other calls.'].filter(Boolean).join(' ');
    body = (
      <>
        <div key={shown} className="mt-7">
          <h1 className={h1} style={{ fontWeight: call ? heaviness(call.sure) : 500 }}>
            {call ? call.sentence : mode === 'done' ? 'No call for tomorrow.' : mode === 'clues' ? 'Ready for the next one?' : daily ? 'No call for today.' : 'No call yet.'}
          </h1>
          {!call && <p className="mt-3">{mode === 'clues' ? "Give me the clues, and I'll call it before you tell me how it went." : mode === 'done' ? 'I need at least one result first.' : daily ? "Answer when your day is done, and I'll call tomorrow." : "Tell me how one went, and I'll call the next."}</p>}
          {call && <Picture claim={call.claim} options={call.options} range={call.range} />}
          {call?.reason && <p className="mt-4 text-quiet">{call.reason}</p>}
        </div>
        {(daily || calls.length > 1) && call && (
          <p className="mt-5 border-t border-edge/40 pt-4 text-[15px]">
            {daily && `For ${state.about}. `}
            {calls.length > 1 && (
              <span className="text-quiet">
                Call {shown + 1} of {calls.length}.{' '}
                <Button kind="quiet" onClick={() => setShown((shown + 1) % calls.length)}>
                  Next call
                </Button>
              </span>
            )}
          </p>
        )}
        {call && <TrackRecord record={call.record} />}
        {visit ? (
          <div className="mt-7">
            {mode === 'first' && <p className="mb-3">{state.names.at(-1)!.name} is new. Answer for today to get its first call.</p>}
            <Button kind="main" onClick={begin}>
              {mode === 'first' ? 'Answer for today' : mode === 'clues' ? 'Give the clues' : ready}
            </Button>
          </div>
        ) : (
          <p className="mt-6">Done for today.</p>
        )}
      </>
    );
  }

  return (
    <div className="w-full max-w-[560px]">
      <section className="rounded-lg border border-edge/50 bg-card px-6 py-7 sm:px-10 sm:py-9">
        <header className="flex justify-between gap-4 font-dial text-[15px] text-quiet">
          <span className="min-w-0 break-words">{head[0]}</span>
          <span className="shrink-0 tabular-nums">{head[1]}</span>
        </header>
        {body}
      </section>
      <p role="status" className="mt-4 min-h-6 text-center text-[15px] text-quiet">
        {problem || keys}
      </p>
    </div>
  );
}
