import { findTheory } from '../../../db/theories.ts';
import { cardState, settle, Stale } from '../../../db/visits.ts';
import { reply } from '../reply.ts';

export const POST = (request: Request): Promise<Response> =>
  reply(request, (db, { theory, at, answers }) => {
    const each = theory !== null;
    if (typeof at !== 'number' || typeof answers !== 'object' || !answers || (each && findTheory(db, String(theory))?.pace !== 'each_time')) throw new RangeError('That answer is incomplete.');
    const id = each ? (theory as number) : null;
    try {
      return settle(db, id, at, answers as Record<string, unknown>);
    } catch (error) {
      // Another tab got there first: send back where things really stand.
      if (error instanceof Stale) return Response.json({ reveals: [], state: cardState(db, id) }, { status: 409 });
      throw error;
    }
  });
