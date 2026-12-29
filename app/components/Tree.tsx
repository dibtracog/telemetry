'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Grown } from '../../db/picture.ts';
import { Tip, useWalkthrough } from './Walkthrough.tsx';
import { useGo, type From } from './Curtain.tsx';
import { fit, Round, Scene, Spoken, Tap, TreeButton, useStage, widthOf, Words } from './scene/Scene.tsx';
import { useHint } from './scene/hints.ts';
import { isTaken, useKeys, useRun } from './scene/motion.ts';
import { BLACK, clamp, countAt, inkOf, provenAt, WHITE, type Drawn } from './scene/shapes.ts';
import { leavesAt, TreePicture, useTree } from './TreePicture.tsx';

/** Names next to their branches: the lowest ones below, the rest above, and never on top of each other. */
function labels(tree: Grown, drawn: Drawn, age: number, x: number, y: number, zoom: number, small: number, W: number): { id: number; name: string; x: number; y: number }[] {
  const size = Math.max(40, small);
  const shown = leavesAt(tree, age);
  const n = tree.branches.length;
  const placed: { left: number; right: number; y: number }[] = [];
  return tree.branches.flatMap((b, i) => {
    if (!shown[i]) return [];
    const head = drawn.heads[i];
    const low = n > 2 && (i === 0 || i === n - 1);
    const name = fit(b.name, 260, size, small, 1).lines[0];
    const half = widthOf(name, size) / 2;
    // On a sprout the lowest names go beside their leaves, where the stem can't cross them.
    const beside = low && age < 9;
    let cx = clamp(x + (beside ? (i ? head.right : head.left) * zoom + (i ? 1 : -1) * (half + 18) : ((head.left + head.right) / 2) * zoom), half + 30, W - half - 30);
    let cy = beside ? y + ((head.top + head.bottom) / 2) * zoom + size * 0.34 : low ? y + head.bottom * zoom + size * 1.05 : y + head.top * zoom - size * 0.45;
    const last = placed.at(-1);
    if (!low && last && cx - half < last.right + 24 && Math.abs(cy - last.y) < size && last.right + 24 + half - cx < 150) cx = clamp(last.right + 24 + half, half + 30, W - half - 30);
    while (placed.some((p) => cx - half < p.right + 16 && cx + half > p.left - 16 && Math.abs(cy - p.y) < size)) cy += (low ? 1 : -1) * size * 0.35;
    cy = clamp(cy, 60 + size * 0.5, y - 24);
    // The lowest names keep clear of the trunk.
    if (low && !beside) cx = i ? Math.max(cx, x + half + 44) : Math.min(cx, x - half - 44);
    placed.push({ left: cx - half, right: cx + half, y: cy });
    return [{ id: b.id, name, x: cx, y: cy }];
  });
}

