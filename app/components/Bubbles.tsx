'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { dayOf } from '../../db/days.ts';
import type { MapLink } from '../../db/insights.ts';
import type { InsideClue, InsideView } from '../../db/picture.ts';
import type { ShownCall } from '../../db/visits.ts';
import { post } from './controls.tsx';
import { useGo, type From } from './Curtain.tsx';
import { Empty } from './Garden.tsx';
import { Line, Pill, pillWidth, Round, Scene, Spoken, Tap, TreeButton, useStage, widthOf, Words, fit } from './scene/Scene.tsx';
import { easeOut, isTaken, useKeys, useRun, useSprings } from './scene/motion.ts';
import { arc, between, BLACK, clamp, COLOURS, neck, radiusFor, snap, valueFor, WHITE, type Circle } from './scene/shapes.ts';
import { callWords, percent, withItsUnit } from './words.ts';

/** Every colour has its own place, so clues never jump around. most is the largest bubble that fits there. */
const PLACES = [
  { x: 232, y: 330, most: 165 },
  { x: 458, y: 690, most: 118 },
  { x: 592, y: 172, most: 98 },
  { x: 1252, y: 606, most: 122 },
  { x: 1186, y: 214, most: 104 },
] as const;
const CENTRE = { x: 836, y: 452, r: 214 };
const LEAST = 74;

/** Sentences already waved away. If the browser won't remember, nothing breaks. */
const DISMISSED = 'telemetry-dismissed';
const recall = (key: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]') as string[];
  } catch {
    return [];
  }
};
const remember = (key: string, more: string[]): void => {
  try {
    localStorage.setItem(key, JSON.stringify([...new Set([...recall(key), ...more])].slice(-60)));
  } catch {
    // It will simply show again.
  }
};

/** The name and amount in a bubble, or next to it when they don't fit. */
export function BubbleWords({ x, y, r, name, value, ink, below = true, from = 30, to }: { x: number; y: number; r: number; name: string; value?: string; ink: { in: string; out: string }; below?: boolean; /** The sides a name beside the bubble must stay between. */ from?: number; to?: number }) {
  const { small, W } = useStage();
  const size = Math.max(small, r * 0.36);
  const thin = Math.max(small, r * 0.3);
  const inside = fit(name, r * 1.62, size, small, 2);
  const cut = inside.lines.some((l) => l.endsWith('…')) || (inside.lines.length > 1 && r < 90);
  if (!cut) {
    const two = inside.lines.length > 1;
    return (
      <>
        <Words x={x} y={value ? y - (two ? thin * 0.42 : r * 0.04) : y + inside.size * 0.34} size={size} width={r * 1.62} lines={2} anchor="middle" fill={ink.in}>
          {name}
        </Words>
        {value && (
          <Words x={x} y={y + (two ? inside.size * 0.95 + thin * 0.55 : thin * 1.12)} size={thin} width={r * 1.6} anchor="middle" thin fill={ink.in}>
            {value}
          </Words>
        )}
      </>
    );
  }
  const room = Math.min(330, 2 * Math.min(x - from, (to ?? W - 30) - x));
  const outside = fit(name, room, size, small, 2);
  return (
    <>
      {value && (
        <Words x={x} y={y + thin * 0.4} size={Math.max(size, thin)} width={r * 1.7} anchor="middle" fill={ink.in}>
          {value}
        </Words>
      )}
      <Words x={x} y={below ? y + r + outside.size * (outside.lines.length > 1 ? 1.75 : 1.15) : y - r - outside.size * (outside.lines.length > 1 ? 0.95 : 0.45)} size={size} width={room} lines={2} anchor="middle" fill={ink.out}>
        {name}
      </Words>
    </>
  );
}

