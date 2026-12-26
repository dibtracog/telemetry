import { appDatabase } from '../../../db/open.ts';
import { exportData, type Format } from '../../../db/transfer.ts';

export const dynamic = 'force-dynamic';
export function GET(request: Request): Response {
  const format = new URL(request.url).searchParams.get('format') as Format;
  const types = { json: 'application/json', csv: 'text/csv; charset=utf-8', sqlite: 'application/vnd.sqlite3' };
  if (!Object.hasOwn(types,format)) return Response.json({ error: 'Choose json, csv or sqlite.' }, { status: 400 });
  const data = exportData(appDatabase(false),format);
  return new Response(new Uint8Array(data), { headers: {
    'Content-Type': types[format], 'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="telemetry-${new Date().toISOString().slice(0,10)}.${format === 'sqlite' ? 'db' : format}"`,
  } });
}
