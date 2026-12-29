'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { NewQuestion } from '../../db/theories.ts';
import { Tap, useStage, widthOf, Words } from './scene/Scene.tsx';
import { useSprings } from './scene/motion.ts';
import { between, BLACK, clamp, GREY, WHITE } from './scene/shapes.ts';

/** What planting and changing a theory share: bubbles in fixed places, and one of them open in the middle. */
type Type = NewQuestion['type'];
type Win = NonNullable<NewQuestion['win']>;
export type Item = {
  key: string;
  name: string;
  type: Type;
  /** You picked how it is answered, so the name no longer decides. */
  chosen: boolean;
  unit: string;
  /** Options with commas between them. */
  options: string;
  win: Win;
  /** How it is asked, when someone worded it. */
  question?: string;
  /** Words from your AI. They only fit as long as nothing about it changes. */
  ai?: { of: string; question?: string; sayings?: NewQuestion['sayings'] };
  /** One you already answer elsewhere. */
  existing?: number;
  /** One of this theory's own targets, by key. */
  own?: string;
  /** Already saved under this number. */
  id?: number;
  /** It has answers, so its unit can't change. */
  recorded?: boolean;
  alsoIn?: string[];
};

let made = 0;
export const blank = (type: Type): Item => ({ key: `new${++made}${Math.random().toString(36).slice(2, 6)}`, name: '', type, chosen: false, unit: '', options: '', win: 'none' });

/** Guesses the answer type from how something is phrased, never from what it is about. */
function guess(name: string): Type | null {
  if (/^(how (many|much|long|far|often)|number of|amount of|hours|minutes)\b/i.test(name)) return 'number';
  if (/^(did|do|does|was|were|is|am|are|have|has|had|being|feeling)\b/i.test(name)) return 'yes_no';
  return /^(which|what)\b/i.test(name) ? 'pick_one' : null;
}

export const optionsOf = (item: Item): string[] => item.options.split(',').map((o) => o.trim()).filter(Boolean);
const shape = (item: Item): string => JSON.stringify([item.name.trim().toLowerCase(), item.type, item.unit.trim(), optionsOf(item)]);
export const fromAi = (q: NewQuestion): Item => {
  const item: Item = { ...blank(q.type), name: q.name, chosen: true, unit: q.unit ?? '', options: (q.options ?? []).join(', '), win: q.win ?? 'none' };
  return { ...item, ai: { of: shape(item), question: q.question, sayings: q.sayings ?? undefined } };
};
export const toQuestion = (item: Item): NewQuestion => {
  const same = item.ai?.of === shape(item);
  return { name: item.name, type: item.type, unit: item.unit, options: optionsOf(item), win: item.type === 'pick_one' ? 'none' : item.win, question: item.question ?? (same ? item.ai!.question : undefined), sayings: same ? item.ai!.sayings : undefined };
};

export type Spot = { x: number; y: number; r: number };
/** The middle bubble, up to five clues around it, and up to two more things to predict above. */
export function places(W: number, H: number): { middle: Spot; clues: Spot[]; more: Spot[] } {
  const wide = Math.min(W / 1440, 1.22);
  const at = (x: number, y: number, r = 118): Spot => ({ x: W / 2 + (x - 720) * wide, y: (H * y) / 900, r });
  return {
    middle: { x: W / 2, y: H * 0.478, r: 230 },
    clues: [at(232, 270), at(250, 606), at(1206, 250), at(1190, 594), { x: W / 2, y: H - 104, r: 80 }],
    more: [at(500, 128, 70), at(940, 128, 70)],
  };
}

