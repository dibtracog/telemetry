import { appDatabase } from '../../../db/open.ts';
import { importData, type Format } from '../../../db/transfer.ts';

const LIMIT = 32 * 1024 * 1024;
const tooLarge = () => Response.json({ error: 'The file exceeds 32 MiB.' }, { status: 413 });

export async function POST(request: Request): Promise<Response> {
  const format = new URL(request.url).searchParams.get('format') as Format;
  if (!['json','csv','sqlite'].includes(format) || !request.body) return Response.json({ error: 'Choose an export file and its format.' }, { status: 400 });
  if (Number(request.headers.get('content-length')) > LIMIT) return tooLarge();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > LIMIT) { await reader.cancel(); return tooLarge(); }
    chunks.push(value);
  }
  const confirm = request.headers.get('x-telemetry-preview') ?? undefined;
  try {
    const result = importData(appDatabase(false), format, Buffer.concat(chunks), confirm);
    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
