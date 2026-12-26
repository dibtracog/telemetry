'use client';

import { useRef, useState } from 'react';
import type { Preview, PreviewQuestion } from '../../db/setup.ts';
import { Button, FIELD, post } from './controls.tsx';

/** Copies text, and says so. If the browser won't allow it, the text is shown, already selected. */
function Copy({ text, children, kind = 'main' }: { text: string; children: string; kind?: 'main' | 'plain' }) {
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setBlocked(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBlocked(true);
    }
  };
  return (
    <>
      <Button kind={kind} onClick={() => void copy()}>
        <span aria-live="polite">{copied ? 'Copied' : children}</span>
      </Button>
      {blocked && (
        <label className="mt-4 block">
          Your browser won't let me copy. The text is selected, so press Ctrl+C.
          <textarea readOnly autoFocus value={text} rows={6} onFocus={(event) => event.target.select()} className={`mt-2 ${FIELD}`} />
        </label>
      )}
    </>
  );
}

function Shown({ q, target }: { q: PreviewQuestion; target?: boolean }) {
  return (
    <li className={`p-4 sm:p-5 ${target ? 'bg-app text-on-app' : 'bg-well'}`}>
      <p className="loud text-[26px]">{q.name}</p>
      <p className="mt-2 break-words">{q.question}</p>
      <p className={`text-[15px] ${target ? '' : 'text-quiet'}`}>
        You answer with {q.answer}
        {q.win && `, and ${q.win}`}.
      </p>
      {q.says.length > 0 && <p className="mt-2 text-[15px] break-words">I'd say things like: {q.says.map((s) => `“${s.replace('{line}', '…')}”`).join(' or ')}</p>}
    </li>
  );
}

/** Copy the prompt, paste the reply, check it, start. The app never talks to an AI itself. */
export function AiSetup({ prompt, onCreate, busy }: { prompt: string; onCreate: (plan: Preview['plan']) => void; busy: boolean }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [problem, setProblem] = useState('');
  const [fixable, setFixable] = useState(false);
  const asked = useRef(0);

  const check = async (reply: string): Promise<void> => {
    const mine = ++asked.current;
    const sent = await post('/api/setup', { text: reply });
    if (mine !== asked.current) return;
    setProblem(sent.problem);
    setFixable(sent.status === 400 && reply.trim() !== '');
    setPreview(sent.ok ? (sent.data as Preview) : null);
  };

  return (
    <ol className="space-y-10">
      <li>
        <h2 className="loud text-[30px]">Give your AI this prompt</h2>
        <p className="mt-1 max-w-[60ch] text-quiet">Any one will do. It asks what you want to predict, then writes the setup for you. What you tell it goes to that AI, not to me.</p>
        <div className="mt-4">
          <Copy text={prompt}>Copy the prompt</Copy>
        </div>
        <details className="mt-3">
          <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">Read it first</summary>
          <pre tabIndex={0} className="max-h-72 overflow-auto bg-well p-4 font-text text-[14px] whitespace-pre-wrap select-all">
            {prompt}
          </pre>
        </details>
      </li>
      <li>
        <h2 className="loud text-[30px]">Paste its reply here</h2>
        <textarea
          value={text}
          rows={preview ? 3 : 6}
          aria-label="Your AI's reply"
          spellCheck={false}
          placeholder="The whole reply is fine. I'll find the part I need."
          onChange={(event) => {
            const reply = event.target.value;
            setText(reply);
            setPreview(null);
            setProblem('');
            // Typing it by hand is unusual, so a paste is checked at once.
            if ((event.nativeEvent as InputEvent).inputType === 'insertFromPaste') void check(reply);
          }}
          className={`${FIELD} mt-3 resize-y`}
        />
        {!preview && (
          <Button className="mt-3" disabled={!text.trim()} onClick={() => void check(text)}>
            Check it
          </Button>
        )}
        {problem && (
          <div role="alert" className="mt-4 space-y-3 bg-ink p-4 text-canvas">
            <p>{problem}</p>
            {fixable && (
              <Copy kind="plain" text={`The app refused your reply: ${problem} Please fix that, and reply with the complete JSON again.`}>
                Copy this for your AI
              </Copy>
            )}
          </div>
        )}
      </li>
      {preview && (
        <li>
          <h2 className="loud text-[30px] break-words">{preview.name}</h2>
          <p className="mt-1 text-quiet">{preview.pace === 'daily' ? 'Every day' : 'Now and then'}. Here is what I'd predict, and the clues I'd use.</p>
          <ul className="mt-4 space-y-2">
            {preview.targets.map((q) => (
              <Shown key={q.name} q={q} target />
            ))}
            {preview.clues.map((q) => (
              <Shown key={q.name} q={q} />
            ))}
          </ul>
          <Button kind="main" className="mt-5" disabled={busy} onClick={() => onCreate(preview.plan)}>
            Start this theory
          </Button>
        </li>
      )}
    </ol>
  );
}
