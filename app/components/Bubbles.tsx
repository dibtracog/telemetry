'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { dayOf } from '../../db/days.ts';
import type { MapLink, whatIf } from '../../db/insights.ts';
import type { InsideClue, InsideView } from '../../db/picture.ts';
import type { ShownCall } from '../../db/visits.ts';
import { post } from './controls.tsx';
import { useGo, type From } from './Curtain.tsx';
import { Empty } from './Garden.tsx';
import { Line, Pill, pillWidth, Round, Scene, Spoken, Tap, TreeButton, useStage, widthOf, Words, fit } from './scene/Scene.tsx';
import { useHint } from './scene/hints.ts';
import { easeOut, isTaken, useKeys, useRun, useSprings } from './scene/motion.ts';
import { arc, between, BLACK, clamp, COLOURS, neck, radiusFor, snap, valueFor, WHITE, type Circle } from './scene/shapes.ts';
import { callWords, percent, sameClaim, withItsUnit } from './words.ts';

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

type Supposed = ReturnType<typeof whatIf>[number];
/** How far the middle bubble opens to explain itself. */
const OPEN = 372;
const QUIET = '#6b6b6b';

type Block = { text: string; size: number; width: number; lines: number; thin?: boolean; fill?: string };
/** Sentences under each other, as a whole centred on a spot. */
function Stack({ x, y, blocks }: { x: number; y: number; blocks: Block[] }) {
  const { small } = useStage();
  const GAP = 30;
  const fitted = blocks.map((b) => fit(b.text, b.width, b.size, small, b.lines, !b.thin));
  const heights = fitted.map((f) => f.lines.length * f.size * 1.08);
  const top = y - (heights.reduce((s, h) => s + h, 0) + GAP * (blocks.length - 1)) / 2;
  return blocks.map((b, i) => (
    <Words key={i} x={x} y={top + heights.slice(0, i).reduce((s, h) => s + h + GAP, 0) + heights[i] / 2 + fitted[i].size * 0.3} size={b.size} width={b.width} lines={b.lines} anchor="middle" thin={b.thin} fill={b.fill ?? BLACK}>
      {b.text}
    </Words>
  ));
}

const decimals = (n: number): number => String(n).split('.')[1]?.length ?? 0;

