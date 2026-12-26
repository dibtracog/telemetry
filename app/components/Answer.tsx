'use client';

import { useState } from 'react';
import type { Paint } from '../../db/picture.ts';
import type { Ask, CardState, Settled, ShownCall } from '../../db/visits.ts';
import type { Claim } from '../../engine/types.ts';
import { AnswerCard, type Slip } from './AnswerCard.tsx';
import { AnswerNumber } from './AnswerNumber.tsx';
import { AnswerPick } from './AnswerPick.tsx';
import { post } from './controls.tsx';
import { useGo } from './Curtain.tsx';
import { Back, Line, Pill, pillWidth, Scene, Skip, Spoken, useStage, Words } from './scene/Scene.tsx';
import { isTaken, useKeys } from './scene/motion.ts';
import { BLACK, inkOf, WHITE } from './scene/shapes.ts';
import { judged, Verdict, type Judged } from './Verdict.tsx';
import { withItsUnit } from './words.ts';

type Given = Record<string, number | null>;

/** One question, answered in the way that fits it. */
export function Question({ ask, paint, claim, before, title, slips = [], onGive, onBack }: { ask: Ask; paint: Paint; claim?: Claim; before: number | null; title: string; slips?: Slip[]; onGive: (value: number) => void; onBack: () => void }) {
  const same = { ask, colour: inkOf(paint.colour), before, onGive, onBack };
  const called = claim?.kind === 'option' ? claim.option : undefined;
  if (ask.type === 'number') return <AnswerNumber {...same} scale={paint.scale} claim={claim} />;
  if (ask.type === 'yes_no') return <AnswerCard {...same} called={called} title={title} slips={slips} />;
  return <AnswerPick {...same} scale={paint.scale} called={called} />;
}

/** Days that went by without an answer. */
function Missing({ days, busy, onFill, onSkip, onLeave }: { days: string[]; busy: boolean; onFill: () => void; onSkip: () => void; onLeave: () => void }) {
  const { W, H, small } = useStage();
  useKeys((event) => {
    if (event.repeat || busy || isTaken(event)) return;
    if (event.key === 'Enter') onFill();
    else if (event.key.toLowerCase() === 's') onSkip();
    else if (event.key === 'Escape') onLeave();
  });
  const n = days.length;
  const r = Math.min(190, (W - 160 - (n - 1) * 34) / n / 2);
  return (
    <>
      <Back onTap={onLeave} />
      <Words x={W / 2} y={H * 0.215} size={110} anchor="middle" width={W - 240}>
        {n === 1 ? '1 day missing' : `${n} days missing`}
      </Words>
      {days.map((d, i) => {
        const x = W / 2 + (i - (n - 1) / 2) * (2 * r + 34);
        return (
          <g key={d}>
            <title>{d}</title>
            <circle cx={x} cy={H * 0.525} r={r} fill={BLACK} stroke={WHITE} strokeWidth={6} strokeLinecap="round" strokeDasharray="1 17" />
            <Words x={x} y={H * 0.525 + r * 0.15} size={r * 0.48} anchor="middle">
              {d.slice(0, 3)}
            </Words>
          </g>
        );
      })}
      <Pill x={56} y={H - 130} disabled={busy} onTap={onFill}>
        Fill in
      </Pill>
      <Pill x={56 + pillWidth('Fill in', small) + 24} y={H - 130} solid={false} disabled={busy} onTap={onSkip}>
        Skip
      </Pill>
      <Spoken>{`Missing: ${days.join(', ')}. I made no calls for these days, so they don't count for or against me.`}</Spoken>
    </>
  );
}

type Props = { initial: CardState; paint: Record<number, Paint>; /** Where the new leaves are, afterwards. */ tree: string; /** Where to go without answering. */ home: string };

