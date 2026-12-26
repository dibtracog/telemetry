'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { NewClue, NewTheory } from '../../db/theories.ts';
import { AiSetup } from './AiSetup.tsx';
import { Button, chip, Choice, post } from './controls.tsx';
import { blank, QuestionFields, toQuestion, type Draft } from './questions.tsx';

type Named = { id: number; name: string };
const MOST = { targets: 3, clues: 5 };
/** Seconds one answer takes, roughly. */
const EACH = 4;

export function AddTheory({ byHand, prompt, shared, stopped }: { byHand: boolean; prompt: string; shared: Named[]; stopped: Named[] }) {
  const [way, setWay] = useState<'ai' | 'hand'>(byHand ? 'hand' : 'ai');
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

  const save = async (plan: NewTheory): Promise<void> => {
    setBusy(true);
    const sent = await post('/api/theories', { change: 'create', plan });
    if (sent.ok) return window.location.assign(plan.pace === 'daily' ? '/' : `/play/${(sent.data as { id: number }).id}`);
    setProblem(sent.problem);
    setBusy(false);
  };

  const create = (): Promise<void> => {
    const kept = targets.filter((d) => d.name.trim());
    const plan: NewTheory = {
      pace,
      targets: kept.map(toQuestion),
      clues: [...named(clues).map(({ win: _, ...d }) => toQuestion({ ...d, win: 'none' })), ...reuse.map((existing): NewClue => ({ existing })), ...crossing.map((i): NewClue => ({ target: kept.indexOf(targets[i]) }))],
    };
    return save(plan);
  };

  return (
    <>
      <section className="gutter border-t border-edge bg-app pt-10 pb-6 text-on-app sm:pt-16">
        <h1 className="loud text-[clamp(44px,8vw,112px)]">What should I predict?</h1>
      </section>
      <div className="gutter w-full max-w-[860px] space-y-10 py-8">
        <Choice label="How to set it up" options={[['ai', 'With your AI'], ['hand', 'By hand']] as const} value={way} onChange={setWay} />
        {way === 'ai' && <AiSetup prompt={prompt} busy={busy} onCreate={(plan) => void save(plan)} />}
      <form
        hidden={way !== 'hand'}
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void create();
        }}
      >
        <h2 className="loud text-[30px]">Name it</h2>
        <div className="mt-3 space-y-6">
          {targets.map((d, i) => (
            <QuestionFields key={i} target label={i ? `Target ${i + 1}` : 'What to predict'} placeholder={['Exercise', 'Study', 'Spending'][i]} draft={d} onChange={(next) => setTargets(change(targets, i, next))} />
          ))}
          {targets.length < MOST.targets && named(targets).length === targets.length && (
            <Button kind="quiet" onClick={() => setTargets([...targets, blank('number')])}>
              Predict something else too
            </Button>
          )}
        </div>

        <h2 className="loud mt-10 text-[30px]">How often does it happen?</h2>
        <div className="mt-3">
          <Choice label="How often it happens" options={[['daily', 'Every day'], ['each_time', 'Now and then, like a class or a match']] as const} value={pace} onChange={setPace} />
        </div>

        <h2 className="loud mt-10 text-[30px]">What might explain it?</h2>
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
          <p className="mt-10 border-t border-edge pt-5 text-quiet">
            About {fresh * EACH} {reuse.length ? 'more ' : ''}seconds {pace === 'daily' ? 'a day' : 'each time'}. {clueCount > 0 && (pace === 'daily' ? 'A strong link usually shows after 3 to 6 weeks.' : 'A strong link usually shows after 25 to 45 entries.')}
          </p>
        )}
        <Button kind="main" type="submit" className="mt-6" disabled={busy || !named(targets).length}>
          Start this theory
        </Button>
      </form>
      {problem && (
        <p role="alert" className="bg-ink px-4 py-3 text-canvas">
          {problem}
        </p>
      )}
      {stopped.length > 0 && (
        <p className="border-t border-edge pt-5 text-[15px] text-quiet">
          Stopped:{' '}
          {stopped.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ', '}
              <Link prefetch={false} href={`/theory/${t.id}`} className="underline underline-offset-4">
                {t.name}
              </Link>
            </span>
          ))}
        </p>
      )}
      </div>
    </>
  );
}
