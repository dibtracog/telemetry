import { appDatabase } from '../db/open.ts';
import { quickState } from '../db/quick.ts';
import { leftRightTheory } from '../db/theories.ts';
import { QuickCard } from './components/QuickCard.tsx';

// Always read the latest from the database, and never while building.
export const dynamic = 'force-dynamic';

export default function Today() {
  const db = appDatabase();
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <QuickCard initial={quickState(db, leftRightTheory(db).id)} />
    </main>
  );
}
