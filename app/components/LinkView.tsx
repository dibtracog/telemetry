'use client';

import { useMemo, useState } from 'react';
import type { When } from '../../db/insights.ts';
import type { LinkDays } from '../../db/picture.ts';
import { useGo } from './Curtain.tsx';
import { Back, fit, Pill, pillWidth, Scene, Spoken, Tap, useStage, Words } from './scene/Scene.tsx';
import { useKeys } from './scene/motion.ts';
import { BLACK, clamp, inkOf, mix, pile, rangeOf, short, WHITE } from './scene/shapes.ts';
import { percent } from './words.ts';

const NAMES: Record<When, string> = { next: 'Next day', same: 'Same day', entry: '' };

/** The gap between the groups, as short as it can be. */
function bigWords({ difference: d, groups, target, outcome }: LinkDays): string {
  if (d === null) return '?';
  const sign = groups.length > 2 ? '' : d > 0 ? '+' : d < 0 ? '−' : '';
  const size = outcome ? `${Math.round(Math.abs(d) * 100)}%` : `${short(Math.abs(d) >= 3 ? Math.round(Math.abs(d)) : Number(Math.abs(d).toFixed(1)))}${target.unit ? ` ${target.unit}` : ''}`;
  return `${sign}${size}${outcome ? ` ${outcome.name}` : ''}${groups.length > 2 ? ' apart' : ''}`;
}

type Props = { theory: number; views: LinkDays[]; /** The other things this theory predicts from the same clue. */ others: number[] };

