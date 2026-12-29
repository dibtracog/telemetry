'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { dayOf } from '../../db/days.ts';
import type { Grown } from '../../db/picture.ts';
import { useGo } from './Curtain.tsx';
import { Tip, useFirstVisit, useWalkthrough } from './Walkthrough.tsx';
import { Pill, pillWidth, Round, Scene, Spoken, Tap, useStage, widthOf, Words } from './scene/Scene.tsx';
import { isTaken, useKeys, useRun } from './scene/motion.ts';
import { BLACK, clamp, drawTree, planTree, WHITE } from './scene/shapes.ts';
import { leavesAt, TreePicture, useTree } from './TreePicture.tsx';
import { ageWords } from './words.ts';

/** A seed with a plus, half in the ground. */
function Seed({ x, y, r, onTap }: { x: number; y: number; r: number; onTap: () => void }) {
  return (
    <Tap data-tour="seed" label="Plant a theory" onTap={onTap} as="link">
      <ellipse cx={x} cy={y + 8} rx={r * 2} ry={r * 0.6} fill={BLACK} />
      <circle cx={x} cy={y - r * 1.05} r={r} fill={BLACK} />
      <path d={`M${x - r * 0.42} ${y - r * 1.05}H${x + r * 0.42}M${x} ${y - r * 1.47}V${y - r * 0.63}`} stroke={WHITE} strokeWidth={r * 0.16} strokeLinecap="round" />
    </Tap>
  );
}

function One({ tree, x, ground, zoom, width, open }: { tree: Grown; x: number; ground: number; zoom: number; width: number; open: number }) {
  const { H, W } = useStage();
  const go = useGo();
  const drawn = useTree(tree, Math.max(1, tree.age));
  const ink = tree.paused ? '#6b6b6b' : BLACK;
  return (
    <Tap label={`${tree.name}, ${ageWords(tree.pace, tree.age)}${tree.paused ? ', paused' : ''}`} as="link" className="still" onTap={() => go(`/theory/${tree.id}`, { into: 'black', from: { clientX: (x / W) * window.innerWidth, clientY: ((ground - 40) / H) * window.innerHeight } })}>
      <title>{`${tree.name}: ${tree.branches.map((b) => b.name).join(', ')}`}</title>
      <rect x={x - width / 2} y={Math.min(ground + drawn.top * zoom, ground - 160)} width={width} height={H - Math.min(ground + drawn.top * zoom, ground - 160)} fill="transparent" />
      <TreePicture tree={tree} drawn={drawn} age={Math.max(1, tree.age)} x={x} y={ground + 4} zoom={zoom} open={open} />
      <Words x={x} y={H - 92} size={54} width={width} anchor="middle" fill={ink}>
        {tree.name}
      </Words>
      <Words x={x} y={H - 40} size={38} anchor="middle" thin fill={ink}>
        {tree.paused ? 'paused' : ageWords(tree.pace, tree.age)}
      </Words>
    </Tap>
  );
}

export type Due = { words: string } | null;
type Props = { trees: Grown[]; due: Due; today: string; fresh: boolean };

