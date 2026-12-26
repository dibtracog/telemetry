'use client';

import { useCallback, useEffect, useState } from 'react';

/** Hints stop by themselves: after a few visits, or as soon as you have done the thing. */
const KEY = 'telemetry-hints';
const OFTEN = 3;

function read(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function write(seen: Record<string, number>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // It will simply show again.
  }
}

export type Hint = { key: string; text: string; /** Can it be done on this screen right now? */ when: boolean };

/** One hint at most for each visit to a screen, in the order given. done puts one away for good. */
export function useHint(hints: Hint[]): [hint: Hint | null, done: (key: string) => void] {
  const [shown, setShown] = useState<Hint | null>(null);
  useEffect(() => {
    const seen = read();
    const next = hints.find((h) => h.when && (seen[h.key] ?? 0) < OFTEN);
    if (!next) return;
    write({ ...seen, [next.key]: (seen[next.key] ?? 0) + 1 });
    setShown(next);
    // Chosen once, so nothing new appears while you are busy.
  }, []);
  const done = useCallback((key: string): void => {
    write({ ...read(), [key]: OFTEN });
    setShown((h) => (h?.key === key ? null : h));
  }, []);
  return [shown, done];
}
