'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Ask } from '../../db/visits.ts';
import { formatNumber } from '../../engine/language.ts';
import { Button, FIELD, post, readNumber } from './controls.tsx';

export const shownValue = (q: Ask, value: number | null): string => (value === null ? 'skipped' : q.type === 'number' ? formatNumber(value) : q.type === 'yes_no' ? (value ? 'yes' : 'no') : (q.options?.[value] ?? ''));

/** Puts one recorded answer right. */
export function Correct({ theory, turn, q, title, value, onDone }: { theory: number; turn: number; q: Ask; title: string; value: number | null; onDone: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(value === null ? '' : formatNumber(value));
  const [problem, setProblem] = useState('');
  const save = async (next: number | null): Promise<void> => {
    if (next === null) return setProblem('Type a number.');
    const sent = await post('/api/theories', { change: 'correct', theory, turn, question: q.id, value: next });
    if (!sent.ok) return setProblem(sent.problem);
    router.refresh();
    onDone();
  };
  return (
    <div
      className="border-2 border-ink p-4"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onDone();
      }}
    >
      <p>
        {title}. {q.wording}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {q.type === 'number' ? (
          <form
            className="flex gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void save(readNumber(text));
            }}
          >
            <input autoFocus value={text} inputMode="decimal" autoComplete="off" aria-label={q.wording} onChange={(event) => setText(event.target.value)} className={`${FIELD} max-w-40`} />
            <Button kind="main" type="submit">
              Save
            </Button>
          </form>
        ) : (
          (q.type === 'yes_no' ? [['Yes', 1] as const, ['No', 0] as const] : q.options!.map((o, i) => [o, i] as const)).map(([name, option], i) => (
            <Button key={name} autoFocus={i === 0} onClick={() => void save(option)}>
              {name}
            </Button>
          ))
        )}
        <Button kind="quiet" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {problem && (
        <p role="alert" className="mt-3">
          {problem}
        </p>
      )}
    </div>
  );
}
