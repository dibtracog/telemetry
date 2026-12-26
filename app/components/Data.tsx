'use client';

import { useRef, useState } from 'react';
import { useGo } from './Curtain.tsx';
import { Back, Line, Pill, pillWidth, Scene, Tap, useStage, Words } from './scene/Scene.tsx';
import { useKeys } from './scene/motion.ts';
import { BLACK, WHITE } from './scene/shapes.ts';
import { plural } from './words.ts';

type Count = { theories: number; answers: number; calls: number };
type Preview = { preview: string; mode: 'merge' | 'replace'; before: Count; after: Count; merge?: { added: number; duplicates: number; conflicts: number[] } };
type Format = 'json' | 'csv' | 'sqlite';
type View = { kind: 'home' | 'save' } | { kind: 'check'; file: File; format: Format; found: Preview };

const formatOf = (name: string): Format | null => (/\.json$/i.test(name) ? 'json' : /\.csv$/i.test(name) ? 'csv' : /\.(db|sqlite3?)$/i.test(name) ? 'sqlite' : null);

/** Sends the file as it is. Without a yes it only looks. */
async function send(file: File, format: Format, yes?: string): Promise<{ found?: Preview; problem?: string }> {
  try {
    const response = await fetch(`/api/import?format=${format}`, { method: 'POST', headers: yes ? { 'X-Telemetry-Preview': yes } : {}, body: file });
    const data = (await response.json()) as Preview & { error?: string };
    return response.ok ? { found: data } : { problem: data.error ?? 'That file could not be read.' };
  } catch {
    return { problem: "That didn't work. Is the app still running?" };
  }
}

/** A large round button with a sign in it. */
function Disc({ x, y, r, solid, name, note, sign, onTap }: { x: number; y: number; r: number; solid?: boolean; name: string; note?: string; sign: string; onTap: () => void }) {
  const ink = solid ? WHITE : BLACK;
  return (
    <Tap label={note ? `${name}. ${note}` : name} onTap={onTap}>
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
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const leave = (): void => (view.kind === 'home' ? go('/forest') : setView({ kind: 'home' }));
  useKeys((event) => {
    if (event.key !== 'Escape' && event.key !== 'Backspace') return;
    event.preventDefault();
    setProblem('');
    leave();
  });

  const save = (format: Format): void => {
    const link = document.createElement('a');
    link.href = `/api/export?format=${format}`;
    link.download = '';
    link.click();
    setView({ kind: 'home' });
    setProblem('Saved to your downloads.');
  };
  const look = async (file: File | undefined): Promise<void> => {
    if (!file || busy) return;
    const format = formatOf(file.name);
    if (!format) return setProblem('Choose a file saved by this app: .json, .db or .csv.');
    setProblem('');
    setBusy(true);
    const { found, problem: wrong } = await send(file, format);
    setBusy(false);
    if (found) setView({ kind: 'check', file, format, found });
    else setProblem(wrong!);
  };
  const apply = async (): Promise<void> => {
    if (view.kind !== 'check' || busy) return;
    setBusy(true);
    const { problem: wrong } = await send(view.file, view.format, view.found.preview);
    if (wrong) {
      setBusy(false);
      setView({ kind: 'home' });
      return setProblem(wrong);
    }
    // Everything on every screen may be different now, so start afresh.
    window.location.assign('/forest');
  };

  const y = H * 0.575;
  const r = 204;
  const buttons = (no: string, yes: string, onYes: () => void) => {
    const total = pillWidth(no, small) + pillWidth(yes, small) + 24;
    return (
      <>
        <Pill x={W / 2 - total / 2} y={H - 150} onTap={() => setView({ kind: 'home' })}>
          {no}
        </Pill>
        <Pill x={W / 2 - total / 2 + pillWidth(no, small) + 24} y={H - 150} solid={false} disabled={busy} onTap={onYes}>
          {yes}
        </Pill>
      </>
    );
  };

  let body;
  if (view.kind === 'check' && view.found.mode === 'merge') {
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
        <Words x={x} y={H * 0.5 + 124} size={30} thin anchor="middle" fill={solid ? WHITE : BLACK}>
          {`${c.theories} ${c.theories === 1 ? 'theory' : 'theories'}`}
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
    const saving = view.kind === 'save';
    body = (
      <>
        <Words x={W / 2} y={H * 0.215} size={110} anchor="middle" width={W - 200}>
          {saving ? 'Save' : 'Your data'}
        </Words>
        {saving ? (
          <>
            <Disc x={W / 2 - 270} y={y} r={r} solid name="Everything" note="can be restored" sign={DOWN} onTap={() => save('json')} />
            <Disc x={W / 2 + 270} y={y} r={r} name="Spreadsheet" note="to look at" sign={DOWN} onTap={() => save('csv')} />
          </>
        ) : (
          <>
            <Disc x={W / 2 - 270} y={y} r={r} solid name="Save" sign={DOWN} onTap={() => { setProblem(''); setView({ kind: 'save' }); }} />
            <Disc x={W / 2 + 270} y={y} r={r} name={busy ? 'Reading' : 'Restore'} sign={UP} onTap={() => picker.current?.click()} />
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
      {problem && <Line y={H - 76} onTap={() => setProblem('')}>{problem}</Line>}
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
