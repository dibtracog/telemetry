'use client';

import { useRef, useState, type PointerEvent } from 'react';
import type { Scale } from '../../db/picture.ts';
import type { Ask } from '../../db/visits.ts';
import type { Claim } from '../../engine/types.ts';
import { readNumber } from './controls.tsx';
import { fit, Line, Round, useStage, widthOf, Words } from './scene/Scene.tsx';
import { useKeys, useSprings } from './scene/motion.ts';
import { BLACK, clamp, radiusFor, short, snap, valueFor, WHITE } from './scene/shapes.ts';
import { callWords } from './words.ts';

const [SMALL, LARGE] = [120, 348];
/** The bubble before anything is answered. It shows no number, so none can be confirmed by accident. */
const EMPTY = 190;

type Props = { ask: Ask; scale: Scale; colour: string; claim?: Claim; before: number | null; onGive: (value: number) => void; onBack: () => void };

/** Answer with a number: pull the bubble, or just type. */
export function AnswerNumber({ ask, scale, colour, claim, before, onGive, onBack }: Props) {
  const { W, H, at, small } = useStage();
  const [value, setValue] = useState<number | null>(before);
  const [text, setText] = useState<string | null>(null);
  const [doubt, setDoubt] = useState<number | null>(null);
  const [problem, setProblem] = useState('');
  const [held, setHeld] = useState(false);
  const offset = useRef(0);
  const [x, y] = [W / 2, H * 0.528];

  const line = claim?.kind === 'number' ? claim : null;
  const sizeOf = (v: number): number => radiusFor(v, scale, SMALL, LARGE);
  const [r] = useSprings([value === null ? EMPTY : sizeOf(value)], undefined, held ? 900 : 300, held ? 50 : 15);

  const change = (next: number | null, typed: string | null = null): void => {
    setValue(next);
    setText(typed);
    setDoubt(null);
    setProblem('');
  };
  const confirm = (): void => {
    if (value === null) return setProblem('Pull the bubble, type a number, or skip.');
    const [low, high] = ask.expected ?? [-Infinity, Infinity];
    if ((value < low || value > high) && doubt !== value) return setDoubt(value);
    onGive(value);
  };
  const step = (way: number): void => {
    const from = value ?? scale.recent.at(-1) ?? scale.min;
    const next = value === null ? from : snap(from + way * scale.step, scale.step);
    change(scale.min >= 0 ? Math.max(0, next) : next);
  };
  const type = (next: string): void => change(readNumber(next), next);

  useKeys((event) => {
    const { key } = event;
    if (/^[0-9]$/.test(key) || ((key === '.' || key === ',') && !/[.,]/.test(text ?? '')) || (key === '-' && !text)) {
      if ((text ?? '').length < 12) type((text ?? '') + key);
    } else if (key === 'Backspace') {
      if (event.repeat && !text) return;
      if (text !== null) text.length > 1 ? type(text.slice(0, -1)) : change(null);
      else if (value !== null && value !== before) change(null);
      else onBack();
    } else if (key === 'ArrowUp' || key === 'ArrowRight') step(1);
    else if (key === 'ArrowDown' || key === 'ArrowLeft') step(-1);
    else if (key === 'Enter' && !event.repeat && !(event.target as HTMLElement).closest('[role=button]')) confirm();
    else return;
    event.preventDefault();
  });

  const pull = (event: PointerEvent): void => {
    const [px, py] = at(event);
    change(valueFor(Math.max(SMALL * 0.96, Math.hypot(px - x, py - y) + offset.current), scale, SMALL, LARGE));
  };

  const shown = text ?? (value === null ? '' : short(value));
  const exact = text === null && value !== null && short(value) !== String(value) ? value.toLocaleString('en') : '';
  const nameSize = clamp(r * 0.2, 34, 60);
  const fitted = fit(ask.name, r * 1.45, nameSize, small, 1, false);
  const inside = !fitted.lines[0].endsWith('…');

  const ring = line ? sizeOf(line.line) : 0;
  const under = line?.side === 'under';
  // Below a call to stay under, everything is still open. Past it, my call is broken.
  const past = line !== null && value !== null && r >= ring - 1;
  const broken = under && value !== null && line !== null && value >= line.line;
  const ringInk = past ? BLACK : WHITE;
  const ringPaper = past ? colour : BLACK;
  const label = claim ? callWords(claim) : '';
  const labelWidth = Math.max(widthOf(label, 44), widthOf('my call', Math.max(28, small), false)) + 24;
  // The number never runs into my call when that lies inside the bubble.
  const room = Math.min(r * 1.62, past ? 2 * (ring - labelWidth / 2 - 14) : Infinity);
  const big = Math.min(r * 0.86, (room * 100) / Math.max(1, widthOf(shown || '0', 100)));

  return (
    <>
      {[...new Set(scale.recent)].map((v) => (
        <circle key={v} cx={x} cy={y} r={sizeOf(v)} fill="none" stroke="#3a3a3a" strokeWidth={3} />
      ))}
      <g
        role="slider"
        tabIndex={0}
        aria-label={`${ask.wording} Type a number, or use the arrow keys.`}
        aria-valuemin={scale.min}
        aria-valuemax={scale.max}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? 'nothing yet' : `${value} ${ask.unit ?? ''}`}
        className="grab"
        onWheel={(event) => step(event.deltaY < 0 ? 1 : -1)}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const [px, py] = at(event);
          offset.current = (value === null ? EMPTY : r) - Math.hypot(px - x, py - y);
          event.currentTarget.setPointerCapture(event.pointerId);
          setHeld(true);
        }}
        onPointerMove={(event) => held && pull(event)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        style={{ outline: 'none' }}
      >
        <circle cx={x} cy={y} r={Math.max(1, r)} fill={value === null ? BLACK : colour} stroke={colour} strokeWidth={value === null ? 6 : 0} strokeDasharray={value === null ? '1 17' : undefined} strokeLinecap="round" />
        {line && (
          <g className={broken ? 'crack' : undefined} key={broken ? 'broken' : 'whole'}>
            <circle cx={x} cy={y} r={ring} fill="none" stroke={ringInk} strokeWidth={5} strokeLinecap="round" strokeDasharray={broken ? '10 26 2 18' : '2 13'} />
            <rect x={x - ring - labelWidth / 2} y={y - 46} width={labelWidth} height={92} rx={22} fill={ringPaper} />
            <Words x={x - ring} y={y + 2} size={44} anchor="middle" fill={ringInk}>
              {label}
            </Words>
            <Words x={x - ring} y={y + 36} size={28} anchor="middle" thin fill={ringInk}>
              my call
            </Words>
          </g>
        )}
        {value === null && !text ? (
          <Words x={x} y={y + 22} size={64} width={2 * (r - 60)} lines={3} anchor="middle" fill={colour}>
            {ask.name}
          </Words>
        ) : (
          <>
            {inside && (
              <Words x={x} y={y - r * 0.5} size={nameSize} width={r * 1.45} anchor="middle" thin fill={BLACK}>
                {ask.name}
              </Words>
            )}
            <Words x={x} y={y + big * 0.35} size={big} anchor="middle" fill={value === null ? colour : BLACK}>
              {shown || '0'}
            </Words>
            {ask.unit && (
              <Words x={x} y={y + r * 0.63} size={clamp(r * 0.22, 30, 60)} width={r * 1.3} anchor="middle" thin fill={value === null ? colour : BLACK}>
                {ask.unit}
              </Words>
            )}
          </>
        )}
        <g transform={`translate(${x + r} ${y})`}>
          <circle r={46} fill={BLACK} stroke={colour} strokeWidth={8} />
          <path d="M-22 0H22M-12 -11L-24 0L-12 11M12 -11L24 0L12 11" fill="none" stroke={colour} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
      {!inside && value !== null && (
        <Words x={56} y={H * 0.528} size={44} width={Math.max(200, x - LARGE - 110)} lines={3}>
          {ask.name}
        </Words>
      )}
      {exact && (
        <Words x={x} y={H - 28} size={34} anchor="middle" thin>
          {exact}
        </Words>
      )}
      {doubt !== null && <Line>{`${doubt.toLocaleString('en')}, really?`}</Line>}
      {problem && <Line>{problem}</Line>}
      <Round x={W - 82} y={H - 100} sign="tick" label={doubt !== null ? 'Yes, keep it' : 'Confirm'} onTap={confirm} />
    </>
  );
}
