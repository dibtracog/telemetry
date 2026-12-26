import { appDatabase } from '../../db/open.ts';
import { SETUP_PROMPT } from '../../db/setup.ts';
import { sharedQuestions } from '../../db/theories.ts';
import { Plant } from '../components/Plant.tsx';

export const dynamic = 'force-dynamic';

export default function Add() {
  return <Plant prompt={SETUP_PROMPT} shared={sharedQuestions(appDatabase()).map((q) => ({ id: Number(q.id), name: q.name, type: q.type }))} />;
}
