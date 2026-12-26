import { notFound, redirect } from 'next/navigation';
import { appDatabase } from '../../../../db/open.ts';
import { paints } from '../../../../db/picture.ts';
import { findTheory, stoppedTheories } from '../../../../db/theories.ts';
import { cardState } from '../../../../db/visits.ts';
import { Answer } from '../../../components/Answer.tsx';

export const dynamic = 'force-dynamic';

/** The questions of a theory about something that happens now and then. */
export default async function AnswerPage({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  if (theory.pace === 'daily') redirect('/today');
  const state = stoppedTheories(db).some((t) => t.id === theory.id) ? null : cardState(db, theory.id);
  if (!state?.visit) redirect(`/theory/${theory.id}`);
  return <Answer key={`${state.visit.at} ${state.mode}`} initial={state} paint={paints(db, [theory])} tree={`/theory/${theory.id}/tree`} home={`/theory/${theory.id}`} />;
}
