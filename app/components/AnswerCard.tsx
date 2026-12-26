'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Ask } from '../../db/visits.ts';
import { Tap, useStage, Words } from './scene/Scene.tsx';
import { easeInOut, easeOut, useKeys, useRun, useStill } from './scene/motion.ts';
import { BLACK, clamp, crumple, mix, shade, WHITE } from './scene/shapes.ts';
import { cardWords } from './words.ts';

/** What was already answered in this visit. */
export type Slip = { name: string; words: string; colour: string; no: boolean };
type Props = { ask: Ask; colour: string; called?: number; before: number | null; title: string; slips: Slip[]; onGive: (value: number) => void; onBack: () => void };

const [CARD_W, CARD_H, BALL] = [350, 450, 104];

const Staple = ({ x, y, turn }: { x: number; y: number; turn: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${turn})`}>
    <rect x={-23} y={-1} width={46} height={8} rx={3} fill="rgba(0,0,0,.28)" />
    <rect x={-23} y={-4} width={46} height={7} rx={3} fill="#c9ccd1" />
    <rect x={-21} y={-3.2} width={42} height={2} rx={1} fill="#fff" />
  </g>
);

/** A crumpled ball lying in the bin. */
const Ball = ({ x, y, r, colour, seed }: { x: number; y: number; r: number; colour: string; seed: number }) => (
  <g transform={`translate(${x} ${y})`}>
    {crumple(CARD_W, CARD_H, r, 1, seed).map((f, i) => (
      <polygon key={i} points={f.points} fill={shade(colour, f.light)} stroke={shade(colour, f.light)} strokeWidth={1.2} strokeLinejoin="round" />
    ))}
  </g>
);

/** Yes or no: right staples the card to today's sheet, left crumples it and throws it away. Both are kept as answers. */
export function AnswerCard({ ask, colour, called, before, title, slips, onGive, onBack }: Props) {
  const { W, H, unit } = useStage();
  const still = useStill();
  const [dx, setDx] = useState(0);
  const [chosen, setChosen] = useState<0 | 1 | null>(null);
  const start = useRef<number | null>(null);
  const from = useRef(0);
  const done = useRef(false);
  const t = useRun(chosen === null ? '' : `${chosen}`, chosen ? 520 : 660);

  const finish = (): void => {
    if (chosen === null || done.current) return;
    done.current = true;
    onGive(chosen);
  };
  useEffect(() => {
    if (chosen !== null && (t >= 1 || still)) finish();
  });
  const choose = (value: 0 | 1): void => {
    if (chosen !== null) return finish();
    from.current = dx;
    setChosen(value);
  };

  useKeys((event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (chosen !== null) {
      // Never make anyone wait: finish, then let the next question have this key.
      finish();
      const again = event.key;
      if (/^[0-9a-z.,-]$/i.test(again)) setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: again, bubbles: true })), 30);
    } else if (key === 'y' || key === 'arrowright') choose(1);
    else if (key === 'n' || key === 'arrowleft') choose(0);
    else if (key === 'backspace') onBack();
    else if (key === 'enter' && before !== null && !(event.target as HTMLElement).closest('[role=button]')) choose(before as 0 | 1);
    else return;
    event.preventDefault();
  });

  const [cx, cy] = [W * 0.415, H * 0.475];
  const sheet = { x: W - 500, y: H * 0.165 };
  const bin = { x: W * 0.115, y: H * 0.72 };
  const slot = { x: sheet.x + 235, y: H * 0.72, scale: 0.72, turn: -4 };

  // Where the card is right now.
  let [x, y, turn, scale, fold, lift] = [cx + dx, cy + Math.abs(dx) * 0.04, dx * 0.028, 1, 0, 1];
  if (chosen === 1) {
    const m = easeInOut(clamp(t / 0.5, 0, 1));
    [x, y, turn, scale] = [mix(cx + from.current, slot.x, m), mix(cy, slot.y, m) - Math.sin(Math.PI * m) * 40, mix(from.current * 0.028, slot.turn, m), mix(1, slot.scale, m)];
  } else if (chosen === 0) {
    fold = clamp(t / 0.55, 0, 1);
    const m = clamp((t - 0.42) / 0.58, 0, 1);
    const cardX = cx + from.current * 0.6;
    [x, y] = [mix(cardX, bin.x, m), mix(cy, bin.y - 6, m * m) - Math.sin(Math.PI * m) * 150];
    turn = mix(from.current * 0.028, -200, m);
    lift = mix(1, 0.46, easeOut(m));
  }
  const press = chosen === 1 ? clamp((t - 0.5) / 0.18, 0, 1) - clamp((t - 0.72) / 0.28, 0, 1) : 0;
  const nudge = chosen === 1 && t > 0.62 ? Math.sin(clamp((t - 0.62) / 0.38, 0, 1) * Math.PI) * 9 : 0;
  const stapled = chosen === 1 && t > 0.64;
  const lean = clamp(dx / 170, -1, 1);
  const kept = slips.filter((s) => !s.no).slice(-4);
  const thrown = slips.filter((s) => s.no).slice(-3);

  const move = (event: PointerEvent): void => {
    if (start.current === null || chosen !== null) return;
    setDx((event.clientX - start.current) / unit);
  };
  const drop = (): void => {
    if (start.current === null) return;
    start.current = null;
    if (chosen !== null) return;
    if (Math.abs(dx) > 130) choose(dx > 0 ? 1 : 0);
    else setDx(0);
  };

  const words = cardWords(ask);
  const way = (value: 0 | 1) => {
    const right = value === 1;
    const px = cx + (right ? 62 : -62);
    const strong = 0.75 + 0.25 * (right ? Math.max(0, lean) : Math.max(0, -lean));
    return (
      <Tap label={`${right ? 'Yes' : 'No'}. ${ask.wording}`} onTap={() => choose(value)}>
        <rect x={right ? px - 20 : px - 300} y={H - 172} width={320} height={130} fill="transparent" />
        <g opacity={strong}>
          <path d={right ? `M${px + 146} ${H - 100}H${px + 212}M${px + 186} ${H - 126}L${px + 214} ${H - 100}L${px + 186} ${H - 74}` : `M${px - 124} ${H - 100}H${px - 190}M${px - 164} ${H - 126}L${px - 192} ${H - 100}L${px - 164} ${H - 74}`} fill="none" stroke={WHITE} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
          <Words x={px} y={H - 74} size={76} anchor={right ? 'start' : 'end'}>
            {right ? 'Yes' : 'No'}
          </Words>
          {before === value && <rect x={right ? px + 2 : px - 104} y={H - 56} width={102} height={7} rx={3} fill={colour} />}
        </g>
        {called === value && (
          <Words x={right ? px + 2 : px - 2} y={H - 22} size={30} thin anchor={right ? 'start' : 'end'}>
            my call
          </Words>
        )}
      </Tap>
    );
  };

  return (
    <g onPointerDown={() => chosen !== null && finish()}>
      <rect x={0} y={0} width={W} height={H} fill="transparent" />
      {/* Today's sheet, with everything answered so far. */}
      <g transform={`translate(${sheet.x} ${sheet.y + nudge}) rotate(2)`}>
        <path d={`M0 0H700V${H}H0Z`} fill={WHITE} />
        <Words x={44} y={86} size={52} fill={BLACK} width={400}>
          {title}
        </Words>
        {kept.map((s, i) => (
          <g key={s.name} transform={`translate(${36 + (i % 2) * 222} ${122 + Math.floor(i / 2) * 150}) rotate(${[-3, 3, 2, -2][i]})`}>
            <rect x={5} y={7} width={204} height={128} rx={6} fill="rgba(0,0,0,.16)" />
            <rect width={204} height={128} rx={6} fill={s.colour === WHITE ? BLACK : s.colour} />
            <Words x={18} y={72} size={34} width={172} fill={s.colour === WHITE ? WHITE : BLACK}>
              {s.name}
            </Words>
            <Words x={18} y={110} size={30} width={172} thin fill={s.colour === WHITE ? WHITE : BLACK}>
              {s.words}
            </Words>
            <Staple x={102} y={16} turn={[6, -8, 4, -5][i]} />
          </g>
        ))}
      </g>
      {/* The bin. */}
      <g>
        <path d={`M${bin.x - 116} ${bin.y}L${bin.x - 86} ${H - 14}H${bin.x + 86}L${bin.x + 116} ${bin.y}Z`} fill="#1d1d1d" stroke={WHITE} strokeWidth={6} strokeLinejoin="round" />
        {[-70, -23, 23, 70].map((d) => (
          <line key={d} x1={bin.x + d} y1={bin.y + 28} x2={bin.x + d * 0.76} y2={H - 34} stroke="#5a5a5a" strokeWidth={4} strokeLinecap="round" />
        ))}
        <ellipse cx={bin.x} cy={bin.y} rx={116} ry={24} fill={BLACK} stroke={WHITE} strokeWidth={6} />
        {thrown.map((s, i) => (
          <Ball key={s.name} x={bin.x + [-32, 36, 2][i]} y={bin.y - [24, 20, 52][i]} r={44} colour={s.colour === WHITE ? '#e4e4e4' : s.colour} seed={i + 3} />
        ))}
      </g>

      {chosen === null && way(0)}
      {chosen === null && way(1)}

      <g
        className="grab"
        style={{ transition: chosen === null && start.current === null ? 'transform 260ms cubic-bezier(.2,1.3,.4,1)' : undefined, transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})` }}
        onPointerDown={(event) => {
          if (event.button !== 0 || chosen !== null) return;
          start.current = event.clientX - dx * unit;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={drop}
      >
        {fold > 0 ? (
          <g transform={`scale(${lift})`}>
            {crumple(CARD_W, CARD_H, BALL, easeInOut(fold), 5).map((f, i) => (
              <polygon key={i} points={f.points} fill={shade(colour, f.light)} stroke={shade(colour, f.light)} strokeWidth={1.4} strokeLinejoin="round" />
            ))}
          </g>
        ) : (
          <>
            {chosen === 1 && <rect x={-CARD_W / 2 + 8} y={-CARD_H / 2 + 10} width={CARD_W} height={CARD_H} rx={16} fill="rgba(0,0,0,.2)" />}
            <rect x={-CARD_W / 2} y={-CARD_H / 2} width={CARD_W} height={CARD_H} rx={16} fill={colour} />
            <Words x={0} y={20} size={62} width={CARD_W - 50} lines={5} anchor="middle" fill={BLACK}>
              {words}
            </Words>
            {stapled && <Staple x={0} y={-CARD_H / 2 + 34} turn={-5} />}
          </>
        )}
      </g>

      {/* The stapler only comes in when it is needed. */}
      {chosen === 1 && t > 0.3 && t < 1 && (
        <g transform={`translate(${mix(W + 60, slot.x - 10, easeOut(clamp((t - 0.3) / 0.22, 0, 1)))} ${slot.y - CARD_H * 0.36 - 44 + press * 30}) rotate(${-10 + press * 6})`}>
          <path d="M-26 30V6C-26 -22 20 -46 90 -50C190 -56 280 -44 350 -20V38H-14C-22 38 -26 36 -26 30Z" fill="#111" stroke={WHITE} strokeWidth={3} />
          <path d="M-12 2C2 -20 50 -33 100 -36C180 -40 270 -32 350 -8" fill="none" stroke="#5f5f5f" strokeWidth={7} strokeLinecap="round" />
          <rect x={-20} y={36} width={380} height={10} rx={2} fill="#c9ccd1" />
        </g>
      )}
    </g>
  );
}
