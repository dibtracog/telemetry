import { notFound, redirect } from 'next/navigation';
import { appDatabase } from '../../../db/open.ts';
import { insideView } from '../../../db/picture.ts';
import { findTheory } from '../../../db/theories.ts';
import { Bubbles } from '../../components/Bubbles.tsx';

export const dynamic = 'force-dynamic';

export default async function InsidePage({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const theory = findTheory(db, (await params).id);
  if (!theory) notFound();
  const view = insideView(db, theory);
  // There is no call until the missed days are filled in or skipped.
  if (view.mode === 'missing') redirect('/today');
  return <Bubbles key={theory.id} view={view} />;
}
