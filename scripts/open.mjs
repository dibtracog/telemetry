// One-click start: runs the app hidden if it isn't running yet, then opens it in the browser.
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { buildIsCurrent, PORT, root, stopApp, whoIsThere } from './shared.mjs';

const log = join(root, 'data', 'app.log');
const show = (program, ...args) => spawn(program, args, { detached: true, stdio: 'ignore' }).unref();

let there = await whoIsThere();
if (there === 'app' && !buildIsCurrent()) {
  // The app was updated since it started.
  stopApp();
  await wait(500);
  there = await whoIsThere();
}

let problem = there === 'other' ? `Another program is using port ${PORT}, so Telemetry can't start.` : '';
if (there === 'nothing') {
  mkdirSync(join(root, 'data'), { recursive: true });
  const out = openSync(log, 'w');
  const app = spawn(process.execPath, [join(root, 'scripts/app.mjs'), 'start'], { cwd: root, detached: true, windowsHide: true, stdio: ['ignore', out, out] });
  // After an impatient second double-click, this one ends while the first is still starting. Give that one time.
  let giveUp = Date.now() + 180_000;
  app.on('exit', () => (giveUp = Date.now() + 20_000));
  app.unref();
  // The first start after an update builds the app, which takes a little longer.
  while (Date.now() < giveUp && (await whoIsThere()) !== 'app') await wait(250);
  if ((await whoIsThere()) !== 'app') problem = "Telemetry didn't start. The details are above.";
}

if (problem) {
  mkdirSync(join(root, 'data'), { recursive: true });
  writeSync(openSync(log, 'a'), `\n${problem}\n`);
  console.error(problem);
  if (!process.argv.includes('--quiet')) show('notepad.exe', log);
  process.exitCode = 1;
} else if (!process.argv.includes('--quiet')) {
  show('explorer.exe', `http://127.0.0.1:${PORT}/`);
}
