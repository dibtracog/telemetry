import type { ButtonHTMLAttributes } from 'react';

const LOOKS = {
  main: 'bg-you px-6 py-3 font-dial text-[19px] font-semibold text-on-you hover:brightness-110',
  /** For use on an orange ground, where an orange button would vanish. */
  dark: 'bg-on-you px-6 py-3 font-dial text-[19px] font-semibold text-white hover:opacity-85',
  plain: 'border-2 border-current px-5 py-2.5 font-dial text-[17px] font-semibold hover:bg-well',
  quiet: 'min-h-11 text-left underline decoration-1 underline-offset-4 hover:decoration-2',
};

/** A mouse click leaves no focus ring behind that later keys would contradict. */
export function Button({ kind = 'plain', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof LOOKS }) {
  return <button type="button" onMouseDown={(event) => event.preventDefault()} className={`cursor-pointer disabled:cursor-default disabled:opacity-50 ${LOOKS[kind]} ${className}`} {...rest} />;
}

export const chip = (on: boolean): string => `min-h-11 min-w-11 cursor-pointer border-2 px-3 py-1.5 text-[15px] leading-tight ${on ? 'border-you bg-you font-semibold text-on-you' : 'border-edge hover:border-ink'}`;

/** One choice out of a few, always visible. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([id, words]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={chip(value === id)}>
          {words}
        </button>
      ))}
    </div>
  );
}

export const FIELD = 'w-full border-2 border-edge bg-canvas px-3 py-2.5 text-you-ink placeholder:text-quiet focus:border-ink focus:outline-none';

/** Reads what a person would type: 1,000 and 7.5 and 7,5 all work. */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

export type Sent = { ok: boolean; status: number; data: unknown; problem: string };

/** Talks to the app itself. A problem is always something that can be shown as it is. */
export async function post(url: string, body: unknown): Promise<Sent> {
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data: unknown = await response.json();
    return { ok: response.ok, status: response.status, data, problem: response.ok ? '' : ((data as { error?: string }).error ?? 'Something went wrong.') };
  } catch {
    return { ok: false, status: 0, data: null, problem: "That didn't work. Check that the app is still running, then try again." };
  }
}
