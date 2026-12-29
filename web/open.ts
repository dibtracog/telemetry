import type { DatabaseSync } from 'node:sqlite';
import { UPGRADES, VERSION } from '../db/schema.ts';
export { together } from '../db/schema.ts';

type SQLite = {
  run(sql: string, args?: unknown[]): void;
  exec(sql: string, args?: unknown[]): { columns: string[]; values: unknown[][] }[];
  export(): Uint8Array;
  close(): void;
};
type Engine = { Database: new (bytes?: Uint8Array) => SQLite };
declare global {
  interface Window { initSqlJs(options: { locateFile(): string }): Promise<Engine> }
}

let engine: Engine;
let storage: IDBDatabase;
let ready: Promise<void> | undefined;
function init() {
  return ready ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/sql-wasm-browser.js';
    script.onerror = reject;
    script.onload = () => window.initSqlJs({ locateFile: () => '/sql-wasm-browser.wasm' }).then(sql => {
      engine = sql;
      const req = indexedDB.open('telemetry', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('data');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => { storage = req.result; resolve(); };
    }).catch(reject);
    document.head.append(script);
  });
}

const handles = new WeakMap<DatabaseSync, SQLite>();
export function connect(bytes?: Uint8Array) {
  const sql = new engine.Database(bytes);
  const db = {
    location: () => 'browser',
    close: () => sql.close(),
    exec: (query: string) => sql.run(query),
    prepare(query: string) {
      const all = (...args: unknown[]) => {
        const result = sql.exec(query, args)[0];
        return result?.values.map(row => Object.fromEntries(result.columns.map((c,i) => [c,row[i]]))) ?? [];
      };
      return {
        all, iterate: all, get: (...args: unknown[]) => all(...args)[0],
        run(...args: unknown[]) {
          sql.run(query, args);
          const [lastInsertRowid, changes] = sql.exec('SELECT last_insert_rowid(), changes()')[0].values[0];
          return { lastInsertRowid, changes };
        },
      };
    },
  } as unknown as DatabaseSync;
  handles.set(db, sql);
  return db;
}

export function openDatabase(bytes?: Uint8Array) {
  const db = connect(bytes);
  db.exec('PRAGMA foreign_keys=ON');
  const version = Number(db.prepare('PRAGMA user_version').get()!.user_version);
  if (version > VERSION) throw Error('Newer database');
  for (const upgrade of UPGRADES.slice(version)) db.exec(upgrade);
  if (version < VERSION) db.exec('PRAGMA user_version=' + VERSION);
  return db;
}

let current: DatabaseSync;
export const appDatabase = () => current;
export function sqliteCopy(db: DatabaseSync) {
  const bytes = handles.get(db)!.export();
  db.exec('PRAGMA foreign_keys=ON');
  return bytes;
}

let backup: string | undefined;
export function safetyCopy(_db: DatabaseSync, reason: string) { backup = reason; }

function read(key: string) {
  return new Promise<Uint8Array | undefined>((resolve, reject) => {
    const req = storage.transaction('data').objectStore('data').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// Reload under an origin-wide lock so a stale tab cannot overwrite another tab's work.
export async function local<T>(work: () => T | Promise<T>): Promise<T> {
  await init();
  return navigator.locks.request('telemetry-write', async () => {
    const before = await read('current');
    backup = undefined;
    current = openDatabase(before);
    try {
      const result = await work();
      const bytes = sqliteCopy(current);
      if (!before || bytes.length !== before.length || !bytes.every((v,i) => before[i] === v)) {
        await new Promise<void>((resolve, reject) => {
          const tx = storage.transaction('data', 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
          const store = tx.objectStore('data');
          if (before && backup) store.put(before, backup);
          store.put(bytes, 'current');
        });
      }
      return result;
    } finally { current.close(); }
  });
}

export async function previous(reason: string) {
  await init();
  return read(reason);
}
