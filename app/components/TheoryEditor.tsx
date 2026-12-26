'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { NewClue } from '../../db/theories.ts';
import type { Ask, TheoryPage } from '../../db/visits.ts';
import { formatNumber } from '../../engine/language.ts';
import { Button, FIELD, readNumber } from './controls.tsx';
import { blank, QuestionFields, toQuestion } from './questions.tsx';

const shownValue = (q: Ask, value: number | null): string => (value === null ? 'skipped' : q.type === 'number' ? formatNumber(value) : q.type === 'yes_no' ? (value ? 'yes' : 'no') : (q.options?.[value] ?? ''));

/** "Friday 25 December" as "Fri 25 Dec", to fit a table. */
const shortDay = (title: string): string => title.replace(/^(\w{3})\w* (\d+) (\w{3})\w*$/, '$1 $2 $3');

/** A theory's own page: its clues, and the answers so far, which can be corrected. */
export function TheoryEditor({ page, shared, room }: { page: TheoryPage; shared: { id: number; name: string }[]; room: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ turn: number; q: Ask; title: string } | null>(null);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(blank('yes_no'));
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState('');
  const questions = [...page.targets, ...page.clues.filter((c) => !page.targets.some((t) => t.id === c.id))];

  const send = async (change: string, extra: object = {}): Promise<void> => {
    setProblem('');
    try {
      const response = await fetch('/api/theories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ change, theory: page.id, ...extra }) });
      if (!response.ok) return setProblem(((await response.json()) as { error?: string }).error ?? 'Something went wrong.');
      setEditing(null);
      setAdding(false);
      setStopping(false);
      setDraft(blank('yes_no'));
      router.refresh();
    } catch {
      setProblem("That wasn't saved. Check that the app is still running, then try again.");
    }
  };
  const addClue = (clue: NewClue): Promise<void> => send('add_clue', { clue });
  const save = (value: number): Promise<void> => send('correct', { turn: editing!.turn, question: editing!.q.id, value });
  const saveNumber = (): void => {
    const value = readNumber(text);
    if (value === null) setProblem('Type a number.');
    else void save(value);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (editing) setEditing(null);
      else if (adding) setAdding(false);
      else router.push(page.pace === 'daily' ? '/' : `/play/${page.id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [adding, editing, page.id, page.pace, router]);

  return (
    <div className="w-full max-w-[560px]">
      <section className="rounded-lg border border-edge/50 bg-card px-6 py-7 sm:px-10 sm:py-9">
        <h1 className="font-dial text-[34px] leading-[1.1] break-words sm:text-[40px]">{page.name}</h1>
        {page.archived && <p className="mt-3">Stopped. Everything you recorded is still here.</p>}

        <h2 className="mt-8 font-dial text-[24px]">Clues</h2>
        {!page.clues.length && <p className="mt-2 text-quiet">None yet, so I only look at your past results.</p>}
        <ul className="mt-2">
          {page.clues.map((c) => (
            <li key={c.id} className="flex items-baseline justify-between gap-4 border-b border-edge/30 py-2">
              <span className="min-w-0 break-words">{c.name}</span>
              <Button kind="quiet" className="text-[15px]" aria-label={`Remove ${c.name}`} onClick={() => void send('remove_clue', { question: c.id })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        {adding ? (
          <div className="mt-5 space-y-4">
            {shared.length > 0 && (
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-quiet">You already answer:</span>
                {shared.map((q) => (
                  <Button key={q.id} className="py-1.5 text-[15px]" onClick={() => void addClue({ existing: q.id })}>
                    {q.name}
                  </Button>
                ))}
              </div>
            )}
            <QuestionFields label="New clue" placeholder="Rain" draft={draft} onChange={setDraft} />
            <div className="flex gap-4">
              <Button kind="main" disabled={!draft.name.trim()} onClick={() => void addClue(toQuestion(draft))}>
                Add clue
              </Button>
              <Button onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          room > 0 &&
          !page.archived && (
            <Button kind="quiet" className="mt-3" onClick={() => setAdding(true)}>
              Add a clue
            </Button>
          )
        )}

        <h2 className="mt-10 font-dial text-[24px]">Your answers</h2>
        {page.entries.length ? (
          <>
            <p className="mt-1 text-quiet">Pick one to correct it. My calls stay as I made them.</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[15px]">
                <thead>
                  <tr className="text-quiet">
                    <th className="py-1 pr-4 font-normal">When</th>
                    {questions.map((q) => (
                      <th key={q.id} className="py-1 pr-4 font-normal">
                        {q.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.entries.map((entry) => (
                    <tr key={entry.turn} className="border-t border-edge/30 align-top">
                      <td className="py-1.5 pr-4 whitespace-nowrap">{shortDay(entry.title)}</td>
                      {questions.map((q) => {
                        const value = entry.answers.find((a) => a.question === q.id)?.value ?? null;
                        const hit = entry.calls.find((c) => c.question === q.id)?.hit;
                        return (
                          <td key={q.id} className="py-0.5 pr-4 whitespace-nowrap">
                            <Button
                              kind="quiet"
                              className="tabular-nums"
                              aria-label={`Correct ${q.name} on ${entry.title}, now ${shownValue(q, value)}`}
                              onClick={() => {
                                setEditing({ turn: entry.turn, q, title: entry.title });
                                setText(value === null ? '' : formatNumber(value));
                                setProblem('');
                              }}
                            >
                              {shownValue(q, value)}
                            </Button>
                            {typeof hit === 'boolean' && <span className="block pl-1 text-[13px] text-quiet">{hit ? 'I called it' : 'I missed'}</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="mt-2 text-quiet">None yet.</p>
        )}
        {editing && (
          <div className="mt-5 rounded border border-edge/50 p-4">
            <p>
              {editing.title}. {editing.q.wording}
            </p>
            {editing.q.type === 'number' ? (
              <form
                className="mt-3 flex gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveNumber();
                }}
              >
                <input autoFocus value={text} inputMode="decimal" autoComplete="off" aria-label={editing.q.wording} onChange={(event) => setText(event.target.value)} className={FIELD} />
                <Button kind="main" type="submit">
                  Save
                </Button>
              </form>
            ) : (
              <div className="mt-3 flex flex-wrap gap-3">
                {(editing.q.type === 'yes_no' ? [['Yes', 1] as const, ['No', 0] as const] : editing.q.options!.map((o, i) => [o, i] as const)).map(([name, value]) => (
                  <Button key={name} onClick={() => void save(value)}>
                    {name}
                  </Button>
                ))}
              </div>
            )}
            <Button kind="quiet" className="mt-3" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        )}
        <p role="alert" className="mt-4 min-h-6">
          {problem}
        </p>

        <div className="mt-6 border-t border-edge/40 pt-5">
          {page.archived ? (
            <Button onClick={() => void send('resume')}>Start it again</Button>
          ) : stopping ? (
            <div className="flex flex-wrap items-center gap-4">
              <span>I'll stop asking, and keep everything.</span>
              <Button onClick={() => void send('stop')}>Stop it</Button>
              <Button kind="quiet" onClick={() => setStopping(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button kind="quiet" onClick={() => setStopping(true)}>
              Stop this theory
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
