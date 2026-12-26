'use client';

import { useState } from 'react';
import type { NewQuestion } from '../../db/theories.ts';
import { Choice, FIELD } from './controls.tsx';

type Type = NewQuestion['type'];
export type Win = NonNullable<NewQuestion['win']>;
export type Draft = { name: string; type: Type; chosen: boolean; unit: string; options: string; win: Win };

export const blank = (type: Type): Draft => ({ name: '', type, chosen: false, unit: '', options: '', win: 'none' });

const TYPES = [['number', 'A number'], ['yes_no', 'Yes or no'], ['pick_one', 'Pick one']] as const;
export const WINS = {
  number: [['higher', 'More is better'], ['lower', 'Less is better'], ['none', 'Neither']],
  yes_no: [['yes', 'Yes is better'], ['no', 'No is better'], ['none', 'Neither']],
} as const;

/** Guesses the answer type from how something is phrased, never from what it is about. */
function guess(name: string): Type | null {
  if (/^(how (many|much|long|far|often)|number of|amount of|hours|minutes)\b/i.test(name)) return 'number';
  if (/^(did|do|does|was|were|is|am|are|have|has|had|being|feeling)\b/i.test(name)) return 'yes_no';
  return /^(which|what)\b/i.test(name) ? 'pick_one' : null;
}

export const toQuestion = (d: Draft): NewQuestion => ({
  name: d.name,
  type: d.type,
  unit: d.unit,
  options: d.options.split(',').map((o) => o.trim()).filter(Boolean),
  win: d.type === 'pick_one' ? 'none' : d.win,
});

/** One question, as short as it can be: a name, how it is answered, and what counts as a win. */
export function QuestionFields({ draft, onChange, label, placeholder, target }: { draft: Draft; onChange: (d: Draft) => void; label: string; placeholder: string; target?: boolean }) {
  const [touched, setTouched] = useState(false);
  const set = (change: Partial<Draft>): void => onChange({ ...draft, ...change });
  const asQuestion = /\?\s*$|^(how|did|was|were|which|what)\b/i.test(draft.name);
  const open = draft.name.trim() !== '' || touched;
  return (
    <div className="space-y-3">
      <input
        value={draft.name}
        maxLength={40}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        onFocus={() => setTouched(true)}
        onChange={(event) => {
          const name = event.target.value;
          const type = draft.chosen ? draft.type : (guess(name) ?? draft.type);
          set({ name, type, win: type === draft.type ? draft.win : 'none' });
        }}
        className={FIELD}
      />
      {open && (
        <>
          <Choice label={`How ${draft.name || label} is answered`} options={TYPES} value={draft.type} onChange={(type) => set({ type, chosen: true, win: 'none' })} />
          {draft.type === 'number' && <input value={draft.unit} maxLength={20} placeholder="Unit, such as minutes" aria-label={`Unit for ${draft.name || label}`} autoComplete="off" onChange={(event) => set({ unit: event.target.value })} className={FIELD} />}
          {draft.type === 'pick_one' && <input value={draft.options} placeholder="2 to 6 options, with commas between" aria-label={`Options for ${draft.name || label}`} autoComplete="off" onChange={(event) => set({ options: event.target.value })} className={FIELD} />}
          {target && draft.type !== 'pick_one' && <Choice label={`What counts as a win for ${draft.name || label}`} options={WINS[draft.type] as readonly (readonly [Win, string])[]} value={draft.win} onChange={(win) => set({ win })} />}
          {asQuestion && <p className="text-[15px] text-quiet">A short name works best, like "{placeholder}". I'll turn it into a question.</p>}
        </>
      )}
    </div>
  );
}