/** The bubble in the middle: what I call, and how sure I am. */
function Centre({ at, name, call, waiting, when, showName, onTap }: { at: Circle; name: string; call: ShownCall | null; waiting: string; when: string; showName: boolean; onTap?: () => void }) {
  const { x, y, r } = at;
  const [sure] = useSprings([call?.sure ?? 0], undefined, 120, 18);
  const top = showName ? name : when;
  const number = call?.claim.kind === 'number';
  const words = call ? callWords(call.claim, call.options) : '';
  const big = call ? Math.min(r * 0.68, (r * 1.72 * 100) / widthOf(words, 100)) : 0;
  const face = (
    <>
      <circle cx={x} cy={y} r={r} fill={WHITE} />
      {call ? (
        <>
          <Words x={x} y={y - r * 0.44} size={40} width={r * 1.5} anchor="middle" thin fill={BLACK}>
            {top}
          </Words>
          <Words x={x} y={y + (number && call.unit ? r * 0.07 : r * 0.1) + big * 0.24} size={big} width={r * 1.76} lines={number ? 1 : 2} anchor="middle" fill={BLACK}>
            {words}
          </Words>
          {number && call.unit && (
            <Words x={x} y={y + r * 0.51} size={40} width={r * 1.5} anchor="middle" thin fill={BLACK}>
              {call.unit}
            </Words>
          )}
          <Words x={x} y={y + r * 0.8} size={40} anchor="middle" fill={BLACK}>
            {percent(call.sure)}
          </Words>
        </>
      ) : (
        <>
          <Words x={x} y={y} size={84} width={r * 1.7} lines={2} anchor="middle" fill={BLACK}>
            {name}
          </Words>
          <Words x={x} y={y + r * 0.52} size={34} width={r * 1.55} anchor="middle" thin fill={BLACK}>
            {waiting}
          </Words>
        </>
      )}
    </>
  );
  return (
    <>
      {call && <path d={arc(x, y, r + 26, sure)} fill="none" stroke={WHITE} strokeWidth={11} strokeLinecap="round" />}
      {onTap ? (
        <Tap label={`${name}: every day so far`} onTap={onTap} as="link">
          {face}
        </Tap>
      ) : (
        face
      )}
    </>
  );
}

function News({ news }: { news: string[] }) {
  const [gone, setGone] = useState<string[]>(news);
  useEffect(() => setGone(recall(DISMISSED)), []);
  const line = news.find((n) => !gone.includes(n));
  if (!line) return null;
  return (
    <Line
      key={line}
      onTap={() => {
        remember(DISMISSED, [line]);
        setGone([...gone, line]);
      }}
    >
      {line}
    </Line>
  );
}

