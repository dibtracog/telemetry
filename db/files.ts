import { createHash, randomUUID } from 'node:crypto';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { backupFolder, backupTo } from './backup.ts';

function scratch<T>(work: (file: string) => T): T {
  const dir = mkdtempDisposableSync(join(tmpdir(), 'telemetry-transfer-'));
  try { return work(join(dir.path, 'transfer.db')); }
  finally { dir.remove(); }
}


export function readSqlite<T>(bytes: Uint8Array, work: (source: DatabaseSync) => T): T {
  return scratch(file => {
    writeFileSync(file, bytes);
    const source = new DatabaseSync(file, { readOnly: true });
    try { return work(source); } finally { source.close(); }
  });
}

export function sqliteCopy(db: DatabaseSync) {
  return scratch(file => { backupTo(db,file); return readFileSync(file); });
}

export function safetyCopy(db: DatabaseSync, reason: string) {
  const path = db.location();
  if (!path) throw new RangeError('A file-backed database is required for a safety backup.');
  backupTo(db, join(backupFolder(path), reason + '-' + randomUUID() + '.db'));
}

export const digest = (rows: unknown, format: string, file: Uint8Array) =>
  createHash('sha256').update(JSON.stringify(rows)).update(format).update(file).digest('hex');

export const encode = (text: string) => Buffer.from(text);
