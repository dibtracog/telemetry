// Run after npm run build. Always uses its own port and disposable database.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempDisposableSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { buildIsCurrent, root, stopApp, whoIsThere } from './shared.mjs';

test('desktop lifecycle and production API on an isolated database', { timeout: 70000 }, async t => {
  assert.ok(buildIsCurrent(), 'Build the latest sources first.');
  const dir = mkdtempDisposableSync(join(tmpdir(),'telemetry-desktop-'));
  const other = createServer((_, res) => res.end('another service'));
  other.listen(0, '127.0.0.1');
  await once(other,'listening');
  const port = other.address().port;
  const origin = 'http://127.0.0.1:' + port;
  const env = { ...process.env, TELEMETRY_PORT: String(port), TELEMETRY_DATA: dir.path };
  const run = () => spawn(process.execPath, ['scripts/app.mjs','start','--desktop'], { cwd: root, env, stdio:'inherit', windowsHide:true });
  const post = (url,body,headers={}) => fetch(origin + '/api/' + url,{method:'POST',headers:{origin,...headers},body});
  const session = async () => {
    const controller = new AbortController();
    const r = await fetch(origin+'/api/session',{signal:controller.signal});
    assert.equal(r.status,200);
    return controller;
  };
  assert.equal(await whoIsThere(port),'other');
  await assert.rejects(stopApp(port));
  await new Promise(resolve => other.close(resolve));
  const start = performance.now();
  const child = run();
  const exited = once(child,'exit');
  try {
    while (performance.now() - start < 15000 && child.exitCode === null && await whoIsThere(port) !== 'app') await wait(35);
    assert.equal(await whoIsThere(port),'app');
    t.diagnostic('Cold readiness: ' + Math.round(performance.now()-start) + ' ms');
    const warm = performance.now();
    const repeat = spawn(process.execPath,['scripts/open.mjs','--quiet'],{cwd:root,env,stdio:'inherit',windowsHide:true});
    assert.equal((await once(repeat,'exit'))[0],0);
    t.diagnostic('Warm launcher: ' + Math.round(performance.now()-warm) + ' ms');
    const a = await session(), b = await session();
    a.abort();
    const home = await fetch(origin+'/');
    assert.equal(home.status,200);
    assert.match(await home.text(),/Telemetry/);
    assert.equal((await post('stop','')).status,403);
    const plan = {pace:'each_time', targets:[{name:'Study',type:'number'}],clues:[]};
    const created = await post('theories',JSON.stringify({change:'create',plan}));
    assert.equal(created.status,200);
    const data = await fetch(origin+'/api/export?format=json');
    assert.equal(data.status,200);
    const file = await data.text();
    const preview = await (await post('import?format=json',file)).json();
    assert.equal(preview.after.theories,1);
    const applied = await (await post('import?format=json',file,{'x-telemetry-preview':preview.preview})).json();
    assert.equal(applied.applied,true);
    await wait(8300);
    assert.equal(await whoIsThere(port),'app');
    b.abort();
    await wait(300);
    const reload = await session();
    await wait(8200);
    assert.equal(await whoIsThere(port),'app');
    reload.abort();
    assert.equal((await exited)[0],0);
    assert.equal(await whoIsThere(port),'nothing');
    // Restart through the real detached launcher. Two clicks must share a server.
    const launch = async () => {
      const launcher = spawn(process.execPath,['scripts/open.mjs','--quiet'],{ cwd: root, env, stdio:'inherit', windowsHide:true });
      assert.equal((await once(launcher,'exit'))[0],0);
    };
    await Promise.all([launch(),launch()]);
    assert.equal(await whoIsThere(port),'app');
    const persisted = await (await fetch(origin+'/api/export?format=json')).json();
    assert.equal(persisted.tables.theories.length,1);
    const log = readFileSync(join(dir.path,'app.log'),'utf8');
    assert.equal(log.match(/Telemetry ready/g)?.length, 1, 'Only one server should start');
    t.diagnostic('Two simultaneous launches reused the same persistent database.');
    assert.equal(await stopApp(port),true);
    t.diagnostic('Manual stop released the port.');
    assert.equal(await whoIsThere(port),'nothing');
  } finally {
    if (await whoIsThere(port) === 'app') await stopApp(port);
    await exited;
    // The OS can take a moment to release the detached child's inherited log handle.
    for (let attempt = 0; ; attempt++) {
      try { dir.remove(); break; }
      catch (e) {
        if (!['EPERM','EBUSY'].includes(e.code) || attempt >= 20) {
          t.diagnostic('Remaining test files: ' + readdirSync(dir.path).join(', '));
          throw e;
        }
        await wait(250);
      }
    }
  }
});
