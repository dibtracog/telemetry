import { notFound } from 'next/navigation';
import { theoryMap } from '../../../../../db/insights.ts';
import { appDatabase } from '../../../../../db/open.ts';
import { linkDays } from '../../../../../db/picture.ts';
import { findTheory } from '../../../../../db/theories.ts';
import { LinkView } from '../../../../components/LinkView.tsx';

export const dynamic = 'force-dynamic';

export default async function LinkPage({ params, searchParams }: { params: Promise<{ id: string; clue: string }>; searchParams: Promise<{ target?: string }> }) {
  const db = appDatabase();
  const { id, clue } = await params;
  const theory = findTheory(db, id);
  if (!theory) notFound();
  const targets = theory.targets.map((t) => Number(t.id)).filter((t) => t !== Number(clue));
  const asked = Number((await searchParams).target);
  const target = targets.includes(asked) ? asked : targets[0];
  const { links } = theoryMap(db, theory.id);
  const views = (theory.pace === 'daily' ? (['next', 'same'] as const) : (['entry'] as const)).flatMap((when) => linkDays(db, theory, Number(clue), target, when, links) ?? []);
  if (!views.length) notFound();
  const at = targets.indexOf(target);
  return <LinkView theory={theory.id} views={views} others={[...targets.slice(at + 1), ...targets.slice(0, at)]} />;
}
