'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Preview } from '../../db/setup.ts';
import type { NewClue, NewTheory } from '../../db/theories.ts';
import { post } from './controls.tsx';
import { useGo } from './Curtain.tsx';
import { Tip, useWalkthrough } from './Walkthrough.tsx';
import { blank, Chips, Closed, Cross, Empty, fromAi, Opened, optionsOf, places, Tie, toQuestion, type Item } from './Garden.tsx';
import { Back, Line, Pill, pillWidth, Scene, Tap, useStage, Words } from './scene/Scene.tsx';
import { isTaken, useKeys } from './scene/motion.ts';
import { BLACK, inkOf, WHITE } from './scene/shapes.ts';

const MOST = { targets: 3, clues: 5 };
export type Shared = { id: number; name: string; type: Item['type'] };
type Garden = { name?: string; pace: NewTheory['pace']; targets: Item[]; clues: Item[] };
type Open = { role: 'targets' | 'clues'; key: string } | null;

const KEEP = 'planting';
const empty = (): Garden => ({ pace: 'daily', targets: [blank('number')], clues: [] });
/** What was typed survives a stray click on Back, but not closing the window. */
function kept(): Garden {
  try {
    const found = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as Garden | null;
    if (found?.targets?.length) return found;
  } catch {
    // Nothing usable was kept.
  }
  return empty();
}

const named = (items: Item[]): Item[] => items.filter((i) => i.name.trim());

/** What is typed so far, for an AI to build on. */
function sofar({ pace, targets, clues }: Garden): string {
  const say = (item: Item): string => {
    const how = item.type === 'number' ? `number${item.unit ? `, unit ${item.unit}` : ''}` : item.type === 'yes_no' ? 'yes_no' : `pick_one${optionsOf(item).length ? `: ${optionsOf(item).join(', ')}` : ''}`;
    return `- ${item.name.trim()} (${how})`;
  };
  const [t, c] = [named(targets), named(clues)];
  if (!t.length && !c.length) return '';
  return `\nWhat I have so far. Keep these, and only ask about what is missing:\n- pace: ${pace}\n${t.length ? `Targets:\n${t.map(say).join('\n')}\n` : ''}${c.length ? `Clues:\n${c.map(say).join('\n')}\n` : ''}`;
}

