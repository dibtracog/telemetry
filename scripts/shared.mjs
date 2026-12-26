import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = process.env.TELEMETRY_PORT ?? '4310';
export const identity = createHash('sha256').update(root).digest('hex').slice(0, 24);

const newest = (path) => {
  const info = statSync(path);
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))));
};

export function buildIsCurrent() {
  const stamp = join(root, '.next/BUILD_ID');
  if (!existsSync(stamp)) return false;
  const sources = ['app', 'db', 'engine', 'proxy.ts', 'next.config.ts', 'package.json', 'package-lock.json', 'instrumentation-client.ts'];
  return sources.every((s) => newest(join(root, s)) < statSync(stamp).mtimeMs);
}

/** What answers on the port: this app, something else, or nothing. */
export async function whoIsThere(port = PORT) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health`, { headers: { connection: 'close' }, signal: AbortSignal.timeout(1500), redirect: 'error' });
    const state = await response.json().catch(() => null);
    return state?.identity === identity ? (state.ready ? 'app' : 'starting') : 'other';
  } catch (error) {
    return error.cause?.code === 'ECONNREFUSED' ? 'nothing' : 'other';
  }
}

export function powershell(script, values = {}) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, ...values }, encoding: 'utf8', windowsHide: true }).trim();
}

/** Stops this project's server on the port, and nothing else. */
export async function stopApp(port = PORT) {
  const state = await whoIsThere(port);
  if (state === 'nothing') return false;
  if (state !== 'app') throw Error('Cannot verify a ready Telemetry server on that port.');
  const reply = await fetch(`http://127.0.0.1:${port}/api/stop`, {
    method: 'POST', headers: { connection: 'close', 'x-telemetry-stop': identity }, redirect: 'error', signal: AbortSignal.timeout(3000)
  });
  if (!reply.ok) throw Error('The server refused to stop.');
  for (let n = 0; n < 100; n++) {
    await wait(50);
    if (await whoIsThere(port) === 'nothing') return true;
  }
  throw Error('Still waiting for Telemetry to stop.');
}
