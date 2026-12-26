// Runs the app on this laptop only: node scripts/app.mjs <dev|build|start|typegen> [--data folder] [--port number]
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildIsCurrent, PORT, root, whoIsThere } from './shared.mjs';

const [mode = 'start', ...rest] = process.argv.slice(2);
const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
const port = option('--port') ?? PORT;

const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
if (option('--data')) env.TELEMETRY_DATA = resolve(root, option('--data'));

// Started from the desktop there is no terminal, and Windows would open an empty one for it.
const windowsHide = !process.stdout.isTTY;
const next = (...args) => spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), ...args], { cwd: root, env, stdio: 'inherit', windowsHide }).status ?? 1;

if (mode === 'start') {
  // Building underneath a running app would break it, so look first.
  const there = await whoIsThere(port);
  if (there === 'app' || there === 'starting') {
    console.log(`Telemetry is already running. Open http://127.0.0.1:${port}, or stop it with: npm run stop`);
    process.exit(0);
  }
  if (there === 'other') {
    console.error(`Another program is using port ${port}.`);
    process.exit(1);
  }
  Object.assign(process.env, env, { NODE_ENV: 'production' });
  const { serve } = await import('./server.mjs');
  await serve(Number(port), rest.includes('--desktop'), async () => {
    if (buildIsCurrent()) return;
    const child = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'], { cwd: root, env, stdio: 'inherit', windowsHide });
    const [status] = await once(child, 'exit');
    if (status !== 0) throw Error('Could not prepare the updated build.');
  });
} else process.exit(mode === 'build' || mode === 'typegen' ? next(mode) : next(mode, '-H', '127.0.0.1', '-p', port));
