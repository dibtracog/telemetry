import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { backupFolder, backupTo, dailyBackup } from './backup.ts';
import { dayOf } from './days.ts';

import { UPGRADES, VERSION, together } from './schema.ts';
export { together };

export function openDatabase(path: string): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (version > VERSION) {
    db.close();
    throw new Error('This data was saved by a newer version of the app.');
  }
  if (version < VERSION) {
    const safety = join(backupFolder(path), `before-version-${VERSION}.db`);
    if (version > 0 && !existsSync(safety)) backupTo(db, safety);
    together(db, () => {
      for (const upgrade of UPGRADES.slice(version)) db.exec(upgrade);
      db.exec(`PRAGMA user_version = ${VERSION}`);
    });
  }
  return db;
}

const shared = globalThis as { telemetryDb?: DatabaseSync; telemetryPath?: string };

export const databasePath = (): string => join(process.env.TELEMETRY_DATA ?? join(process.cwd(), 'data'), 'telemetry.db');

/** The app's own database. Tests and trial runs point TELEMETRY_DATA somewhere else. */
export function appDatabase(backup = true): DatabaseSync {
  if (!shared.telemetryDb) {
    shared.telemetryPath = databasePath();
    shared.telemetryDb = openDatabase(shared.telemetryPath);
  }
  if (backup) dailyBackup(shared.telemetryDb, shared.telemetryPath!, dayOf(new Date()));
  return shared.telemetryDb;
}
