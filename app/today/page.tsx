import { redirect } from 'next/navigation';
import { appDatabase } from '../../db/open.ts';
import { paints } from '../../db/picture.ts';
import { activeTheories } from '../../db/theories.ts';
import { cardState } from '../../db/visits.ts';
import { Answer } from '../components/Answer.tsx';

export const dynamic = 'force-dynamic';

/** The evening's questions for every daily theory at once. */
export default function TodayPage() {
  const db = appDatabase();
  const theories = activeTheories(db, 'daily');
  const state = cardState(db, null);
  if (!state.visit) redirect('/');
  const one = theories.length === 1 ? `/theory/${theories[0].id}` : null;
  return <Answer key={state.visit.at} initial={state} paint={paints(db, theories)} tree={one ? `${one}/tree` : '/forest'} home={one && state.mode !== 'missing' ? one : '/forest'} />;
}
