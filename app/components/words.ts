import type { Ask } from '../../db/visits.ts';
import { withUnit } from '../../engine/language.ts';
import type { Claim, Question } from '../../engine/types.ts';
import { short } from './scene/shapes.ts';

type Named = Pick<Question, 'type' | 'options'> & { unit?: string };
/** Options can come with "no" and "yes" already filled in. */
const optionOf = (q: { type?: Question['type']; options?: string[] }, value: number): string => (q.type === 'yes_no' ? ['no', 'yes'][value] : (q.options?.[value] ?? ''));

/** A number or option with nothing around it: 35, yes, Home. */
export const bare = (q: Named, value: number): string => (q.type === 'number' ? short(value) : optionOf(q, value));
/** The same with its unit: 35 min. */
export const withItsUnit = (q: Named, value: number | null | undefined): string => (value === null || value === undefined ? '?' : `${bare(q, value)}${q.type === 'number' && q.unit ? ` ${value === 1 ? withUnit(1, q.unit).slice(2) : q.unit}` : ''}`);
/** What was called, as short as it can be: <20, 20+, yes. */
export const callWords = (claim: Claim, options?: string[]): string => (claim.kind === 'option' ? (options?.[claim.option] ?? '') : claim.side === 'under' ? `<${short(claim.line)}` : `${short(claim.line)}+`);

/** Do two calls say the same thing? Only then can how sure they are be compared. */
export const sameClaim = (a: Claim, b: Claim): boolean => (a.kind === 'number' ? b.kind === 'number' && a.side === b.side && a.line === b.line : b.kind === 'option' && a.option === b.option);

export const percent = (share: number): string => `${Math.round(share * 100)}%`;
export const plural = (n: number, word: string): string => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
/** How old a tree is, in words. */
export const ageWords = (pace: 'daily' | 'each_time', age: number): string => (pace === 'daily' ? (age === 1 ? 'day 1' : `${age.toLocaleString('en')} days`) : age === 0 ? 'new' : plural(age, 'time'));

/** The question on a card. The app's own wording spells out how to answer, which the card already shows. */
export const cardWords = (ask: Pick<Ask, 'name' | 'wording'>): string => (ask.wording.startsWith(`${ask.name}: `) ? `${ask.name}?` : ask.wording);