/** How something is answered, as a sign: pull, swipe or pick. */
export function TypeSign({ type, x, y, scale = 1, ink }: { type: Type; x: number; y: number; scale?: number; ink: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={ink} stroke={ink} strokeLinecap="round" strokeLinejoin="round">
      {type === 'number' && (
        <>
          <circle r={8} stroke="none" />
          <path d="M-15 0H-29M-23 -7L-30 0L-23 7M15 0H29M23 -7L30 0L23 7" fill="none" strokeWidth={5} />
        </>
      )}
      {type === 'yes_no' && (
        <>
          <rect x={-11} y={-15} width={22} height={30} rx={3} stroke="none" />
          <path d="M-22 -7L-29 0L-22 7M22 -7L29 0L22 7" fill="none" strokeWidth={5} />
        </>
      )}
      {type === 'pick_one' && (
        <g stroke="none">
          <circle cy={-11} r={8} />
          <circle cx={-13} cy={10} r={8} />
          <circle cx={13} cy={10} r={8} />
        </g>
      )}
    </g>
  );
}

/** A small cross on the edge of a bubble. */
export function Cross({ x, y, label, onTap }: { x: number; y: number; label: string; onTap: () => void }) {
  return (
    <Tap label={label} onTap={onTap}>
      <circle cx={x} cy={y} r={34} fill="transparent" />
      <circle cx={x} cy={y} r={26} fill={WHITE} stroke={BLACK} strokeWidth={4} />
      <path d="M-9 -9L9 9M9 -9L-9 9" transform={`translate(${x} ${y})`} stroke={BLACK} strokeWidth={6} strokeLinecap="round" />
    </Tap>
  );
}

/** The dotted line from a bubble towards the middle. */
export function Tie({ from, to, colour }: { from: Spot; to: Spot; colour: string }) {
  const line = between(from, to, 14);
  if (!line) return null;
  const [a, b] = line;
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray="0 15" />;
}

/** An empty place for one more. */
export function Empty({ spot, label, colour = '#8a8a8a', onTap, disabled }: { spot: Spot; label: string; colour?: string; onTap: () => void; disabled?: boolean }) {
  return (
    <Tap label={label} onTap={onTap} disabled={disabled}>
      <circle cx={spot.x} cy={spot.y} r={spot.r} fill={BLACK} stroke={colour} strokeWidth={4} strokeLinecap="round" strokeDasharray="0 13" />
      <path d={`M${spot.x - 20} ${spot.y}H${spot.x + 20}M${spot.x} ${spot.y - 20}V${spot.y + 20}`} stroke={colour} strokeWidth={6} strokeLinecap="round" />
    </Tap>
  );
}

type ClosedProps = { item: Pick<Item, 'name' | 'type' | 'existing' | 'own'>; spot: Spot; colour: string; solid?: boolean; onTap: () => void; onRemove?: () => void; label?: string; still?: boolean };
/** A named bubble. */
export function Closed({ item, spot, colour, solid, onTap, onRemove, label, still }: ClosedProps) {
  const [r] = useSprings([spot.r], undefined, 220, 16);
  const ink = solid ? BLACK : colour;
  // On a small bubble the cross sits further out, clear of the name.
  const off = spot.r > 90 ? 0.72 : 0.88;
  return (
    <g className="pop">
      <Tap label={label ?? `Change ${item.name}`} onTap={onTap} disabled={still} style={still ? { opacity: 1 } : undefined}>
        <circle cx={spot.x} cy={spot.y} r={Math.max(1, r)} fill={solid ? colour : BLACK} stroke={colour} strokeWidth={5} />
        <Words x={spot.x} y={spot.y + (spot.r > 200 ? 34 : spot.r > 90 ? 6 : 16)} size={spot.r > 200 ? 100 : spot.r > 90 ? 48 : 34} width={spot.r * 1.72} lines={2} anchor="middle" fill={ink}>
          {item.name}
        </Words>
        {spot.r > 90 && spot.r < 200 && <TypeSign type={item.type} x={spot.x} y={spot.y + spot.r * 0.56} scale={0.72} ink={ink} />}
      </Tap>
      {onRemove && <Cross x={spot.x + spot.r * off} y={spot.y - spot.r * off} label={`Remove ${item.name}`} onTap={onRemove} />}
    </g>
  );
}

