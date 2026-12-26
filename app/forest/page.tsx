import { appDatabase } from '../../db/open.ts';
import { dayOf } from '../../db/days.ts';
import { dueToday, forest } from '../../db/picture.ts';
import { Forest } from '../components/Forest.tsx';

export const dynamic = 'force-dynamic';

/** Every theory, even when there is only one. */
export default async function ForestPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const db = appDatabase();
  return <Forest trees={forest(db)} due={dueToday(db)} today={dayOf(new Date())} fresh={(await searchParams).new !== undefined} />;
}
