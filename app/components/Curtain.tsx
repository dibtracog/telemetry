'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Help } from './Help.tsx';

export type From = { clientX: number; clientY: number };
type Go = (href: string, how?: { into: 'black' | 'white'; from?: From }) => void;
const GoContext = createContext<Go>(() => {});
/** Moves to another screen. Into a theory, black grows until it fills the window. On the way out it shrinks back. */
export const useGo = (): Go => useContext(GoContext);

// One line for the whole window: a message never comes back to the window that sent it.
let line: BroadcastChannel | null = null;
/** Tells every other open window that the data underneath it changed. */
export const tellOthers = (what: 'replaced' | 'added'): void => line?.postMessage(what);

const isStill = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Curtain({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [veil, setVeil] = useState<{ kind: 'cover' | 'solid' | 'reveal'; x: number; y: number } | null>(null);
  const left = useRef(path);

  // Another window brought data back. What this one shows may not exist any more, so it starts afresh.
  useEffect(() => {
    const channel = (line = new BroadcastChannel('telemetry-data'));
    channel.onmessage = ({ data }) => (data === 'replaced' ? window.location.assign('/') : router.refresh());
    return () => channel.close();
  }, [router]);

  const go = useCallback<Go>(
    (href, how) => {
      if (!how || isStill()) return router.push(href);
      const { clientX: x, clientY: y } = how.from ?? { clientX: window.innerWidth / 2, clientY: window.innerHeight * 0.7 };
      left.current = window.location.pathname;
      if (how.into === 'black') {
        setVeil({ kind: 'cover', x, y });
        // The next screen may only come in once the black covers this one.
        setTimeout(() => router.push(href), 380);
      } else {
        setVeil({ kind: 'solid', x, y });
        router.push(href);
      }
    },
    [router],
  );

  useEffect(() => {
    if (!veil) return;
    const arrived = path !== left.current;
    if (veil.kind === 'solid' && arrived) return setVeil({ ...veil, kind: 'reveal' });
    // Whatever happens, the window is never left black.
    const timer = setTimeout(() => setVeil(null), veil.kind === 'reveal' ? 360 : arrived ? 120 : 4000);
    return () => clearTimeout(timer);
  }, [veil, path]);

  return (
    <GoContext.Provider value={go}>
      {children}
      <Help path={path} />
      {veil && <div aria-hidden="true" className={`veil ${veil.kind}`} style={{ '--x': `${veil.x}px`, '--y': `${veil.y}px` } as React.CSSProperties} />}
    </GoContext.Provider>
  );
}
