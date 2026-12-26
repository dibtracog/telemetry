// Desktop-only HTTP wrapper. Reserve the port before loading Next so simultaneous
// launches share one process. Never stop a process by guessing from its port.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { root, identity } from './shared.mjs';

export async function serve(port, desktop, prepareBuild) {
  const hostname = '127.0.0.1';
  const origins = new Set([hostname, 'localhost'].map(host => host + ':' + port));
  const sessions = new Set();
  let timer, closing = false, ready = false;
  let app, handle;
  function idle(ms = 8000) {
    clearTimeout(timer);
    if (desktop && !closing && !sessions.size) timer = setTimeout(stop, ms);
  }
  async function stop() {
    if (closing) return;
    closing = true;
    clearTimeout(timer);
    for (const response of sessions) response.end();
    // Finish current requests before closing the SQLite connection.
    await new Promise(resolve => server.close(resolve));
    await app?.close();
    if (globalThis.telemetryDb?.isOpen) globalThis.telemetryDb.close();
    process.exit(0);
  }
  const server = createServer(async (req, res) => {
    if (!origins.has(req.headers.host)) return res.writeHead(403).end();
    res.setHeader('Connection', 'close');
    if (req.url === '/api/health' && req.method === 'GET') {
      res.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ identity, ready: ready && !closing, pid: process.pid }));
    }
    res.removeHeader('Connection');
    if (!ready || closing) return res.writeHead(503).end();
    if (req.url === '/api/stop') {
      if (req.method !== 'POST' || req.headers.origin || req.headers['x-telemetry-stop'] !== identity) return res.writeHead(403).end();
      res.writeHead(204, { Connection: 'close' }).end();
      return stop();
    }
    if (req.url === '/api/session') {
      if (req.method !== 'GET' || (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)) return res.writeHead(403).end();
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      res.write(': connected\n\n');
      sessions.add(res);
      clearTimeout(timer);
      res.once('close', () => {
        sessions.delete(res);
        idle();
      });
      return;
    }
    if (req.headers.accept?.includes('text/html')) idle(60000);
    try {
      await handle(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
      console.error('A local request failed.');
    }
  });
  server.listen({ port, host: hostname, exclusive: true });
  try {
    await once(server, 'listening');
  } catch (error) {
    if (error.code === 'EADDRINUSE' && desktop) return;
    throw error;
  }
  try {
    process.send?.('bound');
    await prepareBuild();
    const { default: next } = await import('next');
    app = next({ dev: false, dir: root, hostname, port });
    handle = app.getRequestHandler();
    await app.prepare();
    ready = true;
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    idle(60000);
    console.log('Telemetry ready at http://' + hostname + ':' + port);
  } catch (error) {
    server.close();
    throw error;
  }
}