function Inside({ view }: { view: InsideView }) {
  const { W, H, at, small } = useStage();
  const go = useGo();
  const router = useRouter();
  const [shown, setShown] = useState(0);
  const [what, setWhat] = useState<Record<number, number>>({});
  const [calls, setCalls] = useState<ShownCall[] | null>(null);
  const [problem, setProblem] = useState('');
  const hand = useRef<{ id: number; offset: number; moved: boolean; r: number; from: From } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [pulled, setPulled] = useState(0);

  const target = view.targets[Math.min(shown, view.targets.length - 1)];
  const others = view.targets.filter((t) => t !== target);
  const [sx, sy] = [W / 1440, H / 900];
  const centre: Circle = { x: CENTRE.x * sx, y: CENTRE.y * sy, r: CENTRE.r };
  const clues = view.clues.filter((c) => c.id !== target.id);
  const asking = Object.keys(what).length > 0;
  const call = asking && calls ? (calls.find((c) => c.target === target.id) ?? null) : target.call;
  const valueOf = (c: InsideClue): number | null => what[c.id] ?? c.value;

  const sizes = (c: InsideClue): [number, number] => [LEAST, PLACES[c.colour].most];
  const sizeFor = (c: InsideClue, value: number | null): number => {
    const [low, high] = sizes(c);
    if (value === null) return LEAST;
    if (c.type === 'number') return Math.min(high, radiusFor(value, c.scale, low, high));
    const steps = c.type === 'yes_no' ? 1 : c.options!.length - 1;
    return c.type === 'yes_no' ? (value ? low + (high - low) * 0.6 : low) : low + (high - low) * (0.25 + (0.6 * value) / steps);
  };
  /** What a bubble pulled to this size would mean. */
  const meaning = (c: InsideClue, r: number): number => {
    const [low, high] = sizes(c);
    if (c.type === 'number') return clamp(valueFor(r, c.scale, low, high), c.scale.min, c.scale.max * 3);
    const share = clamp((r - low) / (high - low), 0, 1);
    return c.type === 'yes_no' ? (share > 0.3 ? 1 : 0) : clamp(Math.round(((share - 0.25) / 0.6) * (c.options!.length - 1)), 0, c.options!.length - 1);
  };
  const radii = useSprings(
    clues.map((c) => (held === c.id ? clamp(pulled, LEAST * 0.9, PLACES[c.colour].most * 1.06) : sizeFor(c, valueOf(c)))),
    (i) => clues[i]?.id === held,
  );

  // While something is being pulled, only the latest question matters.
  const wanted = useRef<Record<number, number> | null>(null);
  const busy = useRef(false);
  const ask = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    while (wanted.current) {
      const mine = wanted.current;
      wanted.current = null;
      const sent = await post('/api/what-if', { theory: view.id, clues: mine });
      if (sent.ok) setCalls((sent.data as { calls: ShownCall[] }).calls);
      setProblem(sent.problem);
    }
    busy.current = false;
  };
  const suppose = (c: InsideClue, value: number): void => {
    if (view.mode === 'paused' || !view.targets.some((t) => t.call)) return;
    if (valueOf(c) === value) return;
    const next = { ...what, [c.id]: value };
    setWhat(next);
    wanted.current = next;
    void ask();
  };
  const reset = (): void => {
    wanted.current = null;
    setWhat({});
    setCalls(null);
    setProblem('');
  };

  const linkOf = (clue: number): MapLink | undefined => view.links.find((l) => l.clue === clue && l.target === target.id && l.when !== 'same');
  const openLink = (clue: number): void => go(`/theory/${view.id}/link/${clue}${target === view.targets[0] ? '' : `?target=${target.id}`}`);

  // The first time a link is proven, its bubble fills and the neck joins while you watch.
  const names = clues.filter((c) => linkOf(c.id)?.stage === 'link').map((c) => `${view.id} ${c.id} ${target.id}`);
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    const seen = recall('telemetry-proven');
    setFresh(names.filter((n) => !seen.includes(n)));
    remember('telemetry-proven', names);
  }, [names.join()]);
  const joined = easeOut(useRun(fresh.join(), 700));

  const answer = (from?: From): void => {
    if (view.mode === 'paused') return void post('/api/theories', { change: 'resume', theory: view.id }).then((sent) => (sent.ok ? router.refresh() : setProblem(sent.problem)));
    if (view.asking) go(view.pace === 'daily' ? '/today' : `/theory/${view.id}/answer`);
    void from;
  };
  const doing = view.mode === 'paused' ? 'Start again' : !view.asking ? '' : view.mode === 'clues' ? 'Give the clues' : view.pace === 'each_time' ? (target.call ? 'How did it go?' : 'It happened') : view.mode === 'ask' ? `Fill in ${view.asking.split(' ')[0]}` : view.mode === 'first' ? 'Answer today' : 'Day done';
  const leave = (from?: From): void => go(`/theory/${view.id}/tree`, { into: 'white', from });

  useKeys((event) => {
    if (event.repeat || isTaken(event)) return;
    if (event.key === 'Enter' && doing) answer();
    else if (event.key === 'Escape') asking ? reset() : leave();
    else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && view.targets.length > 1 && !(event.target as HTMLElement).closest('[role=slider]')) setShown((shown + (event.key === 'ArrowRight' ? 1 : view.targets.length - 1)) % view.targets.length);
  });

  // Left open overnight, it moves on to the new day by itself.
  useEffect(() => {
    const look = (): void => {
      if (!document.hidden && dayOf(new Date()) !== view.today) window.location.reload();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [view.today]);

  const circles = clues.map((c, i): Circle => ({ x: PLACES[c.colour].x * sx, y: PLACES[c.colour].y * sy, r: radii[i] }));
  const hollow = (c: InsideClue): boolean => linkOf(c.id)?.stage !== 'link';

  const grab = (event: PointerEvent, c: InsideClue, circle: Circle): void => {
    if (event.button !== 0) return;
    const [x, y] = at(event);
    hand.current = { id: c.id, offset: circle.r - Math.hypot(x - circle.x, y - circle.y), moved: false, r: circle.r, from: event };
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent, c: InsideClue, circle: Circle): void => {
    const h = hand.current;
    if (!h || h.id !== c.id) return;
    const [x, y] = at(event);
    const r = Math.hypot(x - circle.x, y - circle.y) + h.offset;
    if (!h.moved && Math.hypot(event.clientX - h.from.clientX, event.clientY - h.from.clientY) < 6) return;
    if (view.mode === 'paused' || !target.call) return;
    h.moved = true;
    setHeld(c.id);
    setPulled(r);
    suppose(c, meaning(c, r));
  };
  const drop = (c: InsideClue): void => {
    const h = hand.current;
    hand.current = null;
    setHeld(null);
    if (h && !h.moved) openLink(c.id);
  };
  const nudge = (c: InsideClue, way: 1 | -1): void => {
    const now = valueOf(c) ?? c.scale.min;
    const most = c.type === 'number' ? c.scale.max * 3 : c.type === 'yes_no' ? 1 : c.options!.length - 1;
    suppose(c, clamp(c.type === 'number' ? snap(now + way * c.scale.step, c.scale.step) : now + way, Math.min(c.scale.min, now), most));
  };

  const waiting = view.mode === 'paused' ? 'paused' : view.mode === 'clues' ? 'clues first' : view.pace === 'daily' ? (view.age <= 2 || view.mode === 'first' ? 'first call tomorrow' : 'no call yet') : 'no call yet';
  const title = view.targets.length > 1 || view.name !== target.name ? view.name : target.name;
  const nameWidth = 330 * sx;
  const nameSize = fit(title, nameWidth, 40, small, 1).size;
  const nameShown = fit(title, nameWidth, 40, small, 1).lines[0];

  return (
    <>
      {asking ? (
        <Words x={56} y={80} size={40}>
          What if
        </Words>
      ) : (
        <>
          <Words x={56} y={80} size={nameSize}>
            {nameShown}
          </Words>
          <Words x={56} y={80 + Math.max(44, small * 1.35)} size={34} thin>
            {[view.pace === 'daily' ? `day ${view.age}` : view.age ? `${view.age} so far` : 'new', target.call && view.targets.length > 1 ? view.when : ''].filter(Boolean).join(', ')}
          </Words>
        </>
      )}

      {clues.length === 0 && (
        <>
          <line x1={centre.x - 340} y1={centre.y - 60} x2={centre.x - centre.r - 24} y2={centre.y - 38} stroke="#8a8a8a" strokeWidth={5} strokeLinecap="round" strokeDasharray="1 15" />
          <Empty spot={{ x: centre.x - 450, y: centre.y - 78, r: 98 }} label="Add a clue" onTap={() => go(`/theory/${view.id}/edit`)} />
        </>
      )}

      {/* Necks and lines go behind every bubble. */}
      {clues.map((c, i) => {
        const link = linkOf(c.id);
        const colour = COLOURS[c.colour];
        const line = between(circles[i], centre, link?.stage === 'maybe' ? 6 : 16);
        const isNew = fresh.includes(`${view.id} ${c.id} ${target.id}`);
        const path = link?.stage === 'link' ? neck(circles[i], centre, (6 + 34 * link.strength) * (isNew ? joined : 1)) : '';
        return (
          <g key={c.id} className="tap" onClick={() => openLink(c.id)} aria-hidden="true">
            {path ? <path d={path} fill={colour} /> : line && <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray={link?.stage === 'maybe' ? undefined : '1 15'} />}
            {line && <line x1={line[0][0]} y1={line[0][1]} x2={line[1][0]} y2={line[1][1]} stroke="transparent" strokeWidth={48} />}
          </g>
        );
      })}

      {clues.map((c, i) => {
        const circle = circles[i];
        const colour = COLOURS[c.colour];
        const value = valueOf(c);
        const open = hollow(c);
        const words = withItsUnit(c, value);
        const link = linkOf(c.id);
        const said = link?.stage === 'link' ? 'linked' : link?.stage === 'maybe' ? 'maybe linked' : 'no link yet';
        const isNew = fresh.includes(`${view.id} ${c.id} ${target.id}`);
        const start = sizeFor(c, c.value);
        const edge = { x: circle.x + circle.r * Math.cos(-0.35), y: circle.y + circle.r * Math.sin(-0.35) };
        return (
          <g key={c.id}>
            {what[c.id] !== undefined && what[c.id] !== c.value && <circle cx={circle.x} cy={circle.y} r={start} fill="none" stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray="1 15" />}
            <g
              role="slider"
              tabIndex={0}
              aria-label={`${c.name}, ${said}. Arrow keys ask what if. Enter shows the link.`}
              aria-valuemin={c.scale.min}
              aria-valuemax={c.scale.max}
              aria-valuenow={value ?? undefined}
              aria-valuetext={value === null ? 'not answered' : words}
              className="grab"
              onPointerDown={(event) => grab(event, c, circle)}
              onPointerMove={(event) => drag(event, c, circle)}
              onPointerUp={() => drop(c)}
              onPointerCancel={() => {
                hand.current = null;
                setHeld(null);
              }}
              onKeyDown={(event) => {
                const way = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -1 : 0;
                if (way) nudge(c, way);
                else if (event.key === 'Enter') openLink(c.id);
                else return;
                event.preventDefault();
                event.stopPropagation();
              }}
            >
              <title>{`${c.name}: ${words}`}</title>
              <circle cx={circle.x} cy={circle.y} r={circle.r} fill={open ? BLACK : colour} stroke={open || isNew ? colour : 'none'} strokeWidth={open || joined < 1 ? 5 : 0} strokeDasharray={value === null && open ? '1 15' : undefined} strokeLinecap="round" fillOpacity={isNew && !open ? joined : 1} />
              <BubbleWords x={circle.x} y={circle.y} r={circle.r} name={c.name} value={words} ink={open ? { in: colour, out: colour } : { in: isNew && joined < 0.5 ? colour : BLACK, out: colour }} below={c.colour !== 2 && c.colour !== 4} from={c.colour === 1 && doing ? 72 + pillWidth(doing, small) : 30} to={c.colour === 4 ? W - 130 : undefined} />
              {target.call && (
                <g className={`handle ${held === c.id ? 'on' : ''}`}>
                  <circle cx={edge.x} cy={edge.y} r={24} fill={BLACK} stroke={open ? colour : WHITE} strokeWidth={4} />
                  <path d="M-11 0H11M-6 -5L-12 0L-6 5M6 -5L12 0L6 5" transform={`translate(${edge.x} ${edge.y})`} fill="none" stroke={open ? colour : WHITE} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
            </g>
          </g>
        );
      })}

      <Centre key={target.id} at={centre} name={target.name} call={call} waiting={waiting} when={view.when} showName={view.targets.length > 1} onTap={() => go(`/theory/${view.id}/${target.id}`)} />
      {call && (
        <Spoken live>
          {`${asking ? 'What if. ' : ''}${call.sentence} ${percent(call.sure)} sure. ${call.reason}`}
        </Spoken>
      )}

      {others.map((t, i) => {
        const x = (others.length === 1 ? 836 : 740 + i * 192) * sx;
        const y = H - 96;
        const mine = asking && calls ? calls.find((c) => c.target === t.id) : t.call;
        return (
          <Tap key={t.id} label={`Show ${t.name}`} onTap={() => setShown(view.targets.indexOf(t))}>
            <title>{t.name}</title>
            <circle cx={x} cy={y} r={82} fill={BLACK} stroke={WHITE} strokeWidth={5} />
            <Words x={x} y={mine ? y - 14 : y + 9} size={28} width={138} lines={mine ? 1 : 2} anchor="middle" thin>
              {t.name}
            </Words>
            {mine && (
              <Words x={x} y={y + 32} size={42} width={138} anchor="middle">
                {callWords(mine.claim, mine.options)}
              </Words>
            )}
          </Tap>
        );
      })}

      <TreeButton x={W - 76} y={66} label="See the tree" onTap={() => leave({ clientX: window.innerWidth - 60, clientY: 60 })} />
      {asking ? <Round x={112} y={H - 88} sign="undo" solid={false} label="Put everything back" onTap={reset} /> : doing && <Pill x={56} y={H - 130} onTap={() => answer()}>{doing}</Pill>}
      {!asking && <Round x={W - 82} y={H - 88} r={44} sign="pencil" solid={false} thick={6} label="Change this theory" onTap={() => go(`/theory/${view.id}/edit`)} />}
      {problem ? <Line>{problem}</Line> : !asking && others.length === 0 && <News news={view.news} />}
      {!asking && others.length > 0 && view.news.length > 0 && <News news={view.news} />}
    </>
  );
}

/** Inside one theory: what I call, and the clues that lead to it. */
export function Bubbles({ view }: { view: InsideView }) {
  return (
    <Scene inside label={view.name}>
      <Inside view={view} />
    </Scene>
  );
}
