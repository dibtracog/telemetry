import { NextResponse, type NextRequest } from 'next/server';

const HOME = new Set(['127.0.0.1', 'localhost']);

/** Turns away requests that don't come from the app itself, such as another website open in the browser. */
export function proxy(request: NextRequest): NextResponse {
  const host = request.headers.get('host') ?? '';
  const refuse = (): NextResponse => new NextResponse('Not allowed', { status: 403 });
  if (!HOME.has(host.replace(/:\d+$/, ''))) return refuse();
  const reading = request.method === 'GET' || request.method === 'HEAD';
  if (!reading && request.headers.get('origin') !== `http://${host}`) return refuse();
  return NextResponse.next();
}
