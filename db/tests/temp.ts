import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import { openDatabase } from '../open.ts';

/** Databases in a temporary folder, closed and removed when the tests are done. */
export function temporary(): { folder: string; open: (path?: string) => { db: DatabaseSync; path: string } } {
  const folder = mkdtempSync(join(tmpdir(), 'telemetry-test-'));
  const opened: DatabaseSync[] = [];
  let files = 0;
  after(() => {
    for (const db of opened) if (db.isOpen) db.close();
    rmSync(folder, { recursive: true });
  });
  return {
    folder,
    open(path = join(folder, `${files++}`, 'telemetry.db')) {
      const db = openDatabase(path);
      opened.push(db);
      return { db, path };
    },
  };
}
