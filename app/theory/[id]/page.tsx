import { notFound } from 'next/navigation';
import { theoryMap } from '../../../db/insights.ts';
import { appDatabase } from '../../../db/open.ts';
import { findTheory } from '../../../db/theories.ts';
import { theoryPage } from '../../../db/visits.ts';
import { Screen } from '../../components/Bar.tsx';
import { Theory } from '../../components/Theory.tsx';

export const dynamic = 'force-dynamic';

export default async function TheoryDetails({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  const map = theoryMap(db, theory.id);
  return (
    <Screen here={theory.pace === 'daily' ? '/' : `/play/${theory.id}`}>
      <Theory page={theoryPage(db, theory.id)} map={map} />
    </Screen>
  );
}
