'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Managed, ManagedQuestion } from '../../db/manage.ts';
import { post } from './controls.tsx';
import { useGo } from './Curtain.tsx';
import { blank, Chips, Closed, Cross, Empty, Field, Opened, optionsOf, places, Tie, toQuestion, type Item } from './Garden.tsx';
import { Back, Line, Pill, pillWidth, Scene, Spoken, Tap, useStage, widthOf, Words } from './scene/Scene.tsx';
import { isTaken, useKeys } from './scene/motion.ts';
import { BLACK, inkOf, WHITE } from './scene/shapes.ts';
import { plural } from './words.ts';

type Role = 'target' | 'clue';
type Open = { role: Role; item: Item; was?: Item } | null;

const toItem = (q: ManagedQuestion): Item => ({ key: String(q.id), id: q.id, name: q.name, type: q.type, chosen: true, unit: q.unit, options: q.options.join(', '), win: q.win, question: q.wording, recorded: q.recorded, alsoIn: q.alsoIn });

type Props = { theory: Managed; colours: Record<number, number> };

function Editing({ theory, colours }: Props) {
  const { W, H, small } = useStage();
  const go = useGo();
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [view, setView] = useState<'bubbles' | 'delete' | 'removed'>('bubbles');
  const [name, setName] = useState(theory.name);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const spots = places(W, H);
  // A theory named after its targets follows them.
  useEffect(() => setName(theory.name), [theory.name]);

  /** Every change is saved at once. */
  const send = async (change: string, extra: object = {}): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    const sent = await post('/api/theories', { change, theory: theory.id, ...extra });
    setBusy(false);
    setProblem(sent.problem);
    if (sent.ok && change !== 'delete') router.refresh();
    return sent.ok;
  };
  const rename = async (): Promise<void> => {
    if (name.trim() && name !== theory.name) await send('rename', { name });
    else setName(theory.name);
  };

  /** Saves the open bubble, if anything about it changed. An empty new one just goes away. */
  const close = async (): Promise<boolean> => {
    if (!open) return true;
    const { item, was, role } = open;
    let ok = true;
    if (was) {
      const [now, before] = [toQuestion(item), toQuestion(was)];
      if (JSON.stringify(now) !== JSON.stringify(before)) ok = await send('edit', { question: item.id, edit: { name: item.name, question: item.question, unit: item.unit, options: optionsOf(item), win: item.win } });
    } else if (item.name.trim()) ok = await send(role === 'target' ? 'add_target' : 'add_clue', role === 'target' ? { target: toQuestion(item) } : { clue: { ...toQuestion(item), win: 'none' } });
    if (ok) {
      setOpen(null);
      setProblem('');
    }
    return ok;
  };
  const show = (role: Role, q?: ManagedQuestion): void => {
    void (async () => {
      if (!(await close())) return;
      const item = q ? toItem(q) : blank(role === 'target' ? 'number' : 'yes_no');
      setOpen({ role, item, was: q ? toItem(q) : undefined });
    })();
  };
  const remove = async (role: Role, q: number): Promise<void> => {
    if (await send(role === 'target' ? 'remove_target' : 'remove_clue', { question: q })) setOpen(null);
  };
  const leave = (): void => {
    void (async () => {
      if (await close()) go(`/theory/${theory.id}`);
    })();
  };

  useKeys((event) => {
    if (event.repeat) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setProblem('');
      if (view !== 'bubbles') setView('bubbles');
      // Esc throws an unfinished change away.
      else if (open) setOpen(null);
      else leave();
    } else if (event.key === 'Enter' && !isTaken(event) && view === 'bubbles') leave();
  });

  const { targets, clues, removed } = theory;
  if (view === 'delete')
    return (
      <>
        <Back onTap={() => setView('bubbles')} />
        <Words x={W / 2} y={H * 0.36} size={110} width={W - 200} lines={2} anchor="middle">
          {theory.answers ? `Delete ${plural(theory.answers, 'answer')}?` : `Delete ${theory.name}?`}
        </Words>
        <Words x={W / 2} y={H * 0.52} size={42} width={W - 300} lines={2} thin anchor="middle">
          {`${theory.answers || theory.calls ? `${theory.name} and its ${plural(theory.calls, 'call')} go too. ` : ''}A copy from just before stays in the app's data folder.`}
        </Words>
        <Pill
          x={W / 2 - (pillWidth('Keep it', small) + 24 + pillWidth('Delete for good', small)) / 2}
          y={H * 0.64}
          onTap={() => {
            setProblem('');
            setView('bubbles');
          }}
        >
          Keep it
        </Pill>
        <Pill
          x={W / 2 - (pillWidth('Keep it', small) + 24 + pillWidth('Delete for good', small)) / 2 + pillWidth('Keep it', small) + 24}
          y={H * 0.64}
          solid={false}
          disabled={busy}
          onTap={() => void send('delete').then((ok) => ok && go('/forest', { into: 'white' }))}
        >
          Delete for good
        </Pill>
        {problem && <Line>{problem}</Line>}
      </>
    );

  if (view === 'removed') {
    const [columns, r] = removed.length > 5 ? [6, 104] : [5, 124];
    const rows = Math.ceil(removed.length / columns);
    return (
      <>
        <Back onTap={() => setView('bubbles')} />
        <Words x={W / 2} y={H * 0.16} size={90} anchor="middle">
          {removed.length ? 'Put back' : 'All back'}
        </Words>
        {removed.slice(0, columns * 3).map((q, i) => {
          const row = Math.floor(i / columns);
          const of = Math.min(columns, removed.length - row * columns);
          const x = W / 2 + ((i % columns) - (of - 1) / 2) * (r * 2 + 26);
          const y = H * 0.53 + (row - (Math.min(3, rows) - 1) / 2) * (r * 2 + 20);
          const colour = q.role === 'clue' ? inkOf(colours[q.id]) : WHITE;
          return (
            <Tap key={`${q.role}${q.id}`} label={`Put ${q.name} back`} disabled={busy} onTap={() => void send('put_back', { question: q.id, role: q.role }).then((ok) => ok && removed.length === 1 && setView('bubbles'))}>
              <circle cx={x} cy={y} r={r} fill={BLACK} stroke={colour} strokeWidth={5} strokeLinecap="round" strokeDasharray="0 14" />
              <Words x={x} y={y + 12} size={40} width={r * 1.7} lines={2} anchor="middle" fill={colour}>
                {q.name}
              </Words>
            </Tap>
          );
        })}
        <Words x={W / 2} y={H - 60} size={34} thin anchor="middle">
          Their answers are kept
        </Words>
        {problem && <Line onTap={() => setProblem('')}>{problem}</Line>}
      </>
    );
  }

  const first = targets[0];
  const free = [0, 1, 2, 3, 4].find((c) => !clues.some((q) => colours[q.id] === c)) ?? 0;
  const inkFor = (q: ManagedQuestion): string => inkOf(colours[q.id]);
  const isOpen = (q: ManagedQuestion): boolean => open?.item.id === q.id;
  const at = !open ? -1 : open.role === 'clue' ? (open.was ? clues.findIndex(isOpen) : clues.length) : open.was ? targets.findIndex(isOpen) : targets.length;
  const colour = open?.role === 'clue' ? (open.was ? inkOf(colours[open.item.id!]) : inkOf(free)) : WHITE;
  const typed = open?.item.name.trim().toLowerCase() ?? '';
  const chips = open?.role === 'clue' && !open.was ? [...(targets.length > 1 ? targets.filter((t) => !clues.some((c) => c.id === t.id)).map((t) => ({ key: `t${targets.indexOf(t)}`, name: t.name })) : []), ...theory.shared.map((q) => ({ key: `q${q.id}`, name: q.name }))].filter((c) => !typed || c.name.toLowerCase().startsWith(typed)) : [];
  const last = pillWidth('Delete', small);
  const pause = theory.stopped ? 'Resume' : 'Pause';
  const wide = Math.min(spots.more[0].x - spots.more[0].r - 140, Math.max(200, widthOf(name || theory.name, 40) + 30));

  return (
    <>
      <Back onTap={leave} label="Done" />
      <Field x={120} y={67} width={wide} size={40} align="left" value={name} label="Name of the theory" placeholder={theory.name} max={60} onChange={setName} onEnter={() => (document.activeElement as HTMLElement).blur()} onLeave={() => void rename()} />
      <line x1={120} y1={98} x2={120 + wide} y2={98} stroke="#6b6b6b" strokeWidth={3} strokeLinecap="round" strokeDasharray="0 9" />
      {theory.stopped && (
        <Words x={W - 56 - last - 40 - pillWidth(pause, small)} y={H - 82} size={32} anchor="end" thin>
          paused
        </Words>
      )}

      {clues.map((q, i) => (i === 4 && open ? null : <Tie key={q.id} from={spots.clues[i]} to={spots.middle} colour={inkFor(q)} />))}
      {clues.map((q, i) =>
        isOpen(q) || (i === 4 && open) ? null : (
          <Closed key={q.id} item={{ ...q, name: q.name }} spot={spots.clues[i]} colour={inkFor(q)} solid still={q.result} label={q.result ? `${q.name}, one of the results` : undefined} onTap={() => show('clue', q)} onRemove={open ? undefined : () => void remove('clue', q.id)} />
        ),
      )}
      {clues.length < 5 && !(open?.role === 'clue' && !open.was) && (clues.length < 4 || !open) && <Empty spot={spots.clues[clues.length]} label="Add a clue" onTap={() => show('clue')} />}

      {targets.slice(1).map((t, i) => (isOpen(t) ? null : <Closed key={t.id} item={t} spot={spots.more[i]} colour={WHITE} solid onTap={() => show('target', t)} onRemove={open ? undefined : () => void remove('target', t.id)} />))}
      {!open && targets.length < 3 && <Empty spot={spots.more[targets.length - 1]} colour={WHITE} label="Predict something else too" onTap={() => show('target')} />}
      {!(open && isOpen(first)) && <Closed item={first} spot={spots.middle} colour={WHITE} solid onTap={() => show('target', first)} onRemove={open || targets.length < 2 ? undefined : () => void remove('target', first.id)} />}

      {open && (
        <g key={open.item.key}>
          <Opened item={open.item} spot={spots.middle} from={open.role === 'clue' ? spots.clues[at] : at > 0 ? spots.more[at - 1] : undefined} colour={colour} target={open.role === 'target'} what={open.was ? `Name of ${open.was.name}` : open.role === 'target' ? 'What else should I predict?' : 'New clue'} onChange={(item) => setOpen({ ...open, item })} onNext={() => void close()} />
          <Cross
            x={spots.middle.x + 166}
            y={spots.middle.y - 166}
            label={open.was ? `Remove ${open.was.name}` : 'Never mind'}
            onTap={() => {
              if (open.was) void remove(open.role, open.item.id!);
              else setOpen(null);
            }}
          />
          {open.was && (
            <>
              <Field x={W / 2} y={H - 196} width={Math.min(W - 200, 1100)} size={40} value={open.item.question ?? ''} label="The question I ask" max={120} onChange={(question) => setOpen({ ...open, item: { ...open.item, question } })} onEnter={() => void close()} />
              <Words x={W / 2} y={H - 142} size={30} width={W - 200} thin anchor="middle" fill="#a6a6a6">
                {open.item.alsoIn?.length ? `Also changes in ${open.item.alsoIn.join(' and ')}` : 'is what I ask'}
              </Words>
            </>
          )}
        </g>
      )}
      {chips.length > 0 && !problem && (
        <Chips
          y={H - 122}
          left={56 + pillWidth('Done', small) + 30}
          names={chips}
          onPick={(key) => {
            const clue = key.startsWith('q') ? { existing: Number(key.slice(1)) } : { target: Number(key.slice(1)) };
            void send('add_clue', { clue }).then((ok) => ok && setOpen(null));
          }}
        />
      )}

      <Pill x={56} y={H - 130} disabled={busy} onTap={() => (open ? void close() : leave())}>
        Done
      </Pill>
      {removed.length > 0 && !open && (
        <Tap label={`Removed ${removed.length}. See them`} onTap={() => setView('removed')}>
          <rect x={56 + pillWidth('Done', small) + 10} y={H - 130} width={240} height={84} fill="transparent" />
          <Words x={56 + pillWidth('Done', small) + 30} y={H - 76} size={36} thin>
            {`Removed ${removed.length}`}
          </Words>
        </Tap>
      )}
      {!open && (
        <>
          <Pill end x={W - 56 - last - 20} y={H - 130} solid={false} disabled={busy} label={theory.stopped ? 'Resume. I start asking again.' : 'Pause. I stop asking and keep everything.'} onTap={() => void send(theory.stopped ? 'resume' : 'stop')}>
            {pause}
          </Pill>
          <Pill end x={W - 56} y={H - 130} solid={false} label="Delete this theory" onTap={() => setView('delete')}>
            Delete
          </Pill>
        </>
      )}
      {problem && (
        <Line y={H - 186} onTap={() => setProblem('')}>
          {problem}
        </Line>
      )}
      <Spoken live>{busy ? 'Saving' : ''}</Spoken>
    </>
  );
}

/** Everything about a theory that can still change. */
export function Edit(props: Props) {
  return (
    <Scene inside label={`Change ${props.theory.name}`}>
      <Editing {...props} />
    </Scene>
  );
}
