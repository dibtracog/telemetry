import { readSetup } from '../../../db/setup.ts';
import { reply } from '../reply.ts';

/** Checks a pasted reply and shows what it would make. Saves nothing. */
export const POST = (request: Request): Promise<Response> => reply(request, (db, { text }) => readSetup(db, text));
