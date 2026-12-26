import { notFound } from 'next/navigation';
import { managed } from '../../../../db/manage.ts';
import { appDatabase } from '../../../../db/open.ts';
import { colours } from '../../../../db/picture.ts';
import { Edit } from '../../../components/Edit.tsx';

export const dynamic = 'force-dynamic';

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const db = appDatabase();
  const { id } = await params;
  const theory = managed(db).find((t) => String(t.id) === id);
  if (!theory) notFound();
  return <Edit theory={theory} colours={colours(db, theory.id)} />;
}
