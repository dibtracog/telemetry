import { appDatabase } from '../../../db/open.ts';
import { answerQuick, quickState, StaleTurn } from '../../../db/quick.ts';

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { theory?: unknown; turn?: unknown; value?: unknown } | null;
  const { theory, turn, value } = body ?? {};
  if (typeof theory !== 'number' || typeof turn !== 'number' || typeof value !== 'number') return Response.json({ error: 'That answer is incomplete.' }, { status: 400 });
  try {
    return Response.json(answerQuick(appDatabase(), theory, turn, value));
  } catch (error) {
    // Another tab got there first: send back where things really stand.
    if (error instanceof StaleTurn) return Response.json(quickState(appDatabase(), theory), { status: 409 });
    if (error instanceof RangeError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
