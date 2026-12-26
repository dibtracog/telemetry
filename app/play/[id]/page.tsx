import { notFound, redirect } from 'next/navigation';
import { appDatabase } from '../../../db/open.ts';
import { quickState } from '../../../db/quick.ts';
import { findTheory } from '../../../db/theories.ts';
import { cardState } from '../../../db/visits.ts';
import { Screen } from '../../components/Nav.tsx';
import { QuickCard } from '../../components/QuickCard.tsx';
import { VisitCard } from '../../components/VisitCard.tsx';

export const dynamic = 'force-dynamic';

/** One theory's own card: left/right, or something that happens now and then. */
export default async function Play({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  if (theory.pace === 'daily') redirect('/');
  return <Screen here={`/play/${theory.id}`}>{theory.pace === 'quick' ? <QuickCard initial={quickState(db, theory.id)} /> : <VisitCard key={theory.id} initial={cardState(db, theory.id)} />}</Screen>;
}
