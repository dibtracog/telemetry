import { redirect } from 'next/navigation';
import { dayOf } from '../db/days.ts';
import { appDatabase } from '../db/open.ts';
import { dueToday, forest } from '../db/picture.ts';
import { Forest } from './components/Forest.tsx';

// Always read the latest from the database, and never while building.
export const dynamic = 'force-dynamic';

/** The forest. With a single theory, its call comes first. */
export default function Home() {
  const db = appDatabase();
  const trees = forest(db);
  if (trees.length === 1 && !trees[0].paused) redirect(`/theory/${trees[0].id}`);
  return <Forest trees={trees} due={dueToday(db)} today={dayOf(new Date())} fresh={false} />;
}
