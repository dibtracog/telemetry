// Lists the backups, or puts one back: npm run restore [-- telemetry-2026-12-26.db]
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { backupFolder, listDaily, restore } from '../db/backup.ts';
import { root, whoIsThere } from './shared.mjs';

const path = join(process.env.TELEMETRY_DATA ?? join(root, 'data'), 'telemetry.db');
const folder = backupFolder(path);
const name = process.argv[2];

if (!name) {
  const all = listDaily(folder);
  const imports = existsSync(folder) ? readdirSync(folder).filter(f => f.startsWith('before-import-') && f.endsWith('.db')) : [];
  if (imports.length) console.log('Before importing:\n' + imports.join('\n'));
  const deletions = existsSync(folder) ? readdirSync(folder).filter((f) => f.startsWith('before-deleting-')).sort().reverse() : [];
  console.log(all.length ? `Backups, newest first:\n${all.map((f) => `  ${f}`).join('\n')}\n\nTo put one back: npm run restore -- ${all[0]}` : 'There are no backups yet. The first is made once you have recorded something.');
  if (deletions.length) console.log(`\nMade just before you deleted a theory:\n${deletions.map((f) => `  ${f}`).join('\n')}`);
} else if (!existsSync(join(folder, basename(name)))) {
  console.error(`There is no backup called ${name}.`);
  process.exitCode = 1;
} else if (!process.env.TELEMETRY_DATA && (await whoIsThere()) !== 'nothing') {
  console.error('Stop the app first: npm run stop');
  process.exitCode = 1;
} else {
  const aside = restore(path, join(folder, basename(name)), new Date().toISOString().replace(/[:.]/g, '-'));
  console.log(`Restored ${basename(name)}.${aside ? `\nWhat was there before is kept in ${aside}` : ''}`);
}
