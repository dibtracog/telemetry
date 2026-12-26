'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as Press, type PointerEvent as Move, type ReactNode, type SVGProps } from 'react';
import { BLACK, fitWords, WHITE, type Fitted } from './shapes.ts';

/**
 * Every screen is drawn on a stage at least 1440 wide and 900 high, stretched
 * to the shape of the window. unit is how many real pixels one stage unit is.
 */
export type Stage = { W: number; H: number; unit: number; /** The smallest text, 18 real pixels. */ small: number; ink: string; paper: string; at: (event: { clientX: number; clientY: number }) => [number, number] };
const StageContext = createContext<Stage | null>(null);
export const useStage = (): Stage => useContext(StageContext)!;

const SMALLEST = 18;
export function measureStage(width: number, height: number): Pick<Stage, 'W' | 'H' | 'unit' | 'small'> {
  const shape = width / Math.max(1, height);
  const W = Math.max(1440, 900 * shape);
  const unit = width / W;
  return { W, H: W / shape, unit, small: Math.max(26, SMALLEST / unit) };
}

/** inside: black with white ink. Otherwise white with black ink. below is ordinary page under the scene. */
export function Scene({ inside = false, label, children, below }: { inside?: boolean; label: string; children: ReactNode | ((stage: Stage) => ReactNode); below?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const look = (): void => setSize({ width: box.current!.clientWidth, height: box.current!.clientHeight });
    look();
    const observer = new ResizeObserver(look);
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const stage = useMemo((): Stage | null => {
    if (!size) return null;
    const m = measureStage(size.width, size.height);
    const at = (event: { clientX: number; clientY: number }): [number, number] => {
      const rect = box.current!.getBoundingClientRect();
      return [(event.clientX - rect.left) / m.unit, (event.clientY - rect.top) / m.unit];
    };
    return { ...m, at, ink: inside ? WHITE : BLACK, paper: inside ? BLACK : WHITE };
  }, [size, inside]);
  return (
    <main className={inside ? 'inside' : undefined} aria-label={label}>
      <div ref={box} className="scene">
        {stage && (
          <StageContext.Provider value={stage}>
            <svg viewBox={`0 0 ${stage.W} ${stage.H}`} width="100%" height="100%" role="group" aria-label={label} className="appear absolute inset-0 block">
              {typeof children === 'function' ? children(stage) : children}
            </svg>
          </StageContext.Provider>
        )}
      </div>
      {below}
    </main>
  );
}

const spacing = (size: number): number => (size > 60 ? size * -0.035 : size > 30 ? -0.5 : 0);
let pen: CanvasRenderingContext2D | null = null;
export function widthOf(text: string, size: number, bold = true): number {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = `${bold ? 700 : 400} 100px Arial, Helvetica, sans-serif`;
  return (pen.measureText(text).width * size) / 100 + spacing(size) * text.length;
}
export const fit = (text: string, width: number, largest: number, smallest: number, lines = 2, bold = true): Fitted => fitWords(text, width, Math.max(largest, smallest), smallest, (t, s) => widthOf(t, s, bold), lines);

type WordsProps = { x: number; y: number; size: number; children: string; thin?: boolean; fill?: string; anchor?: 'start' | 'middle' | 'end'; /** Shrink, wrap or cut to stay within this. */ width?: number; lines?: number; opacity?: number; className?: string };
/** Text on the stage, never smaller than 18 real pixels. y is the baseline, or the middle one when it wraps. */
export function Words({ x, y, size, children, thin, fill, anchor = 'start', width, lines = 1, opacity, className }: WordsProps) {
  const { small, ink } = useStage();
  const fitted = width ? fit(children, width, size, small, lines, !thin) : { lines: [children], size: Math.max(size, small) };
  const gap = fitted.size * 1.08;
  const top = y - ((fitted.lines.length - 1) * gap) / 2;
  return (
    <text textAnchor={anchor} fontSize={fitted.size} fontWeight={thin ? 400 : 700} letterSpacing={spacing(fitted.size)} fill={fill ?? ink} opacity={opacity} className={className}>
      {fitted.lines.map((line, i) => (
        <tspan key={i} x={x} y={top + i * gap}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

type TapProps = Omit<SVGProps<SVGGElement>, 'onClick' | 'ref'> & { label: string; onTap: () => void; disabled?: boolean; as?: string };
/** Anything drawn that can be pressed: a real button to a keyboard or a screen reader. */
export function Tap({ label, onTap, disabled, as = 'button', className = '', children, ...rest }: TapProps) {
  return (
    <g
      role={as}
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={`tap ${className}`}
      onClick={() => {
        if (!disabled) onTap();
      }}
      onKeyDown={(event: Press) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ') || event.repeat) return;
        event.preventDefault();
        event.stopPropagation();
        if (!disabled) onTap();
      }}
      {...rest}
    >
      <g className="press">{children}</g>
    </g>
  );
}

/** A round-ended button with words. x is its left edge, or its right one with end. */
export function Pill({ x, y, end, children, solid = true, onTap, disabled, label, as, checked }: { x: number; y: number; end?: boolean; children: string; solid?: boolean; onTap: () => void; disabled?: boolean; label?: string; as?: string; checked?: boolean }) {
  const { ink, paper, small } = useStage();
  const size = Math.max(36, small);
  const w = widthOf(children, size) + 76;
  const left = end ? x - w : x;
  return (
    <Tap label={label ?? children} onTap={onTap} disabled={disabled} as={as} aria-checked={checked}>
      <rect x={left + 2} y={y + 2} width={w - 4} height={80} rx={40} fill={solid ? ink : paper} stroke={ink} strokeWidth={4} />
      <Words x={left + w / 2} y={y + 42 + size * 0.36} size={size} anchor="middle" fill={solid ? paper : ink}>
        {children}
      </Words>
    </Tap>
  );
}
export const pillWidth = (text: string, small: number): number => widthOf(text, Math.max(36, small)) + 76;

const SIGNS = {
  back: 'M8 -12L-6 0L8 12',
  next: 'M-10 -22L14 0L-10 22',
  tick: 'M-26 2L-8 22L26 -20',
  undo: 'M-19 -5A21 21 0 1 1 -15 15M-24 -22L-21 -2L-1 -6',
  pencil: 'M-20 20L-16 4L10 -22L22 -10L-4 16Z',
  cross: 'M-10 -10L10 10M10 -10L-10 10',
  plus: 'M-18 0H18M0 -18V18',
  data: 'M0 -15V7M-10 -2L0 8L10 -2M-14 16H14',
} as const;

/** A round button with a sign. */
export function Round({ x, y, r = 56, sign, label, onTap, solid = true, disabled, thick }: { x: number; y: number; r?: number; sign: keyof typeof SIGNS; label: string; onTap: () => void; solid?: boolean; disabled?: boolean; thick?: number }) {
  const { ink, paper } = useStage();
  return (
    <Tap label={label} onTap={onTap} disabled={disabled}>
      <circle cx={x} cy={y} r={Math.max(r, 40)} fill="transparent" />
      <circle cx={x} cy={y} r={r - 1.5} fill={solid ? ink : paper} stroke={ink} strokeWidth={r > 40 ? 4 : 3} />
      <path d={SIGNS[sign]} transform={`translate(${x} ${y})`} fill="none" stroke={solid ? paper : ink} strokeWidth={thick ?? (r > 40 ? 8 : 5)} strokeLinecap="round" strokeLinejoin="round" />
    </Tap>
  );
}

export const Back = ({ onTap, label = 'Back' }: { onTap: () => void; label?: string }) => <Round x={66} y={66} r={30} sign="back" solid={false} label={label} onTap={onTap} />;

/** Always at the top right while something can be passed over. */
export function Skip({ onTap, disabled }: { onTap: () => void; disabled?: boolean }) {
  const { W, ink } = useStage();
  return (
    <Tap label="Skip" onTap={onTap} disabled={disabled}>
      <rect x={W - 160} y={30} width={130} height={76} fill="transparent" />
      <Words x={W - 56} y={80} size={40} anchor="end" thin fill={ink}>
        Skip
      </Words>
    </Tap>
  );
}

/** The way out of a theory: a small tree, or two for the whole forest. */
export function TreeButton({ x, y, many, label, onTap }: { x: number; y: number; many?: boolean; label: string; onTap: () => void }) {
  const { ink, paper } = useStage();
  const tree = (dx: number, k: number) => (
    <g transform={`translate(${dx} 0) scale(${k})`}>
      <line x1={0} y1={17} x2={0} y2={-2} stroke={ink} strokeWidth={4} strokeLinecap="round" />
      <circle cx={-6} cy={-3} r={7} fill={ink} />
      <circle cx={6} cy={-3} r={7} fill={ink} />
      <circle cx={0} cy={-11} r={7} fill={ink} />
    </g>
  );
  return (
    <Tap label={label} onTap={onTap} as="link">
      <circle cx={x} cy={y} r={40} fill="transparent" />
      <circle cx={x} cy={y} r={30} fill={paper} stroke={ink} strokeWidth={3} />
      <g transform={`translate(${x} ${y})`}>
        {many ? (
          <>
            {tree(-9, 0.8)}
            {tree(10, 0.62)}
          </>
        ) : (
          tree(0, 1)
        )}
      </g>
    </Tap>
  );
}

/** Something a screen reader says but nobody sees. */
export const Spoken = ({ children, live }: { children: string; live?: boolean }) => (
  <foreignObject x={0} y={0} width={1} height={1}>
    <p className="sr-only" aria-live={live ? 'polite' : undefined}>
      {children}
    </p>
  </foreignObject>
);

/** One short line at the bottom, such as a problem. In the middle, or ending at end. */
export function Line({ children, y, end, onTap }: { children: string; y?: number; end?: number; onTap?: () => void }) {
  const { W, H, paper, ink, small } = useStage();
  const size = Math.max(32, small);
  const fitted = fit(children, W - 640, size, small, 2);
  const w = Math.max(...fitted.lines.map((l) => widthOf(l, fitted.size))) + 72;
  const h = fitted.lines.length * fitted.size * 1.15 + 44;
  const middle = y ?? H - 88;
  const x = end === undefined ? W / 2 : end - w / 2;
  const body = (
    <g className="pop">
      <rect x={x - w / 2} y={middle - h / 2} width={w} height={h} rx={Math.min(44, h / 2)} fill={ink} stroke={paper} strokeWidth={5} />
      <Words x={x} y={middle + fitted.size * 0.36} size={size} width={W - 640} lines={2} anchor="middle" fill={paper}>
        {children}
      </Words>
      <Spoken live>{children}</Spoken>
    </g>
  );
  return onTap ? (
    <Tap label={`${children} Dismiss`} onTap={onTap}>
      {body}
    </Tap>
  ) : (
    <g role="alert">{body}</g>
  );
}

export type { Move };
