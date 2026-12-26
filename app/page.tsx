import { appDatabase } from '../db/open.ts';
import { quickState } from '../db/quick.ts';
import { activeTheories, leftRightTheory } from '../db/theories.ts';
import { cardState } from '../db/visits.ts';
import { Screen } from './components/Nav.tsx';
import { QuickCard } from './components/QuickCard.tsx';
import { VisitCard } from './components/VisitCard.tsx';

// Always read the latest from the database, and never while building.
export const dynamic = 'force-dynamic';

export default function Today() {
  const db = appDatabase();
  if (activeTheories(db, 'daily').length) {
    return (
      <Screen here="/">
        <VisitCard initial={cardState(db, null)} />
      </Screen>
    );
  }
  // Nothing of your own yet, so there is something to play instead of a blank page.
  const { id } = leftRightTheory(db);
  return (
    <Screen here={`/play/${id}`}>
      <QuickCard initial={quickState(db, id)} />
    </Screen>
  );
}