/** Copy, then paste. The app never talks to an AI itself. */
function AskAi({ prompt, onFill, onBack }: { prompt: string; onFill: (preview: Preview) => void; onBack: () => void }) {
  const { W, H, small } = useStage();
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<{ text: string; fix: boolean } | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const fix = problem?.fix ? `The app refused your reply: ${problem.text} Please fix that, and reply with the complete JSON again.` : null;

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(fix ?? prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setReading(true);
    }
  };
  const check = useCallback(
    async (text: string): Promise<void> => {
      setBusy(true);
      const sent = await post('/api/setup', { text });
      setBusy(false);
      if (sent.ok) onFill(sent.data as Preview);
      else setProblem({ text: sent.problem, fix: sent.status === 400 && text.trim() !== '' });
    },
    [onFill],
  );
  const paste = async (): Promise<void> => {
    try {
      await check(await navigator.clipboard.readText());
    } catch {
      setProblem({ text: 'Press Ctrl+V to paste.', fix: false });
    }
  };
  useEffect(() => {
    const listen = (event: ClipboardEvent): void => {
      const text = event.clipboardData?.getData('text');
      if (!text) return;
      event.preventDefault();
      void check(text);
    };
    window.addEventListener('paste', listen);
    return () => window.removeEventListener('paste', listen);
  }, [check]);
  useKeys((event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    if (reading) setReading(false);
    else onBack();
  });

  const y = H * 0.48;
  const [left, right] = [W / 2 - 370, W / 2 + 370];
  if (reading)
    return (
      <>
        <Back onTap={() => setReading(false)} />
        <foreignObject x={W * 0.14} y={H * 0.14} width={W * 0.72} height={H * 0.74}>
          <textarea
            readOnly
            autoFocus
            aria-label="What is copied"
            value={fix ?? prompt}
            onFocus={(event) => event.target.select()}
            style={{ fontSize: small, lineHeight: 1.5 }}
            className="block h-full w-full resize-none rounded-3xl bg-[#1b1b1b] p-10 font-sans text-white outline-none select-text"
          />
        </foreignObject>
      </>
    );
  return (
    <>
      <Back onTap={onBack} />
      <line x1={left + 264} y1={y} x2={right - 264} y2={y} stroke="#8a8a8a" strokeWidth={5} strokeLinecap="round" strokeDasharray="0 15" />
      <circle cx={W / 2} cy={y} r={62} fill="#2b2b2b" />
      <Words x={W / 2} y={y + 14} size={42} anchor="middle">
        AI
      </Words>
      <Tap label={fix ? 'Copy the fix for your AI' : 'Copy the prompt'} onTap={() => void copy()}>
        <circle cx={left} cy={y} r={250} fill={WHITE} />
        <Words x={left} y={y + 6} size={86} anchor="middle" fill={BLACK} width={400}>
          {copied ? 'Copied' : fix ? 'Copy the fix' : 'Copy'}
        </Words>
        {copied ? (
          <path d="M-26 2L-8 22L26 -20" transform={`translate(${left} ${y + 104})`} fill="none" stroke={BLACK} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <g transform={`translate(${left} ${y + 104})`} fill={WHITE} stroke={BLACK} strokeWidth={6}>
            <rect x={-34} y={-38} width={48} height={60} rx={10} />
            <rect x={-16} y={-20} width={52} height={60} rx={10} />
          </g>
        )}
      </Tap>
      <Tap label="Paste your AI's reply" onTap={() => void paste()} disabled={busy}>
        <circle cx={right} cy={y} r={250} fill={BLACK} stroke={WHITE} strokeWidth={6} strokeLinecap="round" strokeDasharray="0 15" />
        <Words x={right} y={y + 6} size={86} anchor="middle">
          Paste
        </Words>
        <path d="M0 -28V28M-22 6L0 28L22 6" transform={`translate(${right} ${y + 104})`} fill="none" stroke={WHITE} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      </Tap>
      {problem ? (
        <Line onTap={() => setProblem(null)}>{problem.text}</Line>
      ) : (
        <>
          <Words x={W / 2} y={H - 78} size={52} anchor="middle">
            Any AI fills in the bubbles
          </Words>
          <Tap label="What is copied" onTap={() => setReading(true)}>
            <rect x={W / 2 - 150} y={H - 62} width={300} height={50} fill="transparent" />
            <Words x={W / 2} y={H - 26} size={32} thin anchor="middle" fill="#a6a6a6">
              What is copied
            </Words>
          </Tap>
        </>
      )}
    </>
  );
}

