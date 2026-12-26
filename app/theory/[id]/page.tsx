import { notFound } from 'next/navigation';
import { appDatabase } from '../../../db/open.ts';
import { findTheory, MAX_CLUES, sharedQuestions } from '../../../db/theories.ts';
import { theoryPage } from '../../../db/visits.ts';
import { Screen } from '../../components/Nav.tsx';
import { TheoryEditor } from '../../components/TheoryEditor.tsx';

export const dynamic = 'force-dynamic';

export default async function TheoryDetails({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory || theory.pace === 'quick') notFound();
  const used = new Set([...theory.targets, ...theory.clues].map((q) => q.id));
  const shared = theory.pace === 'daily' ? sharedQuestions(db).filter((q) => !used.has(q.id)).map((q) => ({ id: Number(q.id), name: q.name })) : [];
  return (
    <Screen here={`/theory/${theory.id}`}>
      <TheoryEditor page={theoryPage(db, theory.id)} shared={shared} room={MAX_CLUES - theory.clues.length} />
    </Screen>
  );
}