/** What I called before anything was changed. How sure I was is only shown for the very same call. */
function Before({ x, y, r, base, call }: { x: number; y: number; r: number; base: Supposed['baseline']; call: ShownCall }) {
  const top = y - r * 0.44;
  if (sameClaim(base.claim, call.claim))
    return (
      <Words x={x} y={top} size={36} width={r * 1.5} anchor="middle" thin fill={QUIET}>
        {percent(base.sure) === percent(call.sure) ? 'no change' : `was ${percent(base.sure)}`}
      </Words>
    );
  const words = callWords(base.claim, call.options);
  const { lines, size } = fit(words, r * 1.1, 46, 26, 1);
  const wide = widthOf(lines[0], size);
  const left = x - (wide + 60) / 2;
  return (
    <g key={words} className="lift">
      <Words x={left} y={top} size={size} fill={QUIET}>
        {lines[0]}
      </Words>
      <path d={`M${left + wide + 18} ${top - 14}h38m-13 -12l13 12l-13 12`} fill="none" stroke={QUIET} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

type CentreProps = { at: Circle; name: string; call: ShownCall | null; /** The call without the changes, while asking what if. */ base?: Supposed['baseline']; asking: boolean; waiting: string; when: string; showName: boolean; why: boolean; onWhy: () => void; onTap: () => void };
/** The bubble in the middle: what I call, and how sure I am. It opens to say why. */
function Centre({ at, name, call, base, asking, waiting, when, showName, why, onWhy, onTap }: CentreProps) {
  const { x, y } = at;
  const small = at.r;
  const claim = call?.claim;
  const [sure, r] = useSprings([(call?.sure ?? 0) * 100, why ? OPEN : small], undefined, 150, 22);
  // The line counts to its new place, and only swaps when the call itself turns round.
  const [line] = useSprings([claim?.kind === 'number' ? claim.line : 0], undefined, 170, 26);
  const number = claim?.kind === 'number';
  const words = !claim ? '' : claim.kind === 'number' ? callWords({ ...claim, line: Number(line.toFixed(decimals(claim.line))) }) : callWords(claim, call!.options);
  const big = claim ? Math.min(small * 0.68, (small * 1.72 * 100) / widthOf(callWords(claim, call!.options), 100)) : 0;
  const turned = claim?.kind === 'number' ? claim.side : words;
  const first = useRef(turned);
  const moved = useRef(false);
  if (turned !== first.current) moved.current = true;
  const compared = asking && base && call;
  const angle = -Math.PI / 2 + 2 * Math.PI * (base?.sure ?? 0);
  const mark = compared && sameClaim(base.claim, call.claim) && percent(base.sure) !== percent(call.sure);
  const top = showName && !asking ? name : when;
  const share = call ? percent(call.sure) : '';
  const low = small * 0.6;
  const half = Math.sqrt(small ** 2 - low ** 2);
  const sureWide = widthOf(`${share} sure`, 40);
  return (
    <>
      {/* Dotted, because a what if is only a guess about a guess. */}
      {call && <path d={arc(x, y, r + 26, sure / 100)} fill="none" stroke={WHITE} strokeWidth={11} strokeLinecap="round" strokeDasharray={asking ? '0 21' : undefined} />}
      {mark && !why && <line x1={x + (small + 12) * Math.cos(angle)} y1={y + (small + 12) * Math.sin(angle)} x2={x + (small + 40) * Math.cos(angle)} y2={y + (small + 40) * Math.sin(angle)} stroke="#8a8a8a" strokeWidth={6} strokeLinecap="round" />}
      {!why && (
        <Tap label={`${name}: every day so far`} onTap={onTap} as="link">
          <circle cx={x} cy={y} r={r} fill={WHITE} />
          {call ? (
            <>
              {compared ? (
                <Before x={x} y={y} r={small} base={base} call={call} />
              ) : (
                <Words x={x} y={y - small * 0.44} size={40} width={small * 1.5} anchor="middle" thin fill={BLACK}>
                  {top}
                </Words>
              )}
              <g key={turned} className={moved.current ? 'swap' : undefined}>
                <Words x={x} y={y + (number && call.unit ? small * 0.07 : small * 0.1) + big * 0.24} size={big} width={small * 1.76} lines={number ? 1 : 2} anchor="middle" fill={BLACK}>
                  {words}
                </Words>
              </g>
              {number && call.unit && (
                <Words x={x} y={y + small * 0.51} size={40} width={small * 1.5} anchor="middle" thin fill={BLACK}>
                  {call.unit}
                </Words>
              )}
            </>
          ) : (
            <>
              <Words x={x} y={y} size={84} width={small * 1.7} lines={2} anchor="middle" fill={BLACK}>
                {name}
              </Words>
              <Words x={x} y={y + small * 0.52} size={34} width={small * 1.55} anchor="middle" thin fill={BLACK}>
                {waiting}
              </Words>
            </>
          )}
        </Tap>
      )}
      {call && (
        <Tap label={why ? 'Close' : `${share} sure. Why?`} aria-expanded={why} aria-keyshortcuts="w" className={why ? 'still' : 'why'} onTap={onWhy}>
          {why ? (
            <>
              <circle cx={x} cy={y} r={r} fill={WHITE} />
              <g className="appear" style={{ animationDelay: '140ms' }}>
                <Stack
                  x={x}
                  y={y}
                  blocks={[
                    { text: call.sentence, size: 56, width: 540, lines: 3 },
                    ...(call.reason ? [{ text: call.reason, size: 38, width: 620, lines: 4, thin: true }] : []),
                    { text: call.dare, size: 38, width: 580, lines: 2, thin: true },
                    { text: `${share} sure: I expect to be right ${Math.round(call.sure * 100)} times in 100.`, size: 30, width: 430, lines: 2, thin: true, fill: QUIET },
                  ]}
                />
              </g>
            </>
          ) : (
            <>
              <path d={`M${x - half} ${y + low}A${small} ${small} 0 0 0 ${x + half} ${y + low}Z`} fill="transparent" />
              <Words x={x - 16} y={y + small * 0.8} size={40} anchor="middle" fill={BLACK}>
                {`${share} sure`}
              </Words>
              <path d={`M${x + sureWide / 2 - 4} ${y + small * 0.8 - 18}l10 10l10 -10`} fill="none" stroke={BLACK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
        </Tap>
      )}
    </>
  );
}

/** The comparison for those who can't see it. */
function beforeWords({ baseline: b, claim, sure, options }: Supposed): string {
  if (!sameClaim(b.claim, claim)) return `Without the change it is ${callWords(b.claim, options)}.`;
  return percent(b.sure) === percent(sure) ? 'That changes nothing.' : `Without the change I am ${percent(b.sure)} sure.`;
}

function News({ news }: { news: string[] }) {
  const { W } = useStage();
  const [gone, setGone] = useState<string[]>(news);
  useEffect(() => setGone(recall(DISMISSED)), []);
  const line = news.find((n) => !gone.includes(n));
  if (!line) return null;
  return (
    <Line
      key={line}
      end={W - 150}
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
  const [calls, setCalls] = useState<Supposed[] | null>(null);
  const [why, setWhy] = useState(false);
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
  const supposed = asking ? calls?.find((c) => c.target === target.id) : undefined;
  const call = asking && calls ? (supposed ?? null) : target.call;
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
  /** Goes up with every reset, so a late reply can't bring an old what if back. */
  const round = useRef(0);
  const ask = async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    while (wanted.current) {
      const [mine, asked] = [wanted.current, round.current];
      wanted.current = null;
      const sent = await post('/api/what-if', { theory: view.id, clues: mine });
      if (asked !== round.current) continue;
      if (sent.ok) setCalls((sent.data as { calls: Supposed[] }).calls);
      setProblem(sent.problem);
    }
    busy.current = false;
  };
  const suppose = (c: InsideClue, value: number): void => {
    if (view.mode === 'paused' || !view.targets.some((t) => t.call)) return;
    if (valueOf(c) === value) return;
    const next = { ...what, [c.id]: value };
    // Pulled back to what it was, it is no longer a what if.
    if (value === c.value) delete next[c.id];
    known('pull');
    if (!Object.keys(next).length) return reset();
    setWhat(next);
    wanted.current = next;
    void ask();
  };
  const reset = (): void => {
    wanted.current = null;
    round.current++;
    setWhat({});
    setCalls(null);
    setProblem('');
  };

  const canPull = view.mode !== 'paused' && target.call !== null;
  const [hint, known] = useHint([
    { key: 'pull', text: 'Pull a clue to ask what if', when: canPull && clues.length > 0 },
    { key: 'why', text: 'Tap how sure I am to see why', when: target.call !== null },
    { key: 'days', text: 'Tap my call to see every day', when: view.age > 2 },
    { key: 'link', text: 'Tap a clue to see its days', when: clues.length > 0 && view.age > 6 },
  ]);
  const explain = (): void => {
    known('why');
    setWhy(!why && call !== null);
  };

  const linkOf = (clue: number): MapLink | undefined => view.links.find((l) => l.clue === clue && l.target === target.id && l.when !== 'same');
  const openLink = (clue: number): void => (known('link'), go(`/theory/${view.id}/link/${clue}${target === view.targets[0] ? '' : `?target=${target.id}`}`));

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
    else if (event.key.toLowerCase() === 'w' && call) explain();
    else if (event.key === 'Escape') why ? setWhy(false) : asking ? reset() : leave();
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
  /** The one clue whose handle shows by itself, for as long as pulling is new. */
  const shownOff = clues.find((c) => linkOf(c.id)?.stage === 'link') ?? clues[0];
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

  const waiting = asking ? 'too early to say' : view.mode === 'paused' ? 'paused' : view.mode === 'clues' ? 'clues first' : view.pace === 'daily' ? (view.age <= 2 || view.mode === 'first' ? 'first call tomorrow' : 'no call yet') : 'no call yet';
  const title = view.targets.length > 1 || view.name !== target.name ? view.name : target.name;
  const nameWidth = 330 * sx;
  const nameSize = fit(title, nameWidth, 40, small, 1).size;
  const nameShown = fit(title, nameWidth, 40, small, 1).lines[0];

  return (
    <>
      {asking ? (
        <>
          <Words x={56} y={80} size={40}>
            What if
          </Words>
          <Words x={56} y={80 + Math.max(44, small * 1.35)} size={34} width={nameWidth} thin>
            {`${target.name}${view.when ? `, ${view.when}` : ''}`}
          </Words>
        </>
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

      {/* Everything steps back while the middle explains itself. Necks and lines go behind every bubble. */}
      <g className="dims" opacity={why ? 0.2 : 1} onFocus={() => setWhy(false)}>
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
        const proof = link?.stage === 'link' ? `Proven link${link.label ? `, ${link.label}` : ''}` : link?.stage === 'maybe' ? 'Maybe linked, not proven yet' : 'No link yet';
        const isNew = fresh.includes(`${view.id} ${c.id} ${target.id}`);
        const start = sizeFor(c, c.value);
        const edge = { x: circle.x + circle.r * Math.cos(-0.35), y: circle.y + circle.r * Math.sin(-0.35) };
        return (
          <g key={c.id}>
            {what[c.id] !== undefined && what[c.id] !== c.value && <circle cx={circle.x} cy={circle.y} r={start} fill="none" stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray="1 15" />}
            <g
              role="slider"
              tabIndex={0}
              aria-label={`${c.name}. ${proof}. Arrow keys ask what if. Enter shows the link.`}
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
              <title>{`${c.name}: ${words}. ${proof}`}</title>
              <circle cx={circle.x} cy={circle.y} r={circle.r} fill={open ? BLACK : colour} stroke={open || isNew ? colour : 'none'} strokeWidth={open || joined < 1 ? 5 : 0} strokeDasharray={value === null && open ? '1 15' : undefined} strokeLinecap="round" fillOpacity={isNew && !open ? joined : 1} />
              <BubbleWords x={circle.x} y={circle.y} r={circle.r} name={c.name} value={words} ink={open ? { in: colour, out: colour } : { in: isNew && joined < 0.5 ? colour : BLACK, out: colour }} below={c.colour !== 2 && c.colour !== 4} from={c.colour === 1 && doing ? 72 + pillWidth(doing, small) : 30} to={c.colour === 4 ? W - 130 : undefined} />
              {target.call && (
                <g className={`handle ${held === c.id || (hint?.key === 'pull' && c === shownOff) ? 'on' : ''}`}>
                  <circle cx={edge.x} cy={edge.y} r={24} fill={BLACK} stroke={open ? colour : WHITE} strokeWidth={4} />
                  <path d="M-11 0H11M-6 -5L-12 0L-6 5M6 -5L12 0L6 5" transform={`translate(${edge.x} ${edge.y})`} fill="none" stroke={open ? colour : WHITE} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
            </g>
          </g>
        );
      })}

      </g>
      {why && <rect x={0} y={0} width={W} height={H} fill="transparent" onClick={() => setWhy(false)} />}

      <Centre
        key={target.id}
        at={centre}
        name={target.name}
        call={call}
        base={supposed?.baseline}
        asking={asking}
        waiting={waiting}
        when={view.when}
        showName={view.targets.length > 1}
        why={why && call !== null}
        onWhy={explain}
        onTap={() => {
          known('days');
          go(`/theory/${view.id}/${target.id}`);
        }}
      />
      {call && (
        <Spoken live>
          {`${asking ? 'What if. ' : ''}${call.sentence} ${percent(call.sure)} sure. ${call.reason}${why ? ` ${call.dare}` : ''}${supposed ? ` ${beforeWords(supposed)}` : ''}`}
        </Spoken>
      )}

      {!why && others.map((t, i) => {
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
      {problem ? <Line onTap={() => setProblem('')}>{problem}</Line> : !asking && !why && <News news={view.news} />}
      {hint && !asking && !why && !problem && !view.news.length && (
        <Words x={others.length ? (836 * sx + (others.length - 1) * 96 * sx + 90 + W - 136) / 2 : centre.x} y={H - 80} size={32} width={others.length ? 290 : 620} lines={2} anchor="middle" thin fill="#a6a6a6" className="appear">
          {hint.text}
        </Words>
      )}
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
