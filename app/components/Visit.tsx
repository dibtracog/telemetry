'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { dayOf } from '../../db/days.ts';
import type { Ask, CardState, Reveal, Settled } from '../../db/visits.ts';
import { formatNumber } from '../../engine/language.ts';
import { Button, post, readNumber } from './controls.tsx';
import { percent, Record as TrackRecord } from './Record.tsx';
import { Stage } from './Stage.tsx';

type Phase = { kind: 'rest' } | { kind: 'ask'; index: number } | { kind: 'reveal'; index: number };

const resting = (state: CardState): Phase => (state.mode === 'ask' ? { kind: 'ask', index: 0 } : { kind: 'rest' });

function split(sentence: string): [string, string] {
  const end = sentence.indexOf('. ');
  return end < 0 ? [sentence, ''] : [sentence.slice(0, end + 1), sentence.slice(end + 2)];
}

/** Before there is a call: the same two grounds, without a line to beat. */
function Ground({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[460px] grow flex-col border-y border-edge">
      <section className="gutter flex min-h-fit grow-3 basis-0 flex-col justify-end gap-4 bg-app py-8 text-on-app">
        <h1 className="loud text-[clamp(44px,8vw,112px)]">{title}</h1>
        <div className="max-w-[56ch] text-[18px]">{children}</div>
      </section>
      <section className="gutter flex min-h-fit grow-2 basis-0 flex-col items-start gap-4 py-8">{action}</section>
    </div>
  );
}