const TYPES = [['number', 'A number'], ['yes_no', 'Yes or no'], ['pick_one', 'Pick one']] as const;
const WINS: Record<Type, readonly (readonly [Win, string, string])[]> = {
  number: [['higher', 'More is better', 'M0 15V-14M-12 -3L0 -15L12 -3'], ['lower', 'Less is better', 'M0 -15V14M-12 3L0 15L12 3']],
  yes_no: [['yes', 'Yes is better', 'M-14 1L-4 12L15 -12'], ['no', 'No is better', 'M-11 -11L11 11M11 -11L-11 11']],
  pick_one: [],
};

/** A text field drawn inside a bubble. */
export function Field({ x, y, width, size, value, label, placeholder, max, focus, disabled, align = 'center', onChange, onEnter, onLeave, ink }: { x: number; y: number; width: number; size: number; value: string; label: string; placeholder?: string; max: number; focus?: boolean; disabled?: boolean; align?: 'center' | 'left'; onChange: (text: string) => void; onEnter: () => void; onLeave?: () => void; ink?: string }) {
  const { small } = useStage();
  const box = useRef<HTMLInputElement>(null);
  // Focus without letting the browser scroll the scene.
  useEffect(() => {
    if (focus) box.current?.focus({ preventScroll: true });
  }, [focus]);
  const shown = value || placeholder || '';
  const fitted = clamp((size * width * 0.94) / Math.max(1, widthOf(shown, size)), small, size);
  const height = size * 1.4;
  return (
    <foreignObject x={align === 'center' ? x - width / 2 : x} y={y - height / 2} width={width} height={height}>
      <input
        ref={box}
        className="field"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        maxLength={max}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        style={{ fontSize: fitted, height, fontWeight: size > 50 ? 700 : 400, letterSpacing: fitted > 60 ? '-0.035em' : undefined, color: ink, textAlign: align }}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onLeave}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.repeat || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          onEnter();
        }}
      />
    </foreignObject>
  );
}

