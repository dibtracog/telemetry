'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { TheoryMap } from '../../db/insights.ts';
import type { Ask, TheoryPage } from '../../db/visits.ts';
import { Button } from './controls.tsx';
import { Correct, shownValue } from './Correct.tsx';
import { MapView } from './MapView.tsx';

/** "Friday 25 December" as "Fri 25 Dec", to fit a table. */
const shortDay = (title: string): string => title.replace(/^(\w{3})\w* (\d+) (\w{3})\w*$/, '$1 $2 $3');
const H2 = 'loud text-[30px] sm:text-[38px]';

/** One theory: its map, and the answers so far, which can be corrected. */
export function Theory({ page, map }: { page: TheoryPage; map: TheoryMap }) {
  const router = useRouter();
  const [editing, setEditing] = useState<{ turn: number; q: Ask; title: string; value: number | null } | null>(null);
  const daily = page.pace === 'daily';
  const home = daily ? '/' : page.archived ? '/manage' : `/play/${page.id}`;
  const questions = [...page.targets, ...page.clues.filter((c) => !page.targets.some((t) => t.id === c.id))];

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      if (editing) setEditing(null);
      else router.push(home);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, home, router]);

  return (
    <div className="gutter mx-auto w-full max-w-[1240px] space-y-14 pt-8 pb-16">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h1 className="loud min-w-0 text-[clamp(40px,6vw,84px)]">{page.name}</h1>
          <Link prefetch={false} href={`/manage#theory-${page.id}`} className="border-2 border-current px-5 py-2.5 font-dial text-[17px] font-semibold hover:bg-well">
            Edit theory
          </Link>
        </div>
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
    </div>
  );
}
