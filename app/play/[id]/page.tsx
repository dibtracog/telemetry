import { redirect } from 'next/navigation';

/** An old address, kept so that bookmarks still work. */
export default async function Play({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/theory/${encodeURIComponent((await params).id)}`);
}
