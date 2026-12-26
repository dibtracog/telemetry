import { whatIf } from '../../../db/insights.ts';
import { reply } from '../reply.ts';

/** The calls with other clues. Saves nothing. */
export const POST = (request: Request): Promise<Response> =>
  reply(request, (db, { theory, clues }) => {
    if (typeof theory !== 'number' || typeof clues !== 'object' || !clues) throw new RangeError('Which clues?');
    return { calls: whatIf(db, theory, clues as Record<string, unknown>) };
  });
