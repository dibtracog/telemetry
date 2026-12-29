import { request } from './request.ts';
/** Reads what a person would type: 1,000 and 7.5 and 7,5 all work. */
export function readNumber(text: string): number | null {
  const plain = text.trim().replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

export type Sent = { ok: boolean; status: number; data: unknown; problem: string };

/** Talks to the app itself. A problem is always something that can be shown as it is. */
export async function post(url: string, body: unknown): Promise<Sent> {
  try {
    const response = await request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data: unknown = await response.json();
    return { ok: response.ok, status: response.status, data, problem: response.ok ? '' : ((data as { error?: string }).error ?? 'Something went wrong.') };
  } catch {
    return { ok: false, status: 0, data: null, problem: "That didn't work. Is the app still running?" };
  }
}
