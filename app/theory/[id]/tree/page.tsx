import { notFound } from 'next/navigation';
import { appDatabase } from '../../../../db/open.ts';
import { forest } from '../../../../db/picture.ts';
import { Tree } from '../../../components/Tree.tsx';

export const dynamic = 'force-dynamic';

/** One tree, at any age it has been. */
export default async function TreePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const tree = forest(appDatabase()).find((t) => String(t.id) === id);
  if (!tree) notFound();
  return <Tree tree={tree} fresh={(await searchParams).new !== undefined} />;
}
