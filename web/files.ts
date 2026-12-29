import type { DatabaseSync } from 'node:sqlite';
import { connect } from './open.ts';
export { sqliteCopy, safetyCopy } from './open.ts';

export const encode = (text: string) => new TextEncoder().encode(text);
export function readSqlite<T>(bytes: Uint8Array, work: (source: DatabaseSync) => T) {
  const source = connect(bytes);
  try { return work(source); } finally { source.close(); }
}

// The preview and confirmation run in the same tab. Compare both inputs byte for byte.
let last: { state: string; file: Uint8Array; id: string } | undefined;
export function digest(rows: unknown, format: string, file: Uint8Array) {
  const state = format + JSON.stringify(rows);
  if (!last || last.state !== state || last.file.length !== file.length || !file.every((v,i) => last!.file[i] === v)) {
    last = { state, file: file.slice(), id: crypto.randomUUID() };
  }
  return last.id;
}
