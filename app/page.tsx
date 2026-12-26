import { redirect } from 'next/navigation';
import { appDatabase } from '../db/open.ts';
import { activeTheories } from '../db/theories.ts';
import { cardState } from '../db/visits.ts';
import { Screen } from './components/Bar.tsx';
import { Visit } from './components/Visit.tsx';
import { Welcome } from './components/Welcome.tsx';

// Always read the latest from the database, and never while building.
export const dynamic = 'force-dynamic';

export default function Today() {
  const db = appDatabase();
  if (!activeTheories(db, 'daily').length) {
    const [own] = activeTheories(db, 'each_time');
    if (own) redirect(`/play/${own.id}`);
  }
  const state = cardState(db, null);
  return <Screen here="/">{state.names.length ? <Visit initial={state} /> : <Welcome />}</Screen>;
}
