/** Days are written like 2026-12-26 and run from 4 am to 4 am, so a late night still belongs to its evening. */
export const DAY_STARTS = 4;
/** A call for a day can only be made before noon of that day. Later, too much of it has happened. */
export const CALL_BY = 12;

const two = (n: number): string => String(n).padStart(2, '0');

export function dayOf(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getHours() < DAY_STARTS ? 1 : 0));
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** Counts days from a fixed start, so neighbours differ by exactly 1. */
export const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00Z`) / 86_400_000);
export const dayFrom = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => dayFrom(dayNumber(day) + n);
export const weekdayOf = (day: string): number => new Date(`${day}T00:00Z`).getUTCDay();

export function canStillCall(day: string, now: Date): boolean {
  const [y, m, d] = day.split('-').map(Number);
  return now < new Date(y, m - 1, d, CALL_BY);
}

const dayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** "Friday 26 December" */
export const dayName = (day: string): string => dayFormatter.format(new Date(`${day}T00:00Z`)).replace(',', '');
