import { notFound } from 'next/navigation';
import { targetPage } from '../../../../db/insights.ts';
import { appDatabase } from '../../../../db/open.ts';
import { days, paints } from '../../../../db/picture.ts';
import { findTheory } from '../../../../db/theories.ts';
import { asks } from '../../../../db/visits.ts';
import { Days } from '../../../components/Days.tsx';

export const dynamic = 'force-dynamic';

/** Every day so far for one result. */
export default async function TargetDetails({ params }: { params: Promise<{ id: string; target: string }> }) {
  const db = appDatabase();
  const { id, target } = await params;
  const theory = findTheory(db, id);
  const page = theory && targetPage(db, theory, Number(target));
  if (!page) notFound();
  return <Days page={page} days={days(db, theory)} asks={asks(db, [theory], undefined)} paint={paints(db, [theory])} />;
}
