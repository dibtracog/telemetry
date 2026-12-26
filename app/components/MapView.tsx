'use client';

import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MapClue, TheoryMap, When } from '../../db/insights.ts';
import type { ShownCall } from '../../db/visits.ts';
import { formatNumber } from '../../engine/language.ts';
import { Button, chip, Choice, post, readNumber } from './controls.tsx';
import { percent } from './Record.tsx';

type Box = { left: number; right: number; middle: number };
type Values = Record<string, number | null>;

/** Sets one clue. Picking the same answer again clears it. */
function ClueControl({ clue, value, onChange }: { clue: MapClue; value: number | null; onChange: (value: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : formatNumber(value));
  const typed = readNumber(text);
  useEffect(() => {
    if (value !== typed) setText(value === null ? '' : formatNumber(value));
    // Only a change from outside, such as a reset, may replace what is being typed.
  }, [value]);
  if (clue.type === 'number') {
    return (
      <input
        value={text}
        placeholder="?"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`What if ${clue.name} was`}
        onChange={(event) => {
          setText(event.target.value);
          const next = readNumber(event.target.value);
          if (next !== null || !event.target.value.trim()) onChange(next);
        }}
        className="loud w-full max-w-28 border-b-4 border-you bg-transparent text-[32px] text-you-ink tabular-nums placeholder:text-edge focus:border-ink focus:outline-none"
      />
    );
  }
  const options = clue.type === 'yes_no' ? [['yes', 1] as const, ['no', 0] as const] : clue.options!.map((o, i) => [o, i] as const);
  return (
    <div role="group" aria-label={`What if ${clue.name} was`} className="flex flex-wrap gap-1.5">
      {options.map(([name, option]) => (
        <button key={name} type="button" aria-pressed={value === option} onClick={() => onChange(value === option ? null : option)} className={chip(value === option)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Clues on the left, targets on the right, and what connects them. Flipping a clue asks the engine, and saves nothing. */
export function MapView({ map, daily, stopped }: { map: TheoryMap; daily: boolean; stopped: boolean }) {
  const real: Values = Object.fromEntries(map.clues.map((c): [string, number | null] => [String(c.id), c.value]));
  const [values, setValues] = useState<Values>(real);
  const [calls, setCalls] = useState<ShownCall[] | null>(null);
  const [when, setWhen] = useState<When>(daily ? 'next' : 'entry');
  const [problem, setProblem] = useState('');
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const area = useRef<HTMLDivElement>(null);
  const asked = useRef(0);
  const playing = map.clues.some((c) => values[c.id] !== real[c.id]);

  const reset = (): void => {
    asked.current++;
    setValues(real);
    setCalls(null);
    setProblem('');
  };
  const set = async (id: number, value: number | null): Promise<void> => {
    const next: Values = { ...values, [id]: value };
    if (map.clues.every((c) => next[c.id] === real[c.id])) return reset();
    setValues(next);
    const mine = ++asked.current;
    const sent = await post('/api/what-if', { theory: map.id, clues: next });
    // Only the latest question counts, whatever order the answers arrive in.
    if (mine !== asked.current) return;
    setProblem(sent.problem);
    if (sent.ok) setCalls((sent.data as { calls: ShownCall[] }).calls);
  };

  // A saved correction or a new clue changes what is real, so any what-if on top of it is over.
  const facts = JSON.stringify([map.clues, map.targets]);
  const known = useRef(facts);
  useEffect(() => {
    if (known.current === facts) return;
    known.current = facts;
    reset();
  });

  useLayoutEffect(() => {
    const root = area.current!;
    const measure = (): void => {
      const from = root.getBoundingClientRect();
      const next: Record<string, Box> = {};
      for (const el of root.querySelectorAll<HTMLElement>('[data-node]')) {
        const r = el.getBoundingClientRect();
        next[el.dataset.node!] = { left: r.left - from.left, right: r.right - from.left, middle: r.top - from.top + r.height / 2 };
      }
      setBoxes(next);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(root);
    for (const el of root.querySelectorAll('[data-node]')) watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, [facts]);

  const lines = map.links
    .filter((l) => l.when === when)
    .flatMap((l) => {
      const from = boxes[`c${l.clue}`];
      const to = boxes[`t${l.target}`];
      if (!from || !to) return [];
      const [x1, x2] = [from.right + 6, to.left];
      const bend = (x2 - x1) / 2;
      // Labels sit nearer to the clue for the first target and further away for the next, so they don't pile up.
      const order = map.targets.findIndex((t) => t.id === l.target);
      const t = map.targets.length === 1 ? 0.5 : 0.28 + 0.22 * order;
      const ease = 3 * t ** 2 - 2 * t ** 3;
      const x = x1 * (1 - t) ** 3 + 3 * (x1 + bend) * (1 - t) ** 2 * t + 3 * (x2 - bend) * (1 - t) * t ** 2 + x2 * t ** 3;
      return [{ ...l, path: `M${x1} ${from.middle}C${x1 + bend} ${from.middle} ${x2 - bend} ${to.middle} ${x2} ${to.middle}`, x, y: from.middle + (to.middle - from.middle) * ease }];
    });
  const proven = lines.some((l) => l.stage === 'link');
  const shown = map.found.filter((f) => f.when === when);

  return (
    <section>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {daily ? (
          <Choice
            label="Which links to show"
            options={
              [
                ['next', 'What drives the next day'],
                ['same', 'What goes together'],
              ] as const
            }
            value={when as 'next' | 'same'}
            onChange={setWhen}
          />
        ) : (
          map.clues.length > 0 && <p className="text-quiet">Change a clue to see how my call would change.</p>
        )}
        {playing && (
          <p role="status" className="flex items-center gap-4 bg-ink px-4 py-1 text-canvas">
            What if: nothing is saved.
            <Button kind="quiet" onClick={reset}>
              Reset
            </Button>
          </p>
        )}
      </div>

      <div ref={area} className="relative mt-4 grid grid-cols-[minmax(0,1fr)_clamp(52px,16vw,260px)_minmax(0,1.25fr)] items-center">
        <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
          {lines.map((l) => (
            <path
              key={`${l.clue} ${l.target}`}
              d={l.path}
              fill="none"
              className={l.stage === 'link' ? 'stroke-app' : l.stage === 'maybe' ? 'stroke-ink' : 'stroke-edge'}
              strokeWidth={l.stage === 'link' ? 4 + 14 * l.strength : 2}
              strokeDasharray={l.stage === 'none' ? '2 7' : undefined}
            />
          ))}
        </svg>
        {lines.map(
          (l) =>
            l.stage !== 'none' && (
              <span key={`${l.clue} ${l.target}`} className="absolute z-10 -translate-1/2 bg-canvas px-1 font-dial text-[15px] font-bold whitespace-nowrap tabular-nums sm:text-[19px]" style={{ left: l.x, top: l.y }}>
                {l.label ?? 'maybe'}
              </span>
            ),
        )}
        <ul className="col-start-1 space-y-7">
          {map.clues.map((c) => (
            <li key={c.id} data-node={`c${c.id}`} className="w-fit max-w-full">
              <p className="mb-1.5 leading-tight font-semibold break-words">{c.name}</p>
              <ClueControl clue={c} value={values[c.id]} onChange={(value) => void set(c.id, value)} />
            </li>
          ))}
          {!map.clues.length && <li className="text-quiet">No clues yet, so I only look at your past results.</li>}
        </ul>
        <ul className="col-start-3 space-y-4">
          {map.targets.map((t) => {
            const call = playing && calls ? calls.find((c) => c.target === t.id) : t.call;
            return (
              <li key={t.id} data-node={`t${t.id}`} className="bg-app p-3 text-on-app sm:p-6">
                <div className="flex flex-wrap justify-between gap-x-4 font-dial text-[16px]">
                  <span className="min-w-0 break-words">{t.name}</span>
                  {call && <span className="tabular-nums">{percent(call.sure)} sure</span>}
                </div>
                <p aria-live="polite" className="loud mt-2 text-[clamp(22px,3.2vw,44px)]">
                  {call ? call.sentence : stopped ? 'No calls while stopped.' : 'No call yet.'}
                </p>
                {call?.reason && <p className="mt-3 hidden text-[15px] sm:block">{call.reason}</p>}
                <Link prefetch={false} href={`/theory/${map.id}/${t.id}`} className="mt-1 flex min-h-11 items-center text-[15px] underline underline-offset-4 hover:decoration-2">
                  Up close
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      {problem && (
        <p role="alert" className="mt-4 bg-ink px-4 py-2 text-canvas">
          {problem}
        </p>
      )}

      {shown.length > 0 ? (
        <ul className="mt-8 space-y-2 text-[18px]">
          {shown.map((f) => (
            <li key={f.sentence}>
              {map.targets.length > 1 && <span className="text-quiet">{map.targets.find((t) => t.id === f.target)!.name}. </span>}
              {f.sentence}
            </li>
          ))}
        </ul>
      ) : (
        map.clues.length > 0 && !proven && <p className="mt-8 max-w-[60ch] text-quiet">Dotted means I haven't found a link yet. A line turns solid once I'm sure, which usually takes {daily ? '3 to 6 weeks' : '25 to 45 entries'}.</p>
      )}
      {when === 'same' && <p className="mt-2 max-w-[60ch] text-quiet">These go together on the same day. That doesn't say which one causes the other, so my calls don't use them.</p>}
    </section>
  );
}