function Growing({ tree, fresh }: { tree: Grown; fresh: boolean }) {
  const { W, H, small, at } = useStage();
  const go = useGo();
  const { active, setActive } = useWalkthrough();
  const forest = () => {
    setActive(false);
    go('/forest');
  };
  const last = Math.max(1, tree.age);
  const [age, setAge] = useState(last);
  const [held, setHeld] = useState(false);
  const track = useRef(false);
  const open = useRun(fresh ? 'grow' : '', 260 + tree.branches.length * 160);

  const ground = H - 192;
  const x = W * 0.605;
  const now = useTree(tree, last);
  const drawn = useTree(tree, age);
  const zoom = useMemo(() => Math.min((ground - 128) / -now.top, (W - x - 44) / now.half, (x - 420) / now.half, 2.5), [ground, now, W, x]);
  const enter = (from?: From): void => go(`/theory/${tree.id}`, { into: 'black', from: from ?? { clientX: (x / W) * window.innerWidth, clientY: ((ground - 60) / H) * window.innerHeight } });

  const [from, to] = [92, W - 230];
  const place = (a: number): number => (last === 1 ? to : from + ((a - 1) / (last - 1)) * (to - from));
  const line = H - 84;
  const pull = (event: PointerEvent): void => {
    if (last > 1) setAge(clamp(1 + ((at(event)[0] - from) / (to - from)) * (last - 1), 1, last));
  };
  const step = (by: number): void => setAge((a) => clamp(Math.round(a) + by, 1, last));
  useKeys((event) => {
    if (event.key === 'ArrowLeft') step(event.shiftKey ? -10 : -1);
    else if (event.key === 'ArrowRight') step(event.shiftKey ? 10 : 1);
    else if (event.key === 'Home') setAge(1);
    else if (event.key === 'End') setAge(last);
    else if (event.repeat || isTaken(event)) return;
    else if (event.key === 'Enter') enter();
    else if (event.key === 'Escape') forest();
    else return;
    event.preventDefault();
  });

  const [hint, known] = useHint([
    { key: 'leaves', text: 'One leaf for each answer. Outlined ones: not proven yet', when: !tree.paused && tree.branches.some((b) => b.colour !== undefined && !provenAt(b.proven, last)) },
    { key: 'time', text: 'Drag to see it grow', when: last > 2 },
  ]);
  useEffect(() => {
    if (age !== last) known('time');
  }, [age, last, known]);

  const whole = tree.pace === 'daily' ? Math.round(age) : tree.age === 0 ? 0 : Math.round(age);
  const unit = tree.pace === 'daily' ? (whole === 1 ? 'day' : 'days') : whole === 1 ? 'time' : 'times';
  const digits = String(whole);
  const size = Math.min(300, (340 * 100) / widthOf(digits, 100));
  const title = fit(tree.name, W * 0.3, 40, small, 1).lines[0];
  const tags = labels(tree, drawn, age, x, ground, zoom, small, W);
  const marks = tree.branches.filter((b) => b.colour !== undefined && b.proven.length > 0);

  return (
    <>
      <Words x={56} y={80} size={40}>
        {title}
      </Words>
      <Words x={46} y={H * 0.46} size={size}>
        {digits}
      </Words>
      <Words x={60} y={H * 0.46 + 88} size={72} thin>
        {unit}
      </Words>
      {tree.paused && (
        <Words x={60} y={H * 0.46 + 150} size={40} thin>
          paused
        </Words>
      )}
      <rect x={0} y={ground} width={W} height={8} fill={BLACK} />
      <Tap label={`Go inside ${tree.name}`} onTap={() => enter()} as="link" className="still">
        <TreePicture tree={tree} drawn={drawn} age={age} x={x} y={ground + 4} zoom={zoom} open={open} />
      </Tap>
      {tags.map((t) => (
        <Words key={t.id} x={t.x} y={t.y} size={40} anchor="middle">
          {t.name}
        </Words>
      ))}
      <Spoken>{`${tree.name}, ${digits} ${unit}. ${tree.branches.map((b) => `${b.name}: ${countAt(b.leaves, age)} answers, ${b.proven.some(([a, z]) => age >= a && (z === null || age < z)) ? 'proven' : 'not proven yet'}`).join('. ')}.`}</Spoken>

      {hint && (
        <Words x={last > 1 ? (from + to) / 2 : W * 0.605} y={ground + 50} size={30} anchor="middle" thin fill="#6b6b6b" className="appear">
          {hint.text}
        </Words>
      )}
      {last > 1 && (
        <g
          role="slider"
          tabIndex={0}
          aria-label="Time. Drag to see the tree at any age."
          aria-valuemin={1}
          aria-valuemax={last}
          aria-valuenow={whole}
          aria-valuetext={`${digits} ${unit}`}
          className="grab"
          onPointerDown={(event) => {
            track.current = true;
            setHeld(true);
            event.currentTarget.setPointerCapture(event.pointerId);
            pull(event);
          }}
          onPointerMove={(event) => track.current && pull(event)}
          onPointerUp={() => {
            track.current = false;
            setHeld(false);
          }}
          onPointerCancel={() => {
            track.current = false;
            setHeld(false);
          }}
        >
          <rect x={from - 40} y={line - 44} width={to - from + 80} height={88} fill="transparent" />
          <line x1={from} y1={line} x2={to} y2={line} stroke="#d9d9d9" strokeWidth={10} strokeLinecap="round" />
          <line x1={from} y1={line} x2={place(age)} y2={line} stroke={BLACK} strokeWidth={10} strokeLinecap="round" />
          <circle cx={from} cy={line} r={13} fill={BLACK} />
          {marks.map((b) => (
            <circle key={b.id} cx={place(b.proven[0][0])} cy={line} r={16} fill={inkOf(b.colour)} stroke={WHITE} strokeWidth={4}>
              <title>{`${b.name} was proven after ${b.proven[0][0]} ${tree.pace === 'daily' ? 'days' : 'times'}`}</title>
            </circle>
          ))}
          <circle cx={place(age)} cy={line} r={held ? 44 : 40} fill={BLACK} />
          <path d="M-14 -10L-24 0L-14 10M14 -10L24 0L14 10" transform={`translate(${place(age)} ${line})`} fill="none" stroke={WHITE} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      <TreeButton x={W - 76} y={66} many label="All your theories" onTap={forest} />
      {active && fresh && (
        <Tip target='[data-tour="enter"]' title="Your tree is ready" done>
          Tap the arrow to open your theory. As you record answers, the branches will grow leaves.
        </Tip>
      )}
      <g data-tour="enter"><Round x={W - 82} y={line - 4} sign="next" label={`Go inside ${tree.name}`} onTap={() => enter()} /></g>
    </>
  );
}

export function Tree({ tree, fresh }: { tree: Grown; fresh: boolean }) {
  return (
    <Scene label={`${tree.name}, the tree`}>
      <Growing tree={tree} fresh={fresh} />
    </Scene>
  );
}
