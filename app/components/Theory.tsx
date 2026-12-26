'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { TheoryMap } from '../../db/insights.ts';
import type { NewClue } from '../../db/theories.ts';
import type { Ask, TheoryPage } from '../../db/visits.ts';
import { Button, post } from './controls.tsx';
import { Correct, shownValue } from './Correct.tsx';
import { MapView } from './MapView.tsx';
import { blank, QuestionFields, toQuestion } from './questions.tsx';

/** "Friday 25 December" as "Fri 25 Dec", to fit a table. */
const shortDay = (title: string): string => title.replace(/^(\w{3})\w* (\d+) (\w{3})\w*$/, '$1 $2 $3');
const H2 = 'loud text-[30px] sm:text-[38px]';

/** One theory: its map, its clues, and the answers so far, which can be corrected. */
export function Theory({ page, map, shared, room }: { page: TheoryPage; map: TheoryMap; shared: { id: number; name: string }[]; room: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ turn: number; q: Ask; title: string; value: number | null } | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(blank('yes_no'));
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState('');
  const daily = page.pace === 'daily';
  const home = daily ? '/' : page.archived ? '/add' : `/play/${page.id}`;
  const questions = [...page.targets, ...page.clues.filter((c) => !page.targets.some((t) => t.id === c.id))];

  const send = async (change: string, extra: object = {}): Promise<void> => {
    const sent = await post('/api/theories', { change, theory: page.id, ...extra });
    setProblem(sent.problem);
    if (!sent.ok) return;
    setAdding(false);
    setStopping(false);
    setDraft(blank('yes_no'));
    router.refresh();
  };
  const addClue = (clue: NewClue): Promise<void> => send('add_clue', { clue });

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (editing) setEditing(null);
      else if (adding) setAdding(false);
      else router.push(home);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [adding, editing, home, router]);

  return (
    <div className="gutter mx-auto w-full max-w-[1240px] space-y-14 pt-8 pb-16">
      <div>
        <h1 className="loud text-[clamp(40px,6vw,84px)]">{page.name}</h1>
        {page.archived && <p className="mt-3">Stopped. Everything you recorded is still here.</p>}
        <div className="mt-5">
          <MapView map={map} daily={daily} stopped={page.archived} />
        </div>
      </div>

      {page.entries.length > 0 && (
        <section>
          <h2 className={H2}>Your answers</h2>
          <p className="mt-1 text-quiet">Pick one to correct it. My calls stay as I made them.</p>
          {editing && (
            <div className="mt-4">
              <Correct key={`${editing.turn} ${editing.q.id}`} theory={page.id} {...editing} onDone={() => setEditing(null)} />
            </div>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b-2 border-ink align-bottom text-[15px]">
                  <th className="py-2 pr-5 font-semibold">When</th>
                  {questions.map((q) => (
                    <th key={q.id} className="py-2 pr-5 font-semibold">
                      {q.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {page.entries.map((entry) => (
                  <tr key={entry.turn} className="border-b border-edge">
                    <td className="pr-5 text-[15px] whitespace-nowrap">{shortDay(entry.title)}</td>
                    {questions.map((q) => {
                      const value = entry.answers.find((a) => a.question === q.id)?.value ?? null;
                      const hit = entry.calls.find((c) => c.question === q.id)?.hit;
                      return (
                        <td key={q.id} className="pr-5 whitespace-nowrap">
                          <Button kind="quiet" className={`min-w-11 tabular-nums ${value === null ? 'text-quiet' : 'text-you-ink'}`} aria-label={`Correct ${q.name} on ${entry.title}, now ${shownValue(q, value)}`} onClick={() => setEditing({ turn: entry.turn, q, title: entry.title, value })}>
                            {shownValue(q, value)}
                          </Button>
                          {typeof hit === 'boolean' && <span className="ml-2 text-[14px] text-quiet">{hit ? 'called it' : 'missed'}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="max-w-[720px]">
        <h2 className={H2}>Clues</h2>
        <ul className="mt-2">
          {page.clues.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-4 border-b border-edge">
              <span className="min-w-0 break-words">{c.name}</span>
              <Button kind="quiet" aria-label={`Remove ${c.name}`} onClick={() => void send('remove_clue', { question: c.id })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        {adding ? (
          <div className="mt-5 space-y-4">
            {shared.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-quiet">You already answer:</span>
                {shared.map((q) => (
                  <Button key={q.id} onClick={() => void addClue({ existing: q.id })}>
                    {q.name}
                  </Button>
                ))}
              </div>
            )}
            <QuestionFields label="New clue" placeholder="Rain" draft={draft} onChange={setDraft} />
            <div className="flex flex-wrap items-center gap-6">
              <Button kind="main" disabled={!draft.name.trim()} onClick={() => void addClue(toQuestion(draft))}>
                Add clue
              </Button>
              <Button kind="quiet" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          room > 0 &&
          !page.archived && (
            <Button className="mt-5" onClick={() => setAdding(true)}>
              Add a clue
            </Button>
          )
        )}
        {problem && (
          <p role="alert" className="mt-4 bg-ink px-4 py-2 text-canvas">
            {problem}
          </p>
        )}
      </section>

      <section className="border-t border-edge pt-5">
        {page.archived ? (
          <Button kind="main" onClick={() => void send('resume')}>
            Start it again
          </Button>
        ) : stopping ? (
          <div className="flex flex-wrap items-center gap-6">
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
      </section>
    </div>
  );
}
