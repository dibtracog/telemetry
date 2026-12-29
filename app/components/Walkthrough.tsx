'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useStage } from './scene/Scene.tsx';

export const Walkthrough = createContext({ active: false, setActive: (_active: boolean): void => {} });
export const useWalkthrough = () => useContext(Walkthrough);

/** Only decide once the forest has loaded. Existing theories don't need onboarding. */
export function useFirstVisit(empty: boolean) {
  const { setActive } = useWalkthrough();
  useEffect(() => {
    try {
      if (localStorage.getItem('telemetry-tutorial-seen')) return;
      localStorage.setItem('telemetry-tutorial-seen', '1');
    } catch {
      // The ? menu still works when this browser blocks storage.
      return;
    }
    if (empty) setActive(true);
  }, [empty, setActive]);
}

type Props = {
  target: string;
  title: string;
  children: ReactNode;
  action?: string;
  onAction?: () => void;
  disabled?: boolean;
  done?: boolean;
};

/** Draw outside the SVG. The ring never intercepts clicks on the real controls. */
export function Tip({ target, title, children, action, onAction, disabled, done }: Props) {
  const { setActive } = useWalkthrough();
  const stage = useStage();
  const card = useRef<HTMLElement>(null);
  const ring = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const anchor = document.querySelector('.scene ' + target);
    const panel = card.current;
    const outline = ring.current;
    if (!anchor || !panel || !outline) return;
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const width = window.innerWidth, height = window.innerHeight;
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const w = panel.offsetWidth, h = panel.offsetHeight;
      const gap = 26;
      const clamp = (value: number, limit: number) => Math.max(10, Math.min(value, limit - 10));
      let left = clamp(x - w / 2, width - w);
      let top = clamp(y - h / 2, height - h);
      // Keep the prompt beside the entire bubble as its fields move while typing.
      const editorEdge = width / 2 + 230 * stage.unit;
      if (anchor.closest('[data-tour="editor"]') && editorEdge + gap + w < width - 10) {
        left = editorEdge + gap;
        top = clamp(height / 2 - h / 2, height - h);
      } else if (rect.top > h + gap + 10) top = rect.top - h - gap;
      else if (height - rect.bottom > h + gap + 10) top = rect.bottom + gap;
      else if (rect.left > w + gap + 10) left = rect.left - w - gap;
      else if (width - rect.right > w + gap + 10) left = rect.right + gap;
      else top = y > height / 2 ? 10 : height - h - 10;
      Object.assign(panel.style, { left: left + 'px', top: top + 'px' });
      Object.assign(outline.style, {
        left: rect.left - 8 + 'px', top: rect.top - 8 + 'px',
        width: rect.width + 16 + 'px', height: rect.height + 16 + 'px',
      });
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(anchor);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
    };
  }); // Position can change without a resize, e.g. when the forest pans.

  return createPortal(
    <>
      <div ref={ring} aria-hidden="true" className="tour-ring" />
      <aside ref={card} className="tour-card" aria-label="Guided tutorial" onKeyDown={event => event.stopPropagation()}>
        <div className="tour-row">
          <span>{done ? 'Theory saved' : 'Guided tutorial'}</span>
          <button onClick={() => setActive(false)}>{done ? 'Done' : 'Skip tutorial'}</button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2>{title}</h2>
          <p>{children}</p>
        </div>
        {action && <button className="tour-action" onClick={onAction} disabled={disabled}>{action}</button>}
      </aside>
    </>,
    document.body,
  );
}
