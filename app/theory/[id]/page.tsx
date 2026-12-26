import { notFound } from 'next/navigation';
import { theoryMap } from '../../../db/insights.ts';
import { appDatabase } from '../../../db/open.ts';
import { findTheory, MAX_CLUES, sharedQuestions } from '../../../db/theories.ts';
import { theoryPage } from '../../../db/visits.ts';
import { Screen } from '../../components/Bar.tsx';
import { Theory } from '../../components/Theory.tsx';

export const dynamic = 'force-dynamic';

export default async function TheoryDetails({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  const used = new Set([...theory.targets, ...theory.clues].map((q) => q.id));
  const shared = theory.pace === 'daily' ? sharedQuestions(db).filter((q) => !used.has(q.id)).map((q) => ({ id: Number(q.id), name: q.name })) : [];
  const map = theoryMap(db, theory.id);
  return (
    <Screen here={theory.pace === 'daily' ? '/' : `/play/${theory.id}`}>
      <Theory page={theoryPage(db, theory.id)} map={map} shared={shared} room={MAX_CLUES - theory.clues.length} />
    </Screen>
  );
}
