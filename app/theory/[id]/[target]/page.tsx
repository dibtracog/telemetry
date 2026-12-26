import { notFound } from 'next/navigation';
import { targetPage } from '../../../../db/insights.ts';
import { appDatabase } from '../../../../db/open.ts';
import { findTheory } from '../../../../db/theories.ts';
import { Screen } from '../../../components/Bar.tsx';
import { Target } from '../../../components/Target.tsx';

export const dynamic = 'force-dynamic';

export default async function TargetDetails({ params }: { params: Promise<{ id: string; target: string }> }) {
  const db = appDatabase();
  const { id, target } = await params;
  const theory = findTheory(db, id);
  const page = theory && targetPage(db, theory, Number(target));
  if (!page) notFound();
  return (
    <Screen here={page.theory.pace === 'daily' ? '/' : `/play/${page.theory.id}`}>
      <Target page={page} />
    </Screen>
  );
}
