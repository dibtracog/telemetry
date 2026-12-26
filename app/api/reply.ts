import type { DatabaseSync } from 'node:sqlite';
import { appDatabase } from '../../db/open.ts';

/** Reads the request, does the work, and turns anything the person can fix into a plain message. */
export async function reply(request: Request, work: (db: DatabaseSync, body: Record<string, unknown>) => unknown): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return Response.json({ error: "That request didn't make sense." }, { status: 400 });
  try {
    const result = work(appDatabase(), body as Record<string, unknown>);
    return result instanceof Response ? result : Response.json(result ?? {});
  } catch (error) {
    if (error instanceof RangeError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