function Planting({ prompt, shared }: { prompt: string; shared: Shared[] }) {
  const { W, H, small } = useStage();
  const go = useGo();
  const [garden, setGarden] = useState(kept);
  const { active } = useWalkthrough();
  const [pickedPace, setPickedPace] = useState(false);
  const [skipClue, setSkipClue] = useState(false);
  const [confirmed, setConfirmed] = useState('');
  const [details, setDetails] = useState('');
  const [open, setOpen] = useState<Open>(() => (named(garden.targets).length ? null : { role: 'targets', key: garden.targets[0].key }));
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  const { targets, clues, pace } = garden;
  const spots = places(W, H);

  useEffect(() => {
    if (!done.current) sessionStorage.setItem(KEEP, JSON.stringify(garden));
  }, [garden]);

  const change = (next: Partial<Garden>): void => {
    if (next.pace) setPickedPace(true);
    setGarden((g) => ({ ...g, ...next }));
    setProblem('');
  };
  /** Closing a bubble without a name takes it away again. The first target always stays. */
  const tidy = (g: Garden): Garden => {
    const left = g.targets.filter((t, i) => i === 0 || t.name.trim());
    return { ...g, targets: left, clues: g.clues.filter((c) => c.name.trim() && (!c.own || (left.length > 1 && left.some((t) => t.key === c.own)))) };
  };
  const show = (next: Open): void => {
    setGarden(tidy);
    setOpen(next);
    setProblem('');
  };
  const add = (role: 'targets' | 'clues'): void => {
    const item = blank(role === 'targets' ? 'number' : 'yes_no');
    setGarden((g) => {
      const clean = tidy(g);
      return { ...clean, [role]: [...clean[role], item] };
    });
    setOpen({ role, key: item.key });
    setProblem('');
  };
  const remove = (role: 'targets' | 'clues', key: string): void => {
    setGarden((g) => {
      const list = g[role].filter((i) => i.key !== key);
      return tidy({ ...g, [role]: role === 'targets' && !list.length ? [blank('number')] : list });
    });
    setOpen(null);
  };
  const reuse = (key: string): void => {
    const clean = tidy(garden);
    if (clean.clues.length >= MOST.clues) return;
    const own = clean.targets.find((t) => t.key === key);
    const from = shared.find((q) => `q${q.id}` === key);
    const item: Item = own ? { ...own, key: `own${own.key}`, own: own.key } : { ...blank(from!.type), name: from!.name, existing: from!.id };
    setGarden({ ...clean, clues: [...clean.clues, item] });
    setOpen(null);
  };

  const plant = async (): Promise<void> => {
    if (busy) return;
    const ready = tidy(garden);
    if (!ready.targets[0].name.trim()) {
      setOpen({ role: 'targets', key: ready.targets[0].key });
      return setProblem('Name something to predict.');
    }
    const plan: NewTheory = {
      name: ready.name,
      pace,
      targets: ready.targets.map(toQuestion),
      clues: ready.clues.map((c): NewClue => (c.existing ? { existing: c.existing } : c.own ? { target: ready.targets.findIndex((t) => t.key === c.own) } : { ...toQuestion(c), win: 'none' })),
    };
    setBusy(true);
    const sent = await post('/api/theories', { change: 'create', plan });
    if (!sent.ok) {
      setBusy(false);
      return setProblem(sent.problem);
    }
    done.current = true;
    sessionStorage.removeItem(KEEP);
    go(`/theory/${(sent.data as { id: number }).id}/tree?new=1`, { into: 'white' });
  };
  const fill = useCallback((preview: Preview): void => {
    const { plan } = preview;
    // A name that only repeats what is predicted keeps following it.
    const own = preview.name !== preview.targets.map((t) => t.name).join(', ');
    setGarden({ name: own ? preview.name : undefined, pace: plan.pace, targets: plan.targets.map(fromAi), clues: plan.clues.map((c) => fromAi(c as Parameters<typeof fromAi>[0])) });
    setAsking(false);
    setOpen(null);
    setProblem('');
  }, []);
  const leave = (): void => go('/forest', { into: 'white' });

  useKeys((event) => {
    if (asking) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (open && (open.role === 'clues' || named(targets).length)) show(null);
      else leave();
    } else if (event.key === 'Enter' && !event.repeat && !isTaken(event) && !open) void plant();
  });

  if (asking) return <AskAi prompt={prompt + sofar(garden)} onFill={fill} onBack={() => setAsking(false)} />;

  const list = open ? garden[open.role] : [];
  const at = open ? list.findIndex((i) => i.key === open.key) : -1;
  const item = at >= 0 ? list[at] : undefined;
  const first = targets[0];
  const hasName = named(targets).length > 0;
  const used = new Set(clues.map((c) => c.existing));
  const typed = item?.name.trim().toLowerCase() ?? '';
  const chips =
    open?.role === 'clues' && item
      ? [
          ...(targets.length > 1 ? targets.filter((t) => t.name.trim() && !clues.some((c) => c.own === t.key)).map((t) => ({ key: t.key, name: t.name })) : []),
          ...(pace === 'daily' ? shared.filter((q) => !used.has(q.id)).map((q) => ({ key: `q${q.id}`, name: q.name })) : []),
        ].filter((c) => !typed || c.name.toLowerCase().startsWith(typed))
      : [];
  const asQuestion = item && /\?\s*$|^(how|did|was|were|which|what)\b/i.test(item.name);

  // Follow the actual draft so editing a previous answer also updates the guide.
  const clue = open?.role === 'clues';
  const detailKey = item && item.key + item.type;
  const options = item ? optionsOf(item).map(o => o.toLowerCase()) : [];
  const validOptions = options.length >= 2 && options.length <= 6 && new Set(options).size === options.length;
  const confirmName = () => item && item.name.trim() && setConfirmed(item.key);
  const confirmDetails = () => {
    if (detailKey && (item?.type !== 'pick_one' || validOptions)) setDetails(detailKey);
  };
  function guidance() {
    if (problem) return (
      <Tip target='[data-tour="problem"]' title="Check your theory" action="Keep editing" onAction={() => setProblem('')}>
        {problem}
      </Tip>
    );
    if (item && !item.existing && !item.own) {
      if (!item.name.trim() || (!item.chosen && confirmed !== item.key)) return (
        <Tip target='[data-tour="editor"] input' title={clue ? 'Name your clue' : 'Name the result'} action="Next" disabled={!item.name.trim()} onAction={confirmName}>
          {clue ? 'Type something that might affect your result, like “Busy day”. Then choose Next.' : 'Type a short name in the highlighted field, like “Reading”. Pick something you want to predict, then choose Next.'}
        </Tip>
      );
      if (!item.chosen) return (
        <Tip target='[data-tour="editor"] [role="radiogroup"]' title="Choose an answer type">
          Tap an icon, even if it’s already selected. From left to right, choose a number, yes or no, or a list of choices.
        </Tip>
      );
      if ((item.type === 'number' && details !== detailKey) || (item.type === 'pick_one' && (!validOptions || details !== detailKey))) return (
        <Tip target='[data-tour="details"] input' title={item.type === 'number' ? 'Add a unit' : 'List your choices'} action="Next" disabled={item.type === 'pick_one' && !validOptions} onAction={confirmDetails}>
          {item.type === 'number' ? 'Type a unit like “min” or “pages”, or leave it blank. Choose Next to continue.' : 'Type 2 to 6 different answers separated by commas, like “low, medium, high”. Then choose Next.'}
        </Tip>
      );
    }
    if (!pickedPace && !chips.length) return (
      <Tip target='[data-tour="pace"]' title="Choose how often">
        Tap Daily to answer every day, or Sometimes to record individual events like matches. Tap your choice to continue.
      </Tip>
    );
    if (!clues.length && !skipClue) return (
      <Tip target='[data-tour="clues"] [role="button"]' title="Add a clue" action="Continue without a clue" onAction={() => setSkipClue(true)}>
        Tap the highlighted + to track something that might help predict your result. You can always add clues later.
      </Tip>
    );
    return (
      <Tip target='[data-tour="plant"]' title="Save your theory">
        Check your bubbles, then tap Plant. This saves your real theory and opens its tree.
      </Tip>
    );
  }

  return (
    <>
      <Back onTap={() => (open && open.role === 'clues' ? show(null) : leave())} />
      {garden.name && (
        <Words x={120} y={80} size={40} width={spots.more[0].x - spots.more[0].r - 140}>
          {garden.name}
        </Words>
      )}

      {/* The empty places first, so an open bubble always lies on top. */}
      {spots.clues.slice(0, clues.length === 4 ? 5 : 4).map((spot, i) => {
        if (i === 4 && open) return null;
        const clue = clues[i];
        const isOpen = clue && open?.key === clue.key;
        if (clue && !isOpen) return <Tie key={clue.key} from={spot} to={spots.middle} colour={inkOf(i)} />;
        return <Tie key={`tie${i}`} from={spot} to={spots.middle} colour={isOpen ? inkOf(i) : '#6b6b6b'} />;
      })}
      <g data-tour="clues">
        {spots.clues.map((spot, i) => (clues[i] || (i === 4 && (clues.length < 4 || open)) ? null : <Empty key={i} spot={spot} label="Add a clue" disabled={!hasName} onTap={() => add('clues')} />))}
      </g>
      {clues.map((clue, i) => (open?.key === clue.key || (i === 4 && open) ? null : <Closed key={clue.key} item={clue} spot={spots.clues[i]} colour={inkOf(i)} still={Boolean(clue.existing || clue.own)} onTap={() => show({ role: 'clues', key: clue.key })} onRemove={open ? undefined : () => remove('clues', clue.key)} />))}

      {targets.slice(1).map((t, i) => (open?.key === t.key ? null : <Closed key={t.key} item={t} spot={spots.more[i]} colour={WHITE} solid onTap={() => show({ role: 'targets', key: t.key })} onRemove={open ? undefined : () => remove('targets', t.key)} />))}
      {hasName && !open && targets.length < MOST.targets && <Empty spot={spots.more[targets.length - 1]} colour={WHITE} label="Predict something else too" onTap={() => add('targets')} />}

      {open?.key !== first.key && <Closed item={first} spot={spots.middle} colour={WHITE} solid onTap={() => show({ role: 'targets', key: first.key })} />}
      {item && open && (
        <g key={item.key} data-tour="editor">
          <Opened
            item={item}
            spot={spots.middle}
            from={open.role === 'clues' ? spots.clues[at] : at ? spots.more[at - 1] : undefined}
            colour={open.role === 'clues' ? inkOf(at) : WHITE}
            target={open.role === 'targets'}
            what={open.role === 'targets' ? 'What should I predict?' : `Clue ${at + 1}. What might explain it?`}
            onChange={(next) => change({ [open.role]: garden[open.role].map((old) => (old.key === next.key ? next : old)) })}
            onNext={() => {
              if (active) {
                if (!item.chosen) confirmName();
                else confirmDetails();
              } else if (item.name.trim() && (open.role === 'targets' ? clues.length === 0 : clues.length < MOST.clues)) add('clues');
              else show(null);
            }}
          />
          {(open.role === 'clues' || at > 0) && <Cross x={spots.middle.x + 166} y={spots.middle.y - 166} label="Remove this one" onTap={() => remove(open.role, item.key)} />}
        </g>
      )}
      {chips.length > 0 && !problem && <Chips y={H - 122} left={56 + pillWidth('Plant', small) + 30} names={chips} onPick={reuse} />}
      {asQuestion && !problem && !chips.length && (
        <Words x={W / 2} y={H - 176} size={32} thin anchor="middle" fill="#a6a6a6">
          A short name works best, like Sleep
        </Words>
      )}

      <g data-tour="plant">
        <Pill x={56} y={H - 130} disabled={busy || !hasName} onTap={() => void plant()}>
          Plant
        </Pill>
      </g>
      {chips.length > 0 && !problem ? null : (
        <>
      <Pill x={56 + pillWidth('Plant', small) + 20} y={H - 130} solid={false} onTap={() => setAsking(true)}>
        Ask my AI
      </Pill>
      <g data-tour="pace" role="radiogroup" aria-label="How often it happens">
        <Pill end x={W - 56 - pillWidth('Sometimes', small) - 20} y={H - 130} solid={pace === 'daily'} as="radio" checked={pace === 'daily'} label="Daily" onTap={() => change({ pace: 'daily' })}>
          Daily
        </Pill>
        <Pill end x={W - 56} y={H - 130} solid={pace === 'each_time'} as="radio" checked={pace === 'each_time'} label="Sometimes, like an exam or a match" onTap={() => change({ pace: 'each_time', clues: clues.filter((c) => !c.existing) })}>
          Sometimes
        </Pill>
      </g>
        </>
      )}
      {problem && <g data-tour="problem"><Line y={H - 186} onTap={() => setProblem('')}>{problem}</Line></g>}
      {active && guidance()}
    </>
  );
}

/** A new theory: something to predict, and what might explain it. */
export function Plant(props: { prompt: string; shared: Shared[] }) {
  return (
    <Scene inside label="Plant a theory">
      <Planting {...props} />
    </Scene>
  );
}
