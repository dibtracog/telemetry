import { skipMissing } from '../../../db/visits.ts';
import { reply } from '../reply.ts';

export const POST = (request: Request): Promise<Response> => reply(request, (db) => skipMissing(db));
