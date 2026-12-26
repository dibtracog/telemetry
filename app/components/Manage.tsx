'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Managed, ManagedQuestion } from '../../db/manage.ts';
import { Button, Choice, FIELD, post } from './controls.tsx';
import { blank, QuestionFields, toQuestion, WINS, type Win } from './questions.tsx';

type Send = (change: string, extra?: object) => Promise<boolean>;
const plural = (n: number, word: string): string => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

function Field({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[15px] font-semibold">{label}</span>
      {children}
      {note && <span className="mt-1 block text-[15px] text-quiet">{note}</span>}
    </label>
  );
}

/** How a question is answered, in a few words. */
function detail(q: ManagedQuestion): string {
  const how = q.type === 'yes_no' ? 'Yes or no' : q.type === 'number' ? (q.unit ? `A number of ${q.unit}` : 'A number') : q.options.join(', ');
  const win = q.win === 'none' ? '' : q.type === 'number' ? (q.win === 'higher' ? ', more is better' : ', less is better') : `, ${q.win} is better`;
  return how + win;
}

/** Everything about a question that can still change. */
function EditQuestion({ q, target, send, onDone }: { q: ManagedQuestion; target: boolean; send: Send; onDone: () => void }) {
  const [name, setName] = useState(q.name);
  const [question, setQuestion] = useState(q.wording);
  const [unit, setUnit] = useState(q.unit);
  const [options, setOptions] = useState(q.options);
  const [win, setWin] = useState<Win>(q.win);
  // A question that starts with the name, as the app's own do, follows it.
  const rename = (next: string): void => {
    if (question.startsWith(`${name}: `)) setQuestion(next + question.slice(name.length));
    setName(next);
  };
  return (
    <form
      className="my-3 max-w-[640px] space-y-4 border-2 border-ink p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (await send('edit', { question: q.id, edit: { name, question, unit, options, win } })) onDone();
      }}
    >
      <Field label="Name">
        <input autoFocus value={name} maxLength={40} autoComplete="off" onChange={(event) => rename(event.target.value)} className={FIELD} />
      </Field>
      <Field label="The question I ask">
        <input value={question} maxLength={120} autoComplete="off" onChange={(event) => setQuestion(event.target.value)} className={FIELD} />
      </Field>
      {q.type === 'number' && !q.recorded && (
        <Field label="Unit">
          <input value={unit} maxLength={20} autoComplete="off" onChange={(event) => setUnit(event.target.value)} className={FIELD} />
        </Field>
      )}
      {q.type === 'pick_one' && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-[15px] font-semibold">Options</legend>
          {options.map((o, i) => (
            <input key={i} value={o} maxLength={30} autoComplete="off" aria-label={`Option ${i + 1}`} onChange={(event) => setOptions(options.map((old, j) => (j === i ? event.target.value : old)))} className={FIELD} />
          ))}
        </fieldset>
      )}
      {target && q.type !== 'pick_one' && <Choice label="What counts as a win" options={WINS[q.type] as readonly (readonly [Win, string])[]} value={win} onChange={setWin} />}
      <div className="space-y-1 text-[15px] text-quiet">
        {q.alsoIn.length > 0 && <p>This also changes it in {q.alsoIn.join(' and ')}.</p>}
        {q.sayings && name.trim().toLowerCase() !== q.name.toLowerCase() && <p>Your AI wrote my calls for the old name, so I'll use my own words from now on.</p>}
        <p>{q.recorded ? `Your answers stay. To change ${q.type === 'number' ? 'the unit or ' : ''}how it's answered, remove it and add a new one.` : "To change how it's answered, remove it and add a new one."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <Button kind="main" type="submit" disabled={!name.trim()}>
          Save
        </Button>
        <Button kind="quiet" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function AddQuestion({ target, shared, send, onDone }: { target: boolean; shared: Managed['shared']; send: Send; onDone: () => void }) {
  const [draft, setDraft] = useState(blank(target ? 'number' : 'yes_no'));
  const add = async (extra: object): Promise<void> => {
    if (await send(target ? 'add_target' : 'add_clue', extra)) onDone();
  };
  return (
    <form
      className="mt-4 max-w-[640px] space-y-4 border-2 border-ink p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.name.trim()) void add(target ? { target: toQuestion(draft) } : { clue: toQuestion(draft) });
      }}
    >
      {!target && shared.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-quiet">You already answer:</span>
          {shared.map((q) => (
            <Button key={q.id} onClick={() => void add({ clue: { existing: q.id } })}>
              {q.name}
            </Button>
          ))}
        </div>
      )}
      <QuestionFields target={target} label={target ? 'What else to predict' : 'New clue'} placeholder={target ? 'Study' : 'Rain'} draft={draft} onChange={setDraft} />
      <div className="flex flex-wrap items-center gap-6">
        <Button kind="main" type="submit" disabled={!draft.name.trim()}>
          Add
        </Button>
        <Button kind="quiet" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** What is open inside one theory. One thing at a time, so it never gets crowded. */
type Open = { what: 'rename' | 'delete' | 'add_target' | 'add_clue' } | { what: 'edit'; id: number } | null;

function Section({ theory }: { theory: Managed }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [name, setName] = useState(theory.name);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const close = (): void => {
    setOpen(null);
    setProblem('');
  };
  const show = (next: Open): void => {
    setOpen(next);
    setProblem('');
  };
  const send: Send = async (change, extra = {}) => {
    if (busy) return false;
    setBusy(true);
    const sent = await post('/api/theories', { change, theory: theory.id, ...extra });
    setBusy(false);
    setProblem(sent.problem);
    if (sent.ok) router.refresh();
    return sent.ok;
  };

  const rows = (questions: (ManagedQuestion & { result?: boolean })[], target: boolean) => (
    <ul className="mt-1">
      {questions.map((q) => (
        <li key={q.id} className="border-b border-edge py-1">
          {open?.what === 'edit' && open.id === q.id && !q.result ? (
            <EditQuestion q={q} target={target} send={send} onDone={close} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <span className="min-w-0 break-words">
                {q.name} <span className="ml-2 text-[15px] text-quiet">{q.result ? 'The result before' : detail(q)}</span>
              </span>
              <span className="flex gap-6">
                {!q.result && (
                  <Button kind="quiet" aria-label={`Edit ${q.name}`} onClick={() => show({ what: 'edit', id: q.id })}>
                    Edit
                  </Button>
                )}
                <Button kind="quiet" aria-label={`Remove ${q.name}${target ? '' : ' as a clue'}`} onClick={() => void send(target ? 'remove_target' : 'remove_clue', { question: q.id })}>
                  Remove
                </Button>
              </span>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <section
      id={`theory-${theory.id}`}
      aria-label={theory.name}
      className="scroll-mt-6 border-t-4 border-ink pt-5"
      onKeyDown={(event) => {
        if (event.key === 'Escape') close();
      }}
    >
      {open?.what === 'rename' ? (
        <form
          className="flex flex-wrap items-center gap-x-6 gap-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await send('rename', { name })) close();
          }}
        >
          <input autoFocus value={name} maxLength={60} autoComplete="off" aria-label="Name of the theory" onChange={(event) => setName(event.target.value)} className={`${FIELD} max-w-[420px]`} />
          <Button kind="main" type="submit" disabled={!name.trim()}>
            Save
          </Button>
          <Button kind="quiet" onClick={close}>
            Cancel
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1">
          <h2 className="loud min-w-0 text-[clamp(32px,4.5vw,56px)]">{theory.name}</h2>
          <div className="flex gap-6">
            <Button
              kind="quiet"
              aria-label={`Rename ${theory.name}`}
              onClick={() => {
                setName(theory.name);
                show({ what: 'rename' });
              }}
            >
              Rename
            </Button>
            <Link prefetch={false} href={`/theory/${theory.id}`} className="flex min-h-11 items-center underline decoration-1 underline-offset-4 hover:decoration-2">
              Open map
            </Link>
          </div>
        </div>
      )}
      <p className="mt-1 text-quiet">
        {theory.stopped ? 'Stopped' : theory.pace === 'daily' ? 'Every day' : 'Now and then'}. {theory.answers ? `${plural(theory.answers, 'answer')} so far.` : 'No answers yet.'}
      </p>

      <h3 className="mt-6 font-dial text-[20px] font-semibold">What I predict</h3>
      {rows(theory.targets, true)}
      {open?.what === 'add_target' ? (
        <AddQuestion target shared={[]} send={send} onDone={close} />
      ) : (
        theory.room.targets > 0 && (
          <Button kind="quiet" onClick={() => show({ what: 'add_target' })}>
            Predict something else too
          </Button>
        )
      )}

      <h3 className="mt-6 font-dial text-[20px] font-semibold">Clues</h3>
      {theory.clues.length > 0 ? rows(theory.clues, false) : <p className="mt-1 text-quiet">None yet, so I only look at your past results.</p>}
      {open?.what === 'add_clue' ? (
        <AddQuestion target={false} shared={theory.shared} send={send} onDone={close} />
      ) : (
        theory.room.clues > 0 && (
          <Button kind="quiet" onClick={() => show({ what: 'add_clue' })}>
            Add a clue
          </Button>
        )
      )}

      {theory.removed.length > 0 && (
        <>
          <h3 className="mt-6 font-dial text-[20px] font-semibold">Removed</h3>
          <p className="text-[15px] text-quiet">I no longer ask for these here. Their answers are kept.</p>
          <ul className="mt-1">
            {theory.removed.map((q) => (
              <li key={`${q.role} ${q.id}`} className="flex flex-wrap items-center justify-between gap-x-6 border-b border-edge py-1 text-quiet">
                <span className="min-w-0 break-words">{q.name}</span>
                <Button kind="quiet" aria-label={`Put ${q.name} back`} onClick={() => void send('put_back', { question: q.id, role: q.role })}>
                  Put back
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      {problem && (
        <p role="alert" className="sticky bottom-3 z-10 mt-4 bg-ink px-4 py-2 text-canvas">
          {problem}
        </p>
      )}

      {open?.what === 'delete' ? (
        <div role="group" aria-label={`Delete ${theory.name}`} className="mt-6 max-w-[640px] border-2 border-ink p-4">
          <p className="font-semibold">Delete {theory.name} for good?</p>
          <p className="mt-1">
            {theory.answers || theory.calls ? `This removes ${plural(theory.answers, 'answer')} and ${plural(theory.calls, 'call')}.` : 'Nothing is recorded in it yet.'} Answers another theory uses are kept. A backup from just before stays in the app's data folder.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <Button onClick={() => void send('delete')} disabled={busy}>
              Delete for good
            </Button>
            <Button kind="quiet" autoFocus onClick={close}>
              Keep it
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button onClick={() => void send(theory.stopped ? 'resume' : 'stop')}>{theory.stopped ? 'Start it again' : 'Stop asking'}</Button>
          <Button onClick={() => show({ what: 'delete' })}>Delete theory</Button>
          <span className="text-[15px] text-quiet">{theory.stopped ? 'Everything you recorded is still here.' : 'Stopping keeps everything, and you can start again any time.'}</span>
        </div>
      )}
    </section>
  );
}

/** Every theory with everything about it that can be changed. */
export function Manage({ theories }: { theories: Managed[] }) {
  return (
    <div className="gutter mx-auto w-full max-w-[1000px] space-y-14 pt-8 pb-16">
      <h1 className="loud text-[clamp(40px,6vw,84px)]">{theories.length ? 'Your theories' : 'No theories yet'}</h1>
      {theories.map((t) => (
        <Section key={t.id} theory={t} />
      ))}
      <Link prefetch={false} href="/add" className="inline-block bg-you px-6 py-3 font-dial text-[19px] font-semibold text-on-you hover:brightness-110">
        New theory
      </Link>
    </div>
  );
}
