'use client';
import { request } from './request.ts';

import { useRef, useState } from 'react';
import { tellOthers, useGo } from './Curtain.tsx';
import { Back, Line, Pill, pillWidth, Scene, Spoken, Tap, useStage, Words } from './scene/Scene.tsx';
import { useKeys } from './scene/motion.ts';
import { BLACK, WHITE } from './scene/shapes.ts';
import { plural } from './words.ts';

type Count = { theories: number; answers: number; calls: number };
type Preview = { preview: string; applied: boolean; mode: 'merge' | 'replace'; before: Count; after: Count; merge?: { added: number; duplicates: number; conflicts: number[] } };
type Format = 'json' | 'csv' | 'sqlite';
type View = { kind: 'home' | 'save' } | { kind: 'check'; file: File; format: Format; found: Preview } | { kind: 'done'; found: Preview };
type Problem = { text: string; /** Tapping the line does this. Otherwise it only goes away. */ again?: () => void } | null;

const formatOf = (name: string): Format | null => (/\.json$/i.test(name) ? 'json' : /\.csv$/i.test(name) ? 'csv' : /\.(db|sqlite3?)$/i.test(name) ? 'sqlite' : null);

/** The most the app takes in. It hangs up on anything larger, which would look like it had stopped. */
const LIMIT = 32 * 1024 * 1024;

