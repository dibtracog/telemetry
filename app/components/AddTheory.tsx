'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { NewClue, NewTheory } from '../../db/theories.ts';
import { Button, Choice } from './controls.tsx';
import { blank, QuestionFields, toQuestion, type Draft } from './questions.tsx';

type Named = { id: number; name: string };
const MOST = { targets: 3, clues: 5 };
/** Seconds one answer takes, roughly. */
const EACH = 4;

export function AddTheory({ shared, stopped }: { shared: Named[]; stopped: Named[] }) {
  const [targets, setTargets] = useState<Draft[]>([blank('number')]);
  const [clues, setClues] = useState<Draft[]>([blank('yes_no'), blank('yes_no')]);
  const [reused, setReused] = useState<number[]>([]);
  const [own, setOwn] = useState<number[]>([]);
  const [pace, setPace] = useState<NewTheory['pace']>('daily');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const named = (list: Draft[]): Draft[] => list.filter((d) => d.name.trim());
  const change = (list: Draft[], i: number, d: Draft): Draft[] => list.map((old, j) => (j === i ? d : old));
  const flip = (list: number[], id: number): number[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const reuse = pace === 'daily' ? reused : [];
  const crossing = named(targets).length > 1 ? own.filter((i) => targets[i]?.name.trim()) : [];
  const clueCount = named(clues).length + reuse.length + crossing.length;
  const fresh = named(targets).length + named(clues).length;

  const create = async (): Promise<void> => {
    setBusy(true);
    setProblem('');
    const kept = targets.filter((d) => d.name.trim());
    const plan: NewTheory = {
      pace,
      targets: kept.map(toQuestion),
      clues: [...named(clues).map(({ win: _, ...d }) => toQuestion({ ...d, win: 'none' })), ...reuse.map((existing): NewClue => ({ existing })), ...crossing.map((i): NewClue => ({ target: kept.indexOf(targets[i]) }))],
    };
    try {
      const response = await fetch('/api/theories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ change: 'create', plan }) });
      const data = (await response.json()) as { id?: number; error?: string };
      if (response.ok) return window.location.assign(pace === 'daily' ? '/' : `/play/${data.id}`);
      setProblem(data.error ?? 'Something went wrong.');
    } catch {
      setProblem("That wasn't saved. Check that the app is still running, then try again.");
    }
    setBusy(false);
  };

  const chip = (on: boolean): string => `rounded border px-3 py-1.5 text-[15px] cursor-pointer ${on ? 'border-you bg-you text-on-you' : 'border-edge bg-well text-ink hover:border-you'}`;
  return (
    <div className="w-full max-w-[560px]">
      <form
        className="rounded-lg border border-edge/50 bg-card px-6 py-7 sm:px-10 sm:py-9"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void create();
        }}
      >
        <h1 className="font-dial text-[34px] leading-[1.1] sm:text-[40px]">What should I predict?</h1>
        <div className="mt-6 space-y-6">
          {targets.map((d, i) => (
            <QuestionFields key={i} target label={i ? `Target ${i + 1}` : 'What to predict'} placeholder={['Exercise', 'Study', 'Spending'][i]} draft={d} onChange={(next) => setTargets(change(targets, i, next))} />
          ))}
          {targets.length < MOST.targets && named(targets).length === targets.length && (
            <Button kind="quiet" onClick={() => setTargets([...targets, blank('number')])}>
              Predict something else too
            </Button>
          )}
        </div>

        <h2 className="mt-10 font-dial text-[24px]">How often does it happen?</h2>
        <div className="mt-3">
          <Choice label="How often it happens" options={[['daily', 'Every day'], ['each_time', 'Now and then, like a class or a match']] as const} value={pace} onChange={setPace} />
        </div>

        <h2 className="mt-10 font-dial text-[24px]">What might explain it?</h2>
        <p className="mt-1 text-quiet">{pace === 'daily' ? "Clues you'd know the evening before. Two is a good start." : "Things you know before the result. I'll ask for them first, then make my call. Two is a good start."}</p>
        <div className="mt-4 space-y-6">
          {((pace === 'daily' && shared.length > 0) || named(targets).length > 1) && (
            <div className="flex flex-wrap gap-2">
              {pace === 'daily' &&
                shared.map((q) => (
                  <button key={q.id} type="button" aria-pressed={reused.includes(q.id)} className={chip(reused.includes(q.id))} onClick={() => setReused(flip(reused, q.id))}>
                    {q.name}
                  </button>
                ))}
              {named(targets).length > 1 &&
                targets.map((d, i) =>
                  d.name.trim() ? (
                    <button key={`own${i}`} type="button" aria-pressed={own.includes(i)} className={chip(own.includes(i))} onClick={() => setOwn(flip(own, i))}>
                      {d.name}
                    </button>
                  ) : null,
                )}
            </div>
          )}
          {clues.map((d, i) => (
            <QuestionFields key={i} label={`Clue ${i + 1}`} placeholder={['Being tired', 'Rain', 'Coffee', 'Stress', 'Travel'][i]} draft={d} onChange={(next) => setClues(change(clues, i, next))} />
          ))}
          {clueCount < MOST.clues && clues.length < MOST.clues && named(clues).length === clues.length && (
            <Button kind="quiet" onClick={() => setClues([...clues, blank('yes_no')])}>
              Add another clue
            </Button>
          )}
        </div>

        {fresh > 0 && (
          <p className="mt-10 border-t border-edge/40 pt-5 text-quiet">
            About {fresh * EACH} {reuse.length ? 'more ' : ''}seconds {pace === 'daily' ? 'a day' : 'each time'}. {clueCount > 0 && (pace === 'daily' ? 'A strong link usually shows after 3 to 6 weeks.' : 'A strong link usually shows after 25 to 45 entries.')}
          </p>
        )}
        <p role="alert" className="mt-4 min-h-6">
          {problem}
        </p>
        <Button kind="main" type="submit" className="mt-2" disabled={busy || !named(targets).length}>
          Create theory
        </Button>
      </form>
      {stopped.length > 0 && (
        <p className="mt-4 text-center text-[15px] text-quiet">
          Stopped:{' '}
          {stopped.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ', '}
              <Link href={`/theory/${t.id}`} className="underline underline-offset-4">
                {t.name}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
