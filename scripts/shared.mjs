import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PORT = '4310';

const newest = (path) => {
  const info = statSync(path);
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))));
};

export function buildIsCurrent() {
  const stamp = join(root, '.next/BUILD_ID');
  if (!existsSync(stamp)) return false;
  const sources = ['app', 'db', 'engine', 'proxy.ts', 'next.config.ts', 'package.json'];
  return sources.every((s) => newest(join(root, s)) < statSync(stamp).mtimeMs);
}

/** What answers on the port: this app, something else, or nothing. */
export async function whoIsThere(port = PORT) {
  try {
    const page = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(5000) });
    return (await page.text()).includes('<title>Telemetry</title>') ? 'app' : 'other';
  } catch (error) {
    return error.name === 'TimeoutError' ? 'other' : 'nothing';
  }
}

export function powershell(script, values = {}) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { env: { ...process.env, ...values }, encoding: 'utf8', windowsHide: true }).trim();
}

/** Stops this project's server on the port, and nothing else. */
export function stopApp(port = PORT) {
  const script = `
    foreach ($c in Get-NetTCPConnection -State Listen -LocalPort $env:APP_PORT -ErrorAction SilentlyContinue) {
      $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"
      if ($p.CommandLine -and $p.CommandLine.Contains($env:APP_ROOT)) { Stop-Process -Id $p.ProcessId -Force; 'stopped' }
    }
    exit 0`;
  return powershell(script, { APP_PORT: port, APP_ROOT: join(root, 'node_modules') }).includes('stopped');
}