function Ground({ trees, due, today, fresh }: Props) {
  const { W, H, small, unit } = useStage();
  const go = useGo();
  const ground = H - 180;
  const { active } = useWalkthrough();
  const plant = (): void => go('/add', { into: 'black', from: { clientX: window.innerWidth / 2, clientY: window.innerHeight * 0.75 } });

  // Each tree gets the room it needs, and everything shrinks a little before it has to scroll.
  const sizes = useMemo(() => trees.map((t) => drawTree(planTree(t.id, t.branches.length), Math.max(1, t.age), leavesAt(t, Math.max(1, t.age)))), [trees]);
  const zoom = Math.min((ground - 150) / Math.max(300, ...sizes.map((s) => -s.top)), 1.12);
  const widths = trees.map((t, i) => Math.max(2 * sizes[i].half * zoom + 44, Math.min(360, widthOf(t.name, 54) + 50), 250));
  const seed = 250;
  const total = widths.reduce((s, w) => s + w, 0) + seed;
  const spare = Math.max(0, W - total - 60);
  const gap = Math.min(110, spare / (trees.length + 1));
  const wide = total + gap * trees.length;
  const most = Math.max(0, wide + 60 - W);
  const start = most > 0 ? 30 : (W - wide) / 2;
  const [pan, setPan] = useState(0);
  const at = clamp(pan, 0, most);
  useEffect(() => {
    if (active) setPan(most);
  }, [active, most]);
  const open = useRun(fresh ? 'grow' : '', 1000);
  const hold = useRef<{ x: number; pan: number; moved: boolean } | null>(null);

  const spots = widths.reduce<number[]>((all, w, i) => [...all, i ? all[i - 1] + widths[i - 1] / 2 + gap + w / 2 : start + w / 2], []);
  const seedAt = start + wide - seed / 2;

  useKeys((event) => {
    if (event.key === 'ArrowRight') setPan(clamp(at + 240, 0, most));
    else if (event.key === 'ArrowLeft') setPan(clamp(at - 240, 0, most));
    else if (event.key === 'Enter' && !event.repeat && !isTaken(event) && due) go('/today', { into: 'black' });
  });
  useEffect(() => {
    const look = (): void => {
      if (!document.hidden && dayOf(new Date()) !== today) window.location.reload();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [today]);

  const guide = active && (
    <Tip target='[data-tour="seed"]' title="Plant a theory">
      Tap the highlighted + to start. A theory is something you want to predict, like whether you’ll read tomorrow.
    </Tip>
  );

  if (!trees.length)
    return (
      <>
        <Words x={56} y={80} size={40}>
          Telemetry
        </Words>
        <rect x={0} y={ground - 20} width={W} height={8} fill={BLACK} />
        <Words x={W / 2} y={H * 0.37} size={150} anchor="middle">
          Plant one
        </Words>
        {guide}
        <Seed x={W / 2} y={ground - 20} r={96} onTap={plant} />
        <Round x={W - 82} y={66} r={30} sign="data" solid={false} thick={4} label="Your data" onTap={() => go('/data')} />
      </>
    );
  return (
    <>
      <rect
        x={0}
        y={0}
        width={W}
        height={H}
        fill="transparent"
        className={most ? 'grab' : undefined}
        onWheel={(event) => setPan(clamp(at + (event.deltaX + event.deltaY) / unit, 0, most))}
        onPointerDown={(event) => {
          hold.current = { x: event.clientX, pan: at, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (hold.current) setPan(clamp(hold.current.pan - (event.clientX - hold.current.x) / unit, 0, most));
        }}
        onPointerUp={() => (hold.current = null)}
      />
      <rect x={0} y={ground} width={W} height={8} fill={BLACK} />
      <g onWheel={(event) => setPan(clamp(at + (event.deltaX + event.deltaY) / unit, 0, most))}>
        {trees.map((t, i) => {
          const x = spots[i] - at;
          // Only what is in view gets drawn. Tabbing to a tree further on brings it in.
          const seen = x + widths[i] / 2 > -40 && x - widths[i] / 2 < W + 40;
          return (
            <g key={t.id} onFocus={() => setPan(clamp(x < widths[i] / 2 || x > W - widths[i] / 2 ? spots[i] - W / 2 : at, 0, most))}>
              {seen ? <One tree={t} x={x} ground={ground} zoom={zoom} width={widths[i]} open={open} /> : <g role="link" tabIndex={0} aria-label={t.name} />}
            </g>
          );
        })}
        <Seed x={seedAt - at} y={ground} r={46} onTap={plant} />
      </g>
      <Words x={56} y={80} size={40}>
        Telemetry
      </Words>
      {due && (
        <Pill x={W - 134 - pillWidth(due.words, small)} y={24} onTap={() => go('/today', { into: 'black', from: { clientX: window.innerWidth - 200, clientY: 50 } })}>
          {due.words}
        </Pill>
      )}
      <Round x={W - 82} y={66} r={30} sign="data" solid={false} thick={4} label="Your data" onTap={() => go('/data')} />
      {guide}
      <Spoken>{`${trees.length} ${trees.length === 1 ? 'theory' : 'theories'}.`}</Spoken>
    </>
  );
}

/** Home: every theory is a tree. */
export function Forest(props: Props) {
  useFirstVisit(props.trees.length === 0);
  return (
    <Scene label="Your theories">
      <Ground {...props} />
    </Scene>
  );
}
