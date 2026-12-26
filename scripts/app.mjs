// Runs the app on this laptop only: node scripts/app.mjs <dev|build|start|typegen> [--data folder] [--port number]
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [mode = 'start', ...rest] = process.argv.slice(2);
const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);

const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
if (option('--data')) env.TELEMETRY_DATA = resolve(root, option('--data'));

const next = (...args) => spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), ...args], { cwd: root, env, stdio: 'inherit' }).status ?? 1;

const newest = (path) => {
  const info = statSync(path);
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(0, ...readdirSync(path).map((name) => newest(join(path, name))));
};

function buildIsCurrent() {
  const stamp = join(root, '.next/BUILD_ID');
  if (!existsSync(stamp)) return false;
  const sources = ['app', 'db', 'engine', 'proxy.ts', 'next.config.ts', 'package.json'];
  return sources.every((s) => newest(join(root, s)) < statSync(stamp).mtimeMs);
}

if (mode === 'start' && !buildIsCurrent()) {
  const failed = next('build');
  if (failed) process.exit(failed);
}
process.exit(mode === 'build' || mode === 'typegen' ? next(mode) : next(mode, '-H', '127.0.0.1', '-p', option('--port') ?? '4310'));
