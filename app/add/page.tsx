import { appDatabase } from '../../db/open.ts';
import { SETUP_PROMPT } from '../../db/setup.ts';
import { sharedQuestions, stoppedTheories } from '../../db/theories.ts';
import { AddTheory } from '../components/AddTheory.tsx';
import { Screen } from '../components/Bar.tsx';

export const dynamic = 'force-dynamic';

export default async function Add({ searchParams }: { searchParams: Promise<{ by?: string }> }) {
  const db = appDatabase();
  const { by } = await searchParams;
  return (
    <Screen here="/add">
      <AddTheory key={by} byHand={by === 'hand'} prompt={SETUP_PROMPT} shared={sharedQuestions(db).map((q) => ({ id: Number(q.id), name: q.name }))} stopped={stoppedTheories(db)} />
    </Screen>
  );
}
