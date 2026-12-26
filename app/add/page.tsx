import { appDatabase } from '../../db/open.ts';
import { sharedQuestions, stoppedTheories } from '../../db/theories.ts';
import { AddTheory } from '../components/AddTheory.tsx';
import { Screen } from '../components/Nav.tsx';

export const dynamic = 'force-dynamic';

export default function Add() {
  const db = appDatabase();
  return (
    <Screen here="/add">
      <AddTheory shared={sharedQuestions(db).map((q) => ({ id: Number(q.id), name: q.name }))} stopped={stoppedTheories(db)} />
    </Screen>
  );
}
