import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** How many daily backups to keep. */
export const KEEP = 7;
const DAILY = /^telemetry-\d{4}-\d\d-\d\d\.db$/;

export const backupFolder = (path: string): string => join(dirname(path), 'backups');

function check(path: string): void {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const { integrity_check: result } = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (result !== 'ok') throw new Error(`${path} is damaged: ${result}`);
    if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('This backup contains broken references.');
    for (const table of ['answers','calls','turns','theories','questions','theory_questions']) db.prepare('SELECT 1 FROM ' + table + ' LIMIT 1').get();
  } finally {
    db.close();
  }
}

/** Copies the whole database to a file, and only gives it its real name once it has been checked. */
export function backupTo(db: DatabaseSync, file: string): void {
  mkdirSync(dirname(file), { recursive: true });
  const unfinished = `${file}.part`;
  rmSync(unfinished, { force: true });
  db.prepare('VACUUM INTO ?').run(unfinished);
  check(unfinished);
  renameSync(unfinished, file);
}

/** One backup a day, made before that day's first change. Only the oldest daily ones are ever removed. */
export function dailyBackup(db: DatabaseSync, path: string, today: string): boolean {
  const folder = backupFolder(path);
  const file = join(folder, `telemetry-${today}.db`);
  if (existsSync(file)) return false;
  if (!db.prepare('SELECT 1 FROM answers LIMIT 1').get()) return false;
  backupTo(db, file);
  for (const old of listDaily(folder).slice(KEEP)) rmSync(join(folder, old));
  return true;
}

/** Newest first. */
export const listDaily = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder).filter((f) => DAILY.test(f)).sort().reverse() : []);

/** Puts a backup back. What was there is set aside, never deleted. The app must not be running. */
export function restore(path: string, backup: string, stamp: string): string | null {
  check(backup);
  // Finish and verify the copy before moving anything out of the way.
  const staged = path + '.' + randomUUID() + '.part';
  copyFileSync(backup, staged);
  check(staged);
  let aside: string | null = null;
  if (existsSync(path)) {
    aside = join(backupFolder(path), `replaced-${stamp}.db`);
    mkdirSync(dirname(aside), { recursive: true });
    if (existsSync(aside)) throw new Error('A previous restore is already saved under that name.');
    renameSync(path, aside);
  }
  try {
    renameSync(staged, path);
  } catch (e) {
    if (aside && !existsSync(path)) renameSync(aside,path);
    throw e;
  }
  return aside;
}