function Close({ theory, views, others }: Props) {
  const { W, H, small } = useStage();
  const go = useGo();
  const [when, setWhen] = useState<When>(views[0].when);
  const view = views.find((v) => v.when === when) ?? views[0];
  const { clue, target, groups, stage, outcome } = view;
  const colour = inkOf(clue.colour);
  const proven = stage === 'link';
  const back = (): void => go(`/theory/${theory}`);
  const swap = (): void => go(`/theory/${theory}/link/${clue.id}?target=${others[0]}`);
  useKeys((event) => {
    if (event.key === 'Escape' || event.key === 'Backspace') back();
    else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && views.length > 1 && !event.repeat) setWhen(views.find((v) => v.when !== view.when)!.when);
    else return;
    event.preventDefault();
  });

  const R = 330;
  const [low, high] = [H * 0.335, H * 0.755];
  const from = R + 62;
  const column = (W - 2 * from) / groups.length;
  const spots = groups.map((_, i) => from + column * (i + 0.5));

  const drawn = useMemo(() => {
    const all = groups.flatMap((g) => g.values);
    const [min, max] = outcome ? [0, 1] : rangeOf(all);
    const place = (v: number): number => (max === min ? mix(low, high, 0.5) : mix(high, low, clamp((v - min) / (max - min), 0, 1)));
    // Dots get smaller until the widest pile fits its column.
    for (const size of [27, 23, 19, 15, 12, 9, 7, 5]) {
      if (outcome) {
        const across = Math.max(1, Math.floor((column - 40) / size));
        const wide = Math.min(across, Math.max(5, Math.ceil(Math.sqrt(Math.max(...groups.map((g) => g.values.length)) * 0.8))));
        if (Math.ceil(Math.max(...groups.map((g) => g.values.length)) / wide) * size > high - low && size > 5) continue;
        return {
          size,
          place,
          dots: groups.map((g) => {
            const yes = g.values.filter((v) => v === outcome.value).length;
            return g.values.map((_, i) => ({ x: ((i % wide) - (wide - 1) / 2) * size, y: high - (Math.floor(i / wide) + 0.5) * size, on: i < yes }));
          }),
        };
      }
      const piles = groups.map((g) => pile(g.values, place, size));
      if (size > 5 && piles.some((p) => p.some((d) => Math.abs(d.x) > column / 2 - 24))) continue;
      return { size, place, dots: piles.map((p) => p.map((d) => ({ ...d, on: true }))) };
    }
    return { size: 5, place, dots: [] };
  }, [groups, outcome, column, low, high]);

  const inks = groups.map((_, i) => (groups.length === 2 && i === 1 ? WHITE : colour));
  const big = bigWords(view);
  const fitted = fit(big, W - 300, 150, 60, 1);
  const lines = !outcome && groups.length === 2 && groups[0].mean !== null && groups[1].mean !== null ? [drawn.place(groups[0].mean), drawn.place(groups[1].mean)] : null;
  const said = groups.map((g) => `${g.name}: ${g.values.length} ${g.values.length === 1 ? 'time' : 'times'}${g.mean === null ? '' : outcome ? `, ${percent(g.mean)} ${outcome.name}` : `, ${short(Number(g.mean.toFixed(1)))} on average`}`).join('. ');
  const total = pillWidth(NAMES.next, small) + pillWidth(NAMES.same, small) + 20;

  return (
    <>
      <circle cx={24} cy={H * 0.52} r={R} fill={proven ? colour : BLACK} stroke={colour} strokeWidth={6} />
      <Words x={178} y={H * 0.52 + 26} size={84} width={300} lines={2} anchor="middle" fill={proven ? BLACK : colour}>
        {clue.name}
      </Words>
      <Tap label={others.length ? `${target.name}. Show another result` : target.name} onTap={swap} disabled={!others.length} style={{ opacity: 1 }}>
        <circle cx={W - 24} cy={H * 0.52} r={R} fill={WHITE} />
        <Words x={W - 178} y={H * 0.52 + 26} size={84} width={300} lines={2} anchor="middle" fill={BLACK}>
          {target.name}
        </Words>
      </Tap>

      <text x={W / 2} y={H * 0.155 + fitted.size * 0.14} textAnchor="middle" fontSize={fitted.size} fontWeight={700} letterSpacing={fitted.size * -0.035} fill={proven ? WHITE : 'none'} stroke={proven ? 'none' : WHITE} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">
        {big}
      </text>
      {!proven && (
        <Words x={W / 2} y={H * 0.248} size={42} thin anchor="middle">
          {view.difference === null ? 'too early' : 'not sure yet'}
        </Words>
      )}

      <g key={when} className="appear">
        {drawn.dots.map((dots, i) => (
          <g key={groups[i].name} fill={inks[i]}>
            {dots.map((d, j) => (
              <circle key={j} cx={spots[i] + d.x} cy={d.y} r={drawn.size * (d.on ? 0.44 : 0.38)} fill={d.on ? inks[i] : 'none'} stroke={d.on ? 'none' : inks[i]} strokeWidth={drawn.size > 12 ? 3 : 1.5} />
            ))}
          </g>
        ))}
        {!outcome &&
          groups.map((g, i) =>
            g.mean === null ? null : (
              <g key={g.name}>
                <line x1={spots[i] - Math.min(130, column / 2 - 14)} x2={spots[i] + Math.min(130, column / 2 - 14)} y1={drawn.place(g.mean)} y2={drawn.place(g.mean)} stroke={BLACK} strokeWidth={14} />
                <line x1={spots[i] - Math.min(130, column / 2 - 14)} x2={spots[i] + Math.min(130, column / 2 - 14)} y1={drawn.place(g.mean)} y2={drawn.place(g.mean)} stroke={inks[i]} strokeWidth={6} strokeLinecap="round" />
              </g>
            ),
          )}
        {lines && Math.abs(lines[0] - lines[1]) > 26 && (
          <g transform={`translate(${W / 2} 0)`} fill="none" stroke={WHITE} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round">
            <path d={`M0 ${lines[1]}V${lines[0]}M-14 ${lines[0] + (lines[0] > lines[1] ? -16 : 16)}L0 ${lines[0]}L14 ${lines[0] + (lines[0] > lines[1] ? -16 : 16)}`} />
          </g>
        )}
        {groups.map((g, i) => (
          <g key={g.name}>
            <title>{g.name}</title>
            <rect x={spots[i] - column / 2} y={H * 0.755} width={column} height={90} fill="transparent" />
            <Words x={spots[i]} y={H * 0.755 + 62} size={44} width={column - 16} anchor="middle" fill={inks[i]}>
              {outcome && g.mean !== null ? `${g.name} ${percent(g.mean)}` : g.name}
            </Words>
          </g>
        ))}
      </g>

      {views.length > 1 && (
        <g role="radiogroup" aria-label="Which day the clue is about">
          <Pill x={W / 2 - total / 2} y={H - 112} as="radio" checked={when === 'next'} solid={when === 'next'} onTap={() => setWhen('next')}>
            {NAMES.next}
          </Pill>
          <Pill x={W / 2 - total / 2 + pillWidth(NAMES.next, small) + 20} y={H - 112} as="radio" checked={when === 'same'} solid={when === 'same'} onTap={() => setWhen('same')}>
            {NAMES.same}
          </Pill>
        </g>
      )}
      <Back onTap={back} />
      <Spoken live>{`${clue.name} and ${target.name}${when === 'same' ? ' on the same day' : ''}. ${big}${proven ? '' : ', not proven yet'}. ${said}.`}</Spoken>
    </>
  );
}

/** One link up close: the days behind it, split by the clue. */
export function LinkView(props: Props) {
  return (
    <Scene inside label={`${props.views[0].clue.name} and ${props.views[0].target.name}`}>
      <Close key={props.views[0].target.id} {...props} />
    </Scene>
  );
}