function Flow({ initial, paint, tree, home }: Props) {
  const { W, H } = useStage();
  const go = useGo();
  const [state, setState] = useState(initial);
  const [filling, setFilling] = useState(initial.mode !== 'missing');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Given>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  /** How my calls did, before going on to what comes after them. */
  const [verdict, setVerdict] = useState<{ reveals: Judged[]; last: string; then: () => void } | null>(null);
  const { visit, mode } = state;
  const asks = visit?.asks ?? [];
  const ask = filling && !verdict ? asks[index] : undefined;
  const leave = (): void => go(home, home === '/forest' ? { into: 'white' } : undefined);

  const send = async (given: Given): Promise<void> => {
    setBusy(true);
    const { ok, status, data, problem: wrong } = await post('/api/visit', { theory: state.theory, at: visit!.at, answers: given });
    if (!ok && status !== 409) {
      setBusy(false);
      // The last question comes back with its answer, so Enter tries again.
      setTries((n) => n + 1);
      return setProblem(status === 400 ? wrong : "That wasn't saved. Is the app still running?");
    }
    const { reveals, state: next } = data as Settled;
    if (status === 409) {
      setBusy(false);
      // Another window got there first. Carry on from where things really stand.
      if (!next.visit) return leave();
      setState(next);
      setAnswers({});
      setIndex(0);
      return setProblem('That was already answered in another window.');
    }
    if (mode === 'clues') return go(home);
    const told = judged(reveals);
    const more = (mode === 'missing' || mode === 'ask') && next.mode === 'missing';
    const then = (): void => {
      if (!more) return go(Object.values(given).some((v) => v !== null) ? `${tree}?new=1` : tree, { into: 'white' });
      setVerdict(null);
      setBusy(false);
      // After a day I had called, first ask what to do about the days after it.
      setFilling(mode === 'missing');
      setState(next);
      setAnswers({});
      setIndex(0);
    };
    if (told.length) setVerdict({ reveals: told, last: more ? 'Go on' : 'See the tree', then });
    else then();
  };

  const give = (value: number | null): void => {
    if (!ask || busy) return;
    const next = { ...answers, [ask.id]: value };
    setAnswers(next);
    setProblem('');
    if (index + 1 < asks.length) setIndex(index + 1);
    else void send(next);
  };
  const back = (): void => {
    setProblem('');
    if (index > 0) setIndex(index - 1);
    else if (state.mode === 'missing') setFilling(false);
    else leave();
  };
  const skipDays = async (): Promise<void> => {
    setBusy(true);
    const { ok, data, problem: wrong } = await post('/api/missing', {});
    setBusy(false);
    if (!ok) return setProblem(wrong);
    const next = data as CardState;
    setState(next);
    // With the gap closed, today's call is ready to be seen first.
    go(home === '/forest' ? '/forest' : home, home === '/forest' ? { into: 'white' } : undefined);
  };

  useKeys((event) => {
    if (event.repeat || !ask) return;
    if (event.key.toLowerCase() === 's') give(null);
    else if (event.key === 'Escape') back();
  });

  if (verdict) return <Verdict reveals={verdict.reveals} last={verdict.last} onDone={verdict.then} />;
  if (!filling)
    return (
      <>
        <Missing days={state.missing} busy={busy} onFill={() => setFilling(true)} onSkip={() => void skipDays()} onLeave={leave} />
        {problem && <Line>{problem}</Line>}
      </>
    );
  if (!ask) return null;

  const call: ShownCall | undefined = mode === 'missing' || mode === 'first' || mode === 'clues' ? undefined : state.calls.find((c) => c.target === ask.id);
  const slips = asks.slice(0, index).flatMap((a): Slip[] => {
    const value = answers[a.id];
    return typeof value === 'number' ? [{ name: a.name, words: withItsUnit(a, value), colour: inkOf(paint[a.id].colour), no: a.type === 'yes_no' && value === 0 }] : [];
  });
  const gap = Math.min(60, (W - 620) / Math.max(1, asks.length));
  const day = state.theory === null ? visit!.title.split(' ')[0] : 'This time';
  return (
    <>
      <g key={`${visit!.at} ${ask.id} ${tries}`} className="appear">
        <Question ask={ask} paint={paint[ask.id]} claim={call?.claim} before={answers[ask.id] ?? null} title={day} slips={slips} onGive={give} onBack={back} />
      </g>
      <Back onTap={back} />
      <g role="img" aria-label={`Question ${index + 1} of ${asks.length}, ${visit!.title}`}>
        {asks.length > 1 &&
          asks.map((a, i) => {
            const colour = inkOf(paint[a.id].colour);
            return <circle key={a.id} cx={W / 2 + (i - (asks.length - 1) / 2) * gap} cy={66} r={i === index ? 16 : 11} fill={i <= index ? colour : BLACK} stroke={colour} strokeWidth={4} />;
          })}
      </g>
      {(mode === 'missing' || mode === 'ask') && !(problem && ask.type === 'yes_no') && (
        <Words x={W / 2} y={126} size={34} anchor="middle" thin>
          {visit!.title}
        </Words>
      )}
      <Skip onTap={() => give(null)} disabled={busy} />
      <Spoken live>{ask.wording}</Spoken>
      {problem && <Line y={ask.type === 'yes_no' ? 148 : H - 88}>{problem}</Line>}
    </>
  );
}

/** The evening's questions, one at a time. */
export function Answer(props: Props) {
  return (
    <Scene inside label="Today's questions">
      <Flow {...props} />
    </Scene>
  );
}
