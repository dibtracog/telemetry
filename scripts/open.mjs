// One-click start: runs the app hidden if it isn't running yet, then opens it in the browser.
import { spawn } from 'node:child_process';
import { appendFileSync, closeSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { PORT, root, whoIsThere } from './shared.mjs';

const log = join(process.env.TELEMETRY_DATA ?? join(root, 'data'), 'app.log');
const show = (program, ...args) => spawn(program, args, { detached: true, stdio: 'ignore' }).unref();

const there = await whoIsThere();
let problem = there === 'other' ? `Another program is using port ${PORT}, so Telemetry can't start.` : '';
if (there === 'nothing' || there === 'starting') {
  mkdirSync(process.env.TELEMETRY_DATA ?? join(root, 'data'), { recursive: true });
  const deadline = Date.now() + 180_000;
  let failed = false;
  let pending = false;
  if (there === 'nothing') {
    pending = true;
    const out = openSync(log, 'a');
    const app = spawn(process.execPath, [join(root, 'scripts/app.mjs'), 'start', '--desktop'], {
      cwd: root, detached: true, windowsHide: true, stdio: ['ignore', out, out, 'ipc']
    });
    closeSync(out);
    app.once('error', () => { failed = true; });
    // Another launch can be ready before this child has even started. Wait for
    // our child to bind or concede the port before reporting either launch ready.
    app.once('message', () => {
      pending = false;
      if (app.connected) app.disconnect();
    });
    app.once('exit', code => { pending = false; failed = code !== 0; });
    app.channel.unref();
    app.unref();
  }
  while (!failed && Date.now() < deadline && (pending || (await whoIsThere()) !== 'app')) await wait(80);
  if ((await whoIsThere()) !== 'app') problem = "Telemetry didn't start. The details are above.";
}

if (problem) {
  mkdirSync(process.env.TELEMETRY_DATA ?? join(root, 'data'), { recursive: true });
  appendFileSync(log, `\n${problem}\n`);
  console.error(problem);
  if (!process.argv.includes('--quiet')) show('notepad.exe', log);
  process.exitCode = 1;
} else if (!process.argv.includes('--quiet')) {
  show('explorer.exe', `http://127.0.0.1:${PORT}/`);
}
