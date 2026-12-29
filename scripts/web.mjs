import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('web/public', { recursive: true });
for (const ext of ['js', 'wasm']) {
  const file = 'sql-wasm-browser.' + ext;
  copyFileSync('node_modules/sql.js/dist/' + file, 'web/public/' + file);
}
copyFileSync('app/icon.svg', 'web/public/icon.svg');
