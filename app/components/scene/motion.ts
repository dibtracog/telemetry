'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const watch = (change: () => void): (() => void) => {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
};

/** True when Windows is set to show less motion. Everything then jumps straight to where it ends. */
export const useStill = (): boolean => useSyncExternalStore(watch, () => window.matchMedia(QUERY).matches, () => false);

/** A number each that follows its target like something on a spring. rigid ones are in someone's hand and don't lag. */
export function useSprings(targets: number[], rigid: (i: number) => boolean = () => false, stiffness = 260, damping = 20): number[] {
  const still = useStill();
  const [, redraw] = useState(0);
  const state = useRef(targets.map((x) => ({ x, v: 0 })));
  const goals = useRef(targets);
  const held = useRef(rigid);
  const frame = useRef(0);
  goals.current = targets;
  held.current = rigid;
  if (state.current.length !== targets.length) state.current = targets.map((x, i) => state.current[i] ?? { x, v: 0 });

  const step = useCallback(
    function step(last: number, now: number): void {
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      let moving = false;
      state.current.forEach((s, i) => {
        const goal = goals.current[i];
        if (held.current(i)) {
          [s.x, s.v] = [goal, 0];
          return;
        }
        // Two small steps are steadier than one large one.
        for (let k = 0; k < 2; k++) {
          s.v += ((goal - s.x) * stiffness - s.v * damping) * (dt / 2);
          s.x += s.v * (dt / 2);
        }
        if (Math.abs(goal - s.x) < 0.05 && Math.abs(s.v) < 0.5) [s.x, s.v] = [goal, 0];
        else moving = true;
      });
      redraw((n) => n + 1);
      frame.current = moving ? requestAnimationFrame((next) => step(now, next)) : 0;
    },
    [stiffness, damping],
  );

  const key = targets.join();
  useLayoutEffect(() => {
    if (still) {
      state.current = goals.current.map((x) => ({ x, v: 0 }));
      redraw((n) => n + 1);
    } else if (!frame.current) frame.current = requestAnimationFrame((now) => step(now - 16, now));
  }, [key, still, step]);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );
  return state.current.map((s) => s.x);
}

/** Runs from 0 to 1 once, in ms. Starts again when key changes. An empty key means it is over. */
export function useRun(key: string, ms: number): number {
  const still = useStill();
  const [run, setRun] = useState({ key: '', t: 1 });
  useEffect(() => {
    if (!key || still) return;
    let frame = 0;
    let from = 0;
    const tick = (now: number): void => {
      from ||= now;
      const t = Math.min(1, (now - from) / ms);
      setRun({ key, t });
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, ms, still]);
  return !key || still ? 1 : run.key === key ? run.t : 0;
}

export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Calls the newest version of a key handler, for the whole window. */
export function useKeys(onKey: (event: KeyboardEvent) => void): void {
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      latest.current(event);
    };
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);
}

/** Is a button or link already going to use this Enter or Space? */
export const isTaken = (event: KeyboardEvent): boolean => (event.key === 'Enter' || event.key === ' ') && (event.target as HTMLElement).closest('a, button, [role=button], [role=radio], [role=link], [role=slider], input, textarea') !== null;
