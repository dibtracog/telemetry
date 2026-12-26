// Runs the app on this laptop only: node scripts/app.mjs <dev|build|start|typegen> [--data folder] [--port number]
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { buildIsCurrent, PORT, root, whoIsThere } from './shared.mjs';

const [mode = 'start', ...rest] = process.argv.slice(2);
const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
const port = option('--port') ?? PORT;

const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' };
if (option('--data')) env.TELEMETRY_DATA = resolve(root, option('--data'));

const next = (...args) => spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), ...args], { cwd: root, env, stdio: 'inherit' }).status ?? 1;

if (mode === 'start') {
  // Building underneath a running app would break it, so look first.
  const there = await whoIsThere(port);
  if (there === 'app') {
    console.log(`Telemetry is already running. Open http://127.0.0.1:${port}, or stop it with: npm run stop`);
    process.exit(0);
  }
  if (there === 'other') {
    console.error(`Another program is using port ${port}.`);
    process.exit(1);
  }
  if (!buildIsCurrent()) {
    const failed = next('build');
    if (failed) process.exit(failed);
  }
}
process.exit(mode === 'build' || mode === 'typegen' ? next(mode) : next(mode, '-H', '127.0.0.1', '-p', port));