/** Fetches a copy whole before the browser gets it, so a failure is noticed here and not in a broken file. */
async function fetchCopy(format: Format): Promise<string | null> {
  try {
    const response = await request(`/api/export?format=${format}`);
    if (!response.ok) return null;
    const copy = await response.blob();
    if (!copy.size) return null;
    const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? `telemetry.${format === 'sqlite' ? 'db' : format}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(copy);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    return name;
  } catch {
    return null;
  }
}

/** What this browser remembers about theories by number. After a replacement those numbers mean something else. */
function forget(): void {
  try {
    ['telemetry-dismissed', 'telemetry-proven'].forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem('planting');
  } catch {
    // Nothing was remembered.
  }
}

/** Sends the file as it is. Without a yes it only looks. */
async function send(file: File, format: Format, yes?: string): Promise<{ found?: Preview; problem?: string }> {
  try {
    const response = await request(`/api/import?format=${format}`, { method: 'POST', headers: yes ? { 'X-Telemetry-Preview': yes } : {}, body: file });
    const data = (await response.json()) as Preview & { error?: string };
    return response.ok ? { found: data } : { problem: data.error ?? 'That file could not be read.' };
  } catch {
    return { problem: "That didn't work. Is the app still running?" };
  }
}

const countWords = (c: Count): string => `${c.theories.toLocaleString('en')} ${c.theories === 1 ? 'theory' : 'theories'}, ${plural(c.answers, 'answer')} and ${plural(c.calls, 'call')}`;

/** A large round button with a sign in it. */
function Disc({ x, y, r, solid, name, note, sign, disabled, onTap }: { x: number; y: number; r: number; solid?: boolean; name: string; note?: string; sign: string; disabled?: boolean; onTap: () => void }) {
  const ink = solid ? WHITE : BLACK;
  return (
    <Tap label={note ? `${name}. ${note}` : name} onTap={onTap} disabled={disabled}>
      <circle cx={x} cy={y} r={r - 3} fill={solid ? BLACK : WHITE} stroke={BLACK} strokeWidth={6} />
      <Words x={x} y={y + 6} size={74} width={r * 1.66} anchor="middle" fill={ink}>
        {name}
      </Words>
      <path d={sign} transform={`translate(${x} ${y + 82})`} fill="none" stroke={ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      {note && (
        <Words x={x} y={y - 84} size={32} thin anchor="middle" fill={ink} width={r * 1.4}>
          {note}
        </Words>
      )}
    </Tap>
  );
}
const DOWN = 'M0 -30V30M-22 8L0 30L22 8';
const UP = 'M0 30V-30M-22 -8L0 -30L22 -8';

function Everything() {
  const { W, H, small } = useStage();
  const go = useGo();
  const [view, setView] = useState<View>({ kind: 'home' });
  const [problem, setProblem] = useState<Problem>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState<Format | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** Nothing on any screen may come from before, so the whole page starts again. */
  const afresh = (): void => window.location.assign('/forest');
  const leave = (): void => {
    setProblem(null);
    if (view.kind === 'done') afresh();
    else if (view.kind === 'home') go('/forest');
    else if (!busy) setView({ kind: 'home' });
  };
  useKeys((event) => {
    if (event.key !== 'Escape' && event.key !== 'Backspace') return;
    event.preventDefault();
    leave();
  });

  const save = async (format: Format): Promise<void> => {
    if (saving) return;
    setSaving(format);
    setProblem(null);
    const name = await fetchCopy(format);
    setSaving(null);
    // The browser takes it from here, and never says how that went.
    if (name) setProblem({ text: `Your browser has ${name}. Look in your downloads.` });
    else setProblem({ text: "That copy couldn't be made. Tap to try again.", again: () => void save(format) });
  };
  const look = async (file: File | undefined): Promise<void> => {
    if (!file || busy || view.kind === 'done') return;
    const format = formatOf(file.name);
    if (!format) return setProblem({ text: 'Choose a file saved by this app: .json, .db or .csv.' });
    if (file.size > LIMIT) return setProblem({ text: 'That file is larger than 32 MB, which is more than I can take in.' });
    setProblem(null);
    setBusy(true);
    const { found, problem: wrong } = await send(file, format);
    setBusy(false);
    if (found) setView({ kind: 'check', file, format, found });
    else {
      setView({ kind: 'home' });
      setProblem({ text: wrong! });
    }
  };
  const apply = async (): Promise<void> => {
    if (view.kind !== 'check' || busy) return;
    const { file, format, found } = view;
    setProblem(null);
    setBusy(true);
    const sent = await send(file, format, found.preview);
    if (sent.found?.applied) {
      setBusy(false);
      if (sent.found.mode === 'replace') forget();
      tellOthers(sent.found.mode === 'replace' ? 'replaced' : 'added');
      return setView({ kind: 'done', found: sent.found });
    }
    // Often something was answered in the meantime. Look again, so that a second yes is about how things are now.
    const again = await send(file, format);
    setBusy(false);
    setView(again.found ? { kind: 'check', file, format, found: again.found } : { kind: 'home' });
    setProblem({ text: sent.problem ?? 'Nothing was changed.' });
  };

  const y = H * 0.575;
  const r = 204;
  const buttons = (no: string, yes: string, onYes: () => void) => {
    const total = pillWidth(no, small) + pillWidth(yes, small) + 24;
    return (
      <>
        <Pill x={W / 2 - total / 2} y={H - 150} disabled={busy} onTap={() => setView({ kind: 'home' })}>
          {no}
        </Pill>
        <Pill x={W / 2 - total / 2 + pillWidth(no, small) + 24} y={H - 150} solid={false} disabled={busy} onTap={onYes} label={busy ? 'Working on it' : yes}>
          {yes}
        </Pill>
      </>
    );
  };

  let body;
  if (view.kind === 'done') {
    const { mode, after, merge } = view.found;
    body = (
      <>
        <Words x={W / 2} y={H * 0.4} size={150} width={W - 200} anchor="middle">
          {mode === 'replace' ? 'Restored' : 'Added'}
        </Words>
        <Words x={W / 2} y={H * 0.54} size={42} width={W - 320} lines={2} thin anchor="middle">
          {mode === 'replace' ? countWords(after) : `${plural(merge!.added, 'answer')} added. You now have ${after.answers.toLocaleString('en')}.`}
        </Words>
        <Pill x={W / 2 - pillWidth('See the forest', small) / 2} y={H - 190} onTap={afresh}>
          See the forest
        </Pill>
        <Spoken live>{mode === 'replace' ? 'Restored.' : 'Added.'}</Spoken>
      </>
    );
  } else if (view.kind === 'check' && view.found.mode === 'merge') {
    const { added, duplicates, conflicts } = view.found.merge!;
    const clash = conflicts.length > 0;
    body = (
      <>
        <Words x={W / 2} y={H * 0.36} size={110} width={W - 200} anchor="middle">
          {clash ? conflicts.length === 1 ? '1 row clashes' : `${conflicts.length} rows clash` : added ? `Add ${plural(added, 'answer')}?` : 'Nothing new'}
        </Words>
        <Words x={W / 2} y={H * 0.52} size={42} width={W - 320} lines={3} thin anchor="middle">
          {clash
            ? `Nothing was added. In the file, look at ${conflicts.length === 1 ? 'row' : 'rows'} ${conflicts.slice(0, 12).join(', ')}${conflicts.length > 12 ? ` and ${conflicts.length - 12} more` : ''}. You already have another answer there, or the day isn't over yet.`
            : `${duplicates ? `${plural(duplicates, 'answer')} you already have. ` : ''}Nothing you have gets changed.`}
        </Words>
        {!clash && added ? (
          buttons('Never mind', 'Add them', () => void apply())
        ) : (
          <Pill x={W / 2 - pillWidth('Back', small) / 2} y={H - 150} onTap={() => setView({ kind: 'home' })}>
            Back
          </Pill>
        )}
      </>
    );
  } else if (view.kind === 'check') {
    const { before, after } = view.found;
    const side = (x: number, name: string, c: Count, solid: boolean) => (
      <g>
        <circle cx={x} cy={H * 0.5} r={194} fill={solid ? BLACK : WHITE} stroke={BLACK} strokeWidth={6} />
        <Words x={x} y={H * 0.5 - 92} size={36} thin anchor="middle" fill={solid ? WHITE : BLACK}>
          {name}
        </Words>
        <Words x={x} y={H * 0.5 + 24} size={110} width={330} anchor="middle" fill={solid ? WHITE : BLACK}>
          {c.answers.toLocaleString('en')}
        </Words>
        <Words x={x} y={H * 0.5 + 74} size={36} thin anchor="middle" fill={solid ? WHITE : BLACK}>
          {c.answers === 1 ? 'answer' : 'answers'}
        </Words>
        <Words x={x} y={H * 0.5 + 124} size={30} width={330} thin anchor="middle" fill={solid ? WHITE : BLACK}>
          {`${c.theories} ${c.theories === 1 ? 'theory' : 'theories'}, ${plural(c.calls, 'call')}`}
        </Words>
      </g>
    );
    body = (
      <>
        <Words x={W / 2} y={H * 0.18} size={90} width={W - 260} anchor="middle">
          Replace everything?
        </Words>
        {side(W / 2 - 270, 'what you have', before, true)}
        <path d={`M${W / 2 + 30} ${H * 0.5}H${W / 2 - 30}M${W / 2 - 8} ${H * 0.5 - 22}L${W / 2 - 30} ${H * 0.5}L${W / 2 - 8} ${H * 0.5 + 22}`} fill="none" stroke={BLACK} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        {side(W / 2 + 270, 'the file', after, false)}
        {buttons('Keep mine', 'Replace', () => void apply())}
        <Words x={W / 2} y={H - 28} size={30} thin anchor="middle">
          A copy of what you have now is kept in the app's data folder
        </Words>
      </>
    );
  } else {
    const choosing = view.kind === 'save';
    const from = (format: Format, name: string): { name: string; disabled: boolean; onTap: () => void } => ({ name: saving === format ? 'Saving' : name, disabled: saving !== null, onTap: () => void save(format) });
    body = (
      <>
        <Words x={W / 2} y={H * 0.215} size={110} anchor="middle" width={W - 200}>
          {choosing ? 'Save' : 'Your data'}
        </Words>
        {choosing ? (
          <>
            <Disc x={W / 2 - 448} y={y} r={r} solid note="can be restored" sign={DOWN} {...from('json', 'Everything')} />
            <Disc x={W / 2} y={y} r={r} note="to look at" sign={DOWN} {...from('csv', 'Spreadsheet')} />
            <Disc x={W / 2 + 448} y={y} r={r} note="the app's own file" sign={DOWN} {...from('sqlite', 'Database')} />
          </>
        ) : (
          <>
            <Disc x={W / 2 - 270} y={y} r={r} solid name="Save" sign={DOWN} disabled={busy} onTap={() => { setProblem(null); setView({ kind: 'save' }); }} />
            <Disc x={W / 2 + 270} y={y} r={r} name={busy ? 'Reading' : 'Restore'} sign={UP} disabled={busy} onTap={() => picker.current?.click()} />
          </>
        )}
        {!problem && (
          <Words x={W / 2} y={H - 62} size={42} thin anchor="middle">
            It never leaves this laptop
          </Words>
        )}
      </>
    );
  }
  return (
    <g onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void look(event.dataTransfer.files[0]); }}>
      <rect x={0} y={0} width={W} height={H} fill={WHITE} />
      <Back onTap={leave} />
      {body}
      <foreignObject x={0} y={0} width={1} height={1}>
        <input ref={picker} type="file" tabIndex={-1} aria-label="A file saved by this app" accept=".json,.csv,.db,.sqlite,.sqlite3" className="sr-only" onChange={(event) => { void look(event.target.files?.[0]); event.target.value = ''; }} />
      </foreignObject>
      {problem && <Line y={view.kind === 'check' ? H * 0.8 - 36 : H - 76} onTap={problem.again ?? (() => setProblem(null))}>{problem.text}</Line>}
    </g>
  );
}

/** Take everything with you, or bring it back. */
export function Data() {
  return (
    <Scene label="Your data">
      <Everything />
    </Scene>
  );
}