type OpenProps = { item: Item; spot: Spot; from?: Spot; colour: string; target: boolean; what: string; onChange: (item: Item) => void; /** Enter: on to the next one. */ onNext: () => void; children?: ReactNode };
/** One bubble, open in the middle: its name, how it is answered, and which way is better. */
export function Opened({ item, spot, from, colour, target, what, onChange, onNext, children }: OpenProps) {
  // It starts in its own place, then heads for the middle.
  const [grown, setGrown] = useState(false);
  useEffect(() => setGrown(true), []);
  const goal = grown ? spot : (from ?? spot);
  const [x, y, r] = useSprings([goal.x, goal.y, goal.r], undefined, 260, 24);
  const second = useRef<SVGGElement>(null);
  const saved = item.id !== undefined;
  const set = (change: Partial<Item>): void => onChange({ ...item, ...change });
  const [fill, ink] = target ? [colour, BLACK] : [BLACK, colour];
  const quiet = target ? '#e4e4e4' : '#2b2b2b';
  const named = item.name.trim() !== '';
  const needs = named && !saved && ((item.type === 'number' && !item.unit) || (item.type === 'pick_one' && !item.options));
  const enter = (): void => {
    const field = second.current?.querySelector('input');
    if (needs && field && document.activeElement !== field) field.focus({ preventScroll: true });
    else onNext();
  };
  const types = saved ? TYPES.filter(([t]) => t === item.type) : TYPES;
  const wins = target ? WINS[item.type] : [];
  const row = spot.y + (wins.length ? 104 : 118);
  let left = spot.x - (types.length * 84) / 2;
  return (
    <g>
      <circle cx={x} cy={y} r={Math.max(1, r)} fill={fill} stroke={colour} strokeWidth={6} />
      <Field
        x={spot.x}
        y={spot.y - (named ? 62 : 6)}
        width={400}
        size={100}
        value={item.name}
        label={what}
        placeholder={target ? 'Predict' : 'Clue'}
        max={40}
        focus
        ink={ink}
        onChange={(name) => {
          const type = saved || item.chosen ? item.type : (guess(name) ?? item.type);
          // A question that starts with the name, as the app's own do, follows it.
          const question = item.question?.startsWith(`${item.name}: `) ? name + item.question.slice(item.name.length) : item.question;
          set({ name, type, question, win: type === item.type ? item.win : 'none' });
        }}
        onEnter={enter}
      />
      {named && (
        <g ref={second} data-tour="details">
          {item.type === 'number' && (
            <>
              <Field x={spot.x} y={spot.y + 26} width={300} size={50} value={item.unit} label={`Unit of ${item.name}`} placeholder={item.recorded ? '' : 'min'} max={20} disabled={item.recorded} ink={ink} onChange={(unit) => set({ unit })} onEnter={onNext} />
              {!item.recorded && <line x1={spot.x - 70} y1={spot.y + 58} x2={spot.x + 70} y2={spot.y + 58} stroke={ink} strokeWidth={3} strokeLinecap="round" strokeDasharray="0 9" opacity={0.6} />}
            </>
          )}
          {item.type === 'pick_one' && (
            <>
              <Field x={spot.x} y={spot.y + 26} width={410} size={44} value={item.options} label={`Options of ${item.name}, with commas between`} placeholder="low, fine, great" max={200} ink={ink} onChange={(options) => set({ options })} onEnter={onNext} />
              <line x1={spot.x - 180} y1={spot.y + 58} x2={spot.x + 180} y2={spot.y + 58} stroke={ink} strokeWidth={3} strokeLinecap="round" strokeDasharray="0 9" opacity={0.6} />
            </>
          )}
          <g role="radiogroup" aria-label="How it is answered">
            {types.map(([type, name]) => {
              const cx = (left += 84) - 42;
              const on = item.type === type;
              return (
                <Tap key={type} label={name} as="radio" aria-checked={on} disabled={saved} style={saved ? { opacity: 1 } : undefined} onTap={() => set({ type, chosen: true, win: 'none' })}>
                  <title>{name}</title>
                  <circle cx={cx} cy={row} r={38} fill={on ? ink : quiet} />
                  <TypeSign type={type} x={cx} y={row} scale={0.92} ink={on ? fill : ink} />
                </Tap>
              );
            })}
          </g>
          {wins.length > 0 && (
            <g role="group" aria-label="Which way is better">
              {wins.map(([win, name, sign], i) => {
                const cx = spot.x - 36 + i * 72;
                const on = item.win === win;
                return (
                  <Tap key={win} label={name} aria-pressed={on} onTap={() => set({ win: on ? 'none' : win })}>
                    <title>{name}</title>
                    <circle cx={cx} cy={row + 78} r={28} fill={on ? ink : fill} stroke={ink} strokeWidth={4} />
                    <path d={sign} transform={`translate(${cx} ${row + 78}) scale(.85)`} fill="none" stroke={on ? fill : ink} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
                  </Tap>
                );
              })}
            </g>
          )}
        </g>
      )}
      {children}
    </g>
  );
}

/** A row of names to pick from, as many as fit. */
export function Chips({ y, left, names, ink = GREY, onPick }: { y: number; /** Where the row may begin. */ left: number; names: { key: string; name: string }[]; ink?: string; onPick: (key: string) => void }) {
  const { W, small } = useStage();
  const size = Math.max(32, small);
  const width = (name: string): number => widthOf(name, size) + 52;
  const shown: { key: string; name: string; at: number }[] = [];
  let used = 0;
  for (const n of names) {
    if (used + width(n.name) > W - left - 56) break;
    shown.push({ ...n, at: used });
    used += width(n.name) + 16;
  }
  const start = left;
  return (
    <g role="group" aria-label="You already answer these">
      {shown.map((c) => (
        <Tap key={c.key} label={`Use ${c.name}`} onTap={() => onPick(c.key)}>
          <rect x={start + c.at + 2} y={y + 2} width={width(c.name) - 4} height={64} rx={32} fill={BLACK} stroke={ink} strokeWidth={3} />
          <Words x={start + c.at + width(c.name) / 2} y={y + 34 + size * 0.36} size={size} anchor="middle">
            {c.name}
          </Words>
        </Tap>
      ))}
    </g>
  );
}
