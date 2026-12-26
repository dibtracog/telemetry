import { notFound, redirect } from 'next/navigation';
import { appDatabase } from '../../../db/open.ts';
import { findTheory, stoppedTheories } from '../../../db/theories.ts';
import { cardState } from '../../../db/visits.ts';
import { Screen } from '../../components/Bar.tsx';
import { Visit } from '../../components/Visit.tsx';

export const dynamic = 'force-dynamic';

/** A theory about something that happens now and then. */
export default async function Play({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  if (theory.pace === 'daily') redirect('/');
  if (stoppedTheories(db).some((t) => t.id === theory.id)) redirect(`/theory/${theory.id}`);
  return (
    <Screen here={`/play/${theory.id}`}>
      <Visit key={theory.id} initial={cardState(db, theory.id)} />
    </Screen>
  );
}