export function Visit({ initial }: { initial: CardState }) {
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
    const { ok, status, data, problem: wrong } = await post('/api/visit', { theory: state.theory, at: visit!.at, answers: given });
    setBusy(false);
    if (!ok && status !== 409) return setProblem(status === 400 ? wrong : "That wasn't saved. Check that the app is still running, then try again.");
    const settled = data as Settled;
    setReveals(settled.reveals);
    // While filling in missed days, go straight on to the next one.
    const more = mode === 'missing' && settled.state.mode === 'missing';
    arrive(settled.state, settled.reveals.length ? { kind: 'reveal', index: 0 } : more ? { kind: 'ask', index: 0 } : undefined);
    if (status === 409) setProblem('That was already answered somewhere else. This is where things stand now.');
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
    const { ok, data, problem: wrong } = await post('/api/missing', {});
    setBusy(false);
    if (ok) arrive(data as CardState);
    else setProblem(wrong);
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

  const loud = 'loud text-[clamp(38px,min(7vw,11.5vh),100px)]';
  const each = (index: number, of: number): string => (of > 1 ? `${index + 1} of ${of}` : '');
  let strip: [React.ReactNode, React.ReactNode] = [visit?.title ?? state.about, ''];
  let body: React.ReactNode;
  let keys = '';

  if (ask && phase.kind === 'ask') {
    strip = [visit!.title, each(phase.index, visit!.asks.length)];
    keys = ask.type === 'number' ? 'Enter to confirm, S to skip' : ask.type === 'yes_no' ? 'Y or N, S to skip' : `1 to ${ask.options!.length}, S to skip`;
    const more = (
      <div className="flex gap-6">
        {phase.index > 0 && (
          <Button kind="quiet" onClick={back}>
            Back
          </Button>
        )}
        <Button kind="quiet" onClick={() => give(null)}>
          Skip
        </Button>
      </div>
    );
    const choices = ask.type === 'yes_no' ? [['Yes', 1] as const, ['No', 0] as const] : (ask.options ?? []).map((o, i) => [o, i] as const);
    body = (
      <div key={ask.id} className="flex min-h-[460px] grow flex-col border-t border-edge">
        <div className={`gutter flex flex-col justify-end gap-4 py-8 ${ask.type === 'number' ? 'min-h-[28vh]' : 'min-h-[30vh] grow'}`}>
          <h1 className={loud}>{ask.wording}</h1>
          {ask.type !== 'number' && more}
        </div>
        {ask.type === 'number' ? (
          <div className="gutter flex grow flex-col items-start gap-4 pb-8">
            <div className="flex w-full items-baseline gap-4 border-b-[6px] border-you">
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
                className="loud w-full min-w-0 bg-transparent text-[clamp(88px,min(16vw,24vh),200px)] leading-none text-you-ink tabular-nums outline-none"
              />
              {ask.unit && <span className="loud text-[clamp(24px,4vw,48px)]">{ask.unit}</span>}
            </div>
            <p role="status" className="min-h-6 text-[18px]">
              {doubt !== null && `${formatNumber(doubt)}, really? That's far from anything so far. Press Enter again to keep it.`}
            </p>
            <div className="flex flex-wrap items-center gap-6">
              <Button kind="main" disabled={busy} onClick={confirmNumber}>
                {doubt !== null ? 'Yes, keep it' : 'Confirm'}
              </Button>
              {more}
            </div>
          </div>
        ) : (
          <div className={`grid grow-2 gap-px border-t border-edge bg-edge ${choices.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {choices.map(([name, value]) => (
              <button
                key={name}
                type="button"
                disabled={busy}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => give(value)}
                className={`loud min-h-24 min-w-0 cursor-pointer p-4 text-[clamp(30px,6vw,84px)] -outline-offset-4 hover:bg-you hover:text-on-you focus-visible:bg-you focus-visible:text-on-you ${answers[ask.id] === value ? 'bg-you text-on-you' : 'bg-canvas'}`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  } else if (reveal && phase.kind === 'reveal') {
    const [headline, detail] = split(reveal.sentence);
    const won = reveal.call?.verdict === 'you_beat_me';
    strip = [reveal.name, each(phase.index, reveals.length)];
    keys = 'Enter to go on';
    const said = (
      <div aria-live="polite" className="appear flex flex-col gap-3">
        <h1 className="loud text-[clamp(52px,min(11vw,20vh),160px)]">{headline}</h1>
        <p className="max-w-[52ch] text-[18px] sm:text-[20px]">{detail}</p>
        {reveal.call?.reason && <p className="max-w-[52ch]">{reveal.call.reason}</p>}
      </div>
    );
    const on = (
      <Button kind={won ? 'dark' : 'main'} className="self-start" onClick={next}>
        Go on
      </Button>
    );
    const { call: judged } = reveal;
    const spoken = (
      <>
        {said}
        {on}
      </>
    );
    body = judged ? (
      <Stage key={phase.index} picture={{ ...reveal, claim: judged.claim }} sure={judged.sure} verdict={judged.verdict} mine={judged.verdict === 'called_it' && spoken} yours={judged.verdict !== 'called_it' && spoken} />
    ) : (
      <Ground title={headline} action={on}>
        {detail}
      </Ground>
    );
  } else if (mode === 'missing') {
    const { missing } = state;
    strip = ['', ''];
    keys = 'Enter to fill them in, S to skip them';
    body = (
      <Ground
        title={missing.length === 1 ? 'One day is missing.' : `${missing.length} days are missing.`}
        action={
          <div className="flex flex-wrap gap-4">
            <Button kind="main" disabled={busy} onClick={begin}>
              Fill in {visit!.title.split(' ')[0]}
            </Button>
            <Button disabled={busy} onClick={() => void skipDays()}>
              {missing.length === 1 ? 'Skip it' : 'Skip them all'}
            </Button>
          </div>
        }
      >
        <p>{missing.length === 1 ? missing[0] : `${missing[0]} to ${missing.at(-1)}`}.</p>
        <p>Filling in helps me learn, but it won't count for or against me, because I made no call.</p>
      </Ground>
    );
  } else {
    keys = [visit && (mode === 'first' ? 'Enter to answer' : mode === 'clues' ? 'Enter to give the clues' : daily ? 'Enter when your day is done' : 'Enter when you know how it went'), calls.length > 1 && '← or → for the other calls'].filter(Boolean).join(', ');
    const action = visit ? (
      <>
        {mode === 'first' && <p>{state.names.at(-1)!.name} is new. Answer for today to get its first call.</p>}
        <Button kind="main" className="self-start" onClick={begin}>
          {mode === 'first' ? 'Answer for today' : mode === 'clues' ? 'Give the clues' : daily ? 'My day is done' : 'It happened'}
        </Button>
      </>
    ) : (
      <p>You're done for today.</p>
    );
    if (call) {
      strip = [
        calls.length > 1 ? (
          <span key="calls" role="tablist" aria-label="Calls" className="flex gap-5">
            {calls.map((c, i) => (
              <button key={`${c.theory} ${c.target}`} type="button" role="tab" aria-selected={i === shown} onClick={() => setShown(i)} className={`min-h-11 cursor-pointer ${i === shown ? 'font-bold text-ink underline decoration-2 underline-offset-8' : 'hover:text-ink'}`}>
                {c.name}
              </button>
            ))}
          </span>
        ) : (
          call.name
        ),
        state.about,
      ];
      body = (
        <Stage
          key={shown}
          picture={call}
          sure={call.sure}
          mine={
            <>
              <p className="font-dial text-[clamp(20px,2.4vw,30px)] tabular-nums">{percent(call.sure)} sure</p>
              <h1 className={loud}>{call.sentence}</h1>
              {call.reason && <p className="max-w-[52ch] text-[17px] sm:text-[19px]">{call.reason}</p>}
              <p className="flex flex-wrap gap-x-6">
                <Link prefetch={false} href={`/theory/${call.theory}`} className="flex min-h-11 items-center underline underline-offset-4 hover:decoration-2">
                  Map and what if
                </Link>
                <Link prefetch={false} href={`/theory/${call.theory}/${call.target}`} className="flex min-h-11 items-center underline underline-offset-4 hover:decoration-2">
                  How I got here
                </Link>
              </p>
            </>
          }
          yours={
            <>
              <p className="loud text-[clamp(24px,3.4vw,44px)]">{call.dare}</p>
              {action}
              <TrackRecord record={call.record} />
            </>
          }
        />
      );
    } else {
      strip = [state.names.map((t) => t.name).join(', '), state.about];
      const title = mode === 'done' ? 'No call for tomorrow.' : mode === 'clues' ? 'Ready for the next one?' : daily ? 'No call for today.' : 'No call yet.';
      body = (
        <Ground
          title={title}
          action={
            <>
              {action}
              <p className="flex flex-wrap gap-x-6">
                {state.names.map((t) => (
                  <Link key={t.id} prefetch={false} href={`/theory/${t.id}`} className="flex min-h-11 items-center underline underline-offset-4 hover:decoration-2">
                    {state.names.length > 1 ? `${t.name}: map` : 'Map and what if'}
                  </Link>
                ))}
              </p>
            </>
          }
        >
          {mode === 'clues' ? "Give me the clues, and I'll call it before you tell me how it went." : mode === 'done' ? 'I need at least one result first.' : daily ? "Answer when your day is done, and I'll call tomorrow." : "Tell me how one went, and I'll call the next."}
        </Ground>
      );
    }
  }

  return (
    <>
      {phase.kind === 'rest' && state.news.length > 0 && (
        <div className="gutter bg-ink py-3 text-canvas">
          <strong className="font-semibold">You changed.</strong> {state.news.join(' ')}
        </div>
      )}
      <div className="gutter flex min-h-12 items-center justify-between gap-4 text-[15px] text-quiet">
        <div className="min-w-0 truncate">{strip[0]}</div>
        <div className="shrink-0 tabular-nums">{strip[1]}</div>
      </div>
      {body}
      <p role="status" className={`gutter py-3 text-[15px] ${problem ? 'sticky bottom-0 z-20 bg-ink text-canvas' : 'keys text-quiet'}`}>
        {problem || keys}
      </p>
    </>
  );
}
