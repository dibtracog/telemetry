import type { ButtonHTMLAttributes } from 'react';

/** Everything you do is crimson. A mouse click leaves no focus ring behind that later keys would contradict. */
export function Button({ kind = 'plain', className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'main' | 'plain' | 'quiet' }) {
  const look = {
    main: 'border border-you bg-you px-5 py-3 text-on-you',
    plain: 'border border-edge bg-well px-4 py-2 text-you hover:border-you',
    quiet: 'px-1 py-1 text-you underline decoration-edge underline-offset-4 hover:decoration-you',
  }[kind];
  return <button type="button" onMouseDown={(event) => event.preventDefault()} className={`cursor-pointer rounded transition-[border-color,text-decoration-color] duration-150 disabled:cursor-default disabled:opacity-60 ${look} ${className}`} {...rest} />;
}

/** One choice out of a few, always visible. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([id, words]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={`cursor-pointer rounded border px-3 py-1.5 text-[15px] ${value === id ? 'border-you bg-you text-on-you' : 'border-edge bg-well text-ink hover:border-you'}`}
        >
          {words}
        </button>
      ))}
    </div>
  );
}

export const FIELD = 'w-full rounded border border-edge bg-well px-3 py-2 text-you placeholder:text-quiet';

/** Reads what a person would type: 1,000 and 7.5 and 7,5 all work. */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}
