'use client';

import { useEffect, useRef, useState } from 'react';
import type { Scale } from '../../db/picture.ts';
import type { Ask } from '../../db/visits.ts';
import { Round, Tap, useStage, Words } from './scene/Scene.tsx';
import { useKeys, useSprings } from './scene/motion.ts';
import { BLACK } from './scene/shapes.ts';

type Props = { ask: Ask; scale: Scale; colour: string; called?: number; before: number | null; onGive: (value: number) => void; onBack: () => void };

/** Pick one: a bubble for each option, larger the more often it was the answer. */
export function AnswerPick({ ask, scale, colour, called, before, onGive, onBack }: Props) {
  const { W, H } = useStage();
  const options = ask.options!;
  const n = options.length;
  const [picked, setPicked] = useState<number | null>(before);
  const [going, setGoing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const pick = (value: number): void => {
    if (going) return;
    setPicked(value);
    setGoing(true);
    timer.current = setTimeout(() => onGive(value), 260);
  };
  useKeys((event) => {
    if (event.repeat) return;
    const at = Number(event.key) - 1;
    if (Number.isInteger(at) && at >= 0 && at < n) pick(at);
    else if (event.key === 'Backspace') onBack();
    else if (event.key === 'Enter' && picked !== null && !(event.target as HTMLElement).closest('[role=button]')) onGive(picked);
    else return;
    event.preventDefault();
  });

  const rows = n <= 3 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)];
  const most = n === 2 ? 215 : n === 3 ? 196 : n === 4 ? 150 : 140;
  const top = Math.max(1, ...(scale.counts ?? []));
  const usual = options.map((_, i) => most * (0.68 + 0.32 * Math.sqrt((scale.counts?.[i] ?? 0) / top)));
  const radii = useSprings(usual.map((r, i) => (picked === i ? Math.max(r, most) : r)));
  const spots = options.map((_, i) => {
    const row = i < rows[0] ? 0 : 1;
    const of = rows[row];
    const col = row ? i - rows[0] : i;
    const gap = Math.min((W - 200) / of, most * 2 + 70);
    const y = rows.length === 1 ? H * 0.555 + (n === 3 && i === 1 ? 26 : 0) : H * 0.4 + row * (most * 2 + 36) - 10;
    return { x: W / 2 + (col - (of - 1) / 2) * gap, y };
  });

  return (
    <>
      <Words x={W / 2} y={rows.length === 1 ? H * 0.215 : H * 0.17} size={rows.length === 1 ? 84 : 64} width={W - 520} lines={rows.length === 1 ? 2 : 1} anchor="middle">
        {ask.wording.startsWith(`${ask.name}: `) ? ask.name : ask.wording}
      </Words>
      {options.map((name, i) => {
        const [{ x, y }, r, on] = [spots[i], radii[i], picked === i];
        return (
          <Tap key={name} label={name} as="button" aria-pressed={on} onTap={() => pick(i)}>
            {called === i && <circle cx={x} cy={y} r={r + 18} fill="none" stroke="#fff" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 13" />}
            <circle cx={x} cy={y} r={r} fill={on ? colour : BLACK} stroke={colour} strokeWidth={6} />
            <Words x={x} y={y + r * 0.11} size={r * 0.33} width={r * 1.7} lines={2} anchor="middle" fill={on ? BLACK : colour}>
              {name}
            </Words>
            {called === i && (
              <Words x={x} y={y + r * 0.62} size={28} anchor="middle" thin fill={on ? BLACK : '#fff'}>
                my call
              </Words>
            )}
          </Tap>
        );
      })}
      {before !== null && !going && <Round x={W - 82} y={H - 100} sign="tick" label="Keep it" onTap={() => onGive(picked ?? before)} />}
    </>
  );
}
