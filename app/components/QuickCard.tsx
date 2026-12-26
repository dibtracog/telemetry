'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { QuickState } from '../../db/quick.ts';
import { MIN_CALLS } from '../../engine/settings.ts';
import { Tape } from './Tape.tsx';

const RECORD_WORDS = {
  too_early: 'Too early to tell if I can read you.',
  edge: 'I can read you better than your usual.',
  no_edge: 'No edge over your usual yet.',
} as const;

const percent = (p: number): string => `${Math.round(p * 100)}%`;
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Called it. I was 58% sure." becomes a headline and the rest. */
function split(sentence: string): [string, string] {
  const end = sentence.indexOf('. ');
  return end < 0 ? [sentence, ''] : [sentence.slice(0, end + 1), sentence.slice(end + 2)];
}

export function QuickCard({ initial }: { initial: QuickState }) {
  const [state, setState] = useState(initial);
  const [pressed, setPressed] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const current = useRef(initial);
  const waiting = useRef<number[]>([]);
  const busy = useRef(false);
  const { options, last, record } = state;

  // Fast taps wait their turn. Each one meets a call that was sealed before it was sent.
  const press = useCallback(async (option: number) => {
    waiting.current.push(option);
    if (busy.current) return;
    busy.current = true;
    while (waiting.current.length) {
      const value = waiting.current.shift()!;
      setPressed(value);
      try {
        const { theory, turn } = current.current;
        const response = await fetch('/api/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ theory, turn, value }),
        });
        if (!response.ok && response.status !== 409) throw new Error(String(response.status));
        current.current = (await response.json()) as QuickState;
        setState(current.current);
        setProblem(response.ok ? '' : 'You also have this open somewhere else. It is up to date again, so pick once more.');
      } catch {
        waiting.current = [];
        setProblem("That pick wasn't saved. Check that the app is still running, then pick again.");
      }
      setPressed(null);
    }
    busy.current = false;
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const arrows = options.length === 2 ? ['ArrowLeft', 'ArrowRight'].indexOf(event.key) : -1;
      const option = arrows >= 0 ? arrows : Number(event.key) - 1;
      if (!Number.isInteger(option) || option < 0 || option >= options.length) return;
      event.preventDefault();
      void press(option);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [options.length, press]);

  const [headline, detail] = last ? split(last.sentence) : [`${upperFirst(options.join(' or '))}?`, "Pick one. I'll start guessing after your first pick."];
  const dot = pressed ?? last?.answer ?? null;
  const weight = last?.call ? Math.round(400 + (last.call.sure - 0.5) * 660) : 500;

  return (
    <div className="w-full max-w-[560px]">
      <section aria-label={state.name} className="rounded-lg border border-edge/50 bg-card px-6 py-7 sm:px-10 sm:py-9">
        <header className="flex justify-between gap-4 font-dial text-[15px] text-quiet">
          <span>{state.name}</span>
          <span className="tabular-nums">Round {state.number}</span>
        </header>

        <div aria-live="polite" className="mt-7 min-h-[132px]">
          <h1 className="font-dial text-[40px] leading-[1.1] text-balance" style={{ fontWeight: weight }}>
            {headline}
          </h1>
          <p className="mt-3">{detail}</p>
          {last?.reason && <p className="text-quiet">{last.reason}</p>}
        </div>

        <div className="relative -mx-1 mt-6 overflow-x-clip px-1 pt-1 pb-9">
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
            {options.map((name, i) => (
              <div key={name}>
                <button
                  type="button"
                  // A mouse click shouldn't leave a focus ring behind that later key presses contradict.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => void press(i)}
                  className="w-full cursor-pointer rounded border border-edge bg-well px-3 py-5 font-dial text-[30px] leading-none text-you transition-[border-color] duration-150 hover:border-you"
                >
                  {name}
                </button>
                <div className="mx-auto mt-3 h-[3px] w-3/5">
                  {pressed === null && last?.call?.option === i && <div key={last.number} className="draw h-full rounded-full bg-ink" />}
                </div>
              </div>
            ))}
          </div>
          {dot !== null && (
            <div aria-hidden className="absolute inset-x-1 bottom-2 transition-transform duration-150 ease-out" style={{ transform: `translateX(${((dot + 0.5) / options.length) * 100}%)` }}>
              <div className="size-3.5 -translate-x-1/2 rounded-full bg-you" />
            </div>
          )}
        </div>

        <p className="mt-1 border-t border-edge/40 pt-5">
          {state.sealed === null ? 'No call yet.' : `My next call is sealed. I'm ${percent(state.sealed)} sure.`}
        </p>

        {state.tape.length > 0 && <Tape rounds={state.tape} options={options} />}

        {record.calls > 0 && (
          <p className="mt-4 text-[15px] text-quiet">
            <span className="tabular-nums text-ink">
              Right {record.hits} of {record.calls}.
            </span>{' '}
            Guessing your usual gets {record.usualHits}. {record.verdict === 'too_early' && record.calls >= MIN_CALLS ? "I can't read you yet." : RECORD_WORDS[record.verdict]}
          </p>
        )}
      </section>

      <p role="status" className="mt-4 min-h-6 text-center text-[15px] text-quiet">
        {problem || (options.length === 2 ? 'Press ← or → to pick.' : `Press 1 to ${options.length} to pick.`)}
      </p>
    </div>
  );
}
