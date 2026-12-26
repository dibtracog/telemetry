import { MEMORY } from './settings.ts';

/**
 * For each past result, how many of the results before it match the ones just
 * before now (0 to MEMORY). Missed days break the memory.
 */
export function matchDepths(n: number, start: number, same: (a: number, b: number) => boolean, gaps: boolean[], gapNow: boolean): Uint8Array {
  // Only the current window is read, even after many years of history.
  const depths = new Uint8Array(n - start);
  if (gapNow) return depths;
  let reach = 0;
  while (reach < MEMORY && n - reach - 1 >= 0) {
    reach++;
    if (gaps[n - reach]) break;
  }
  for (let i = Math.max(start, 1); i < n; i++) {
    let d = 0;
    while (d < reach && i - d - 1 >= 0 && !gaps[i - d] && same(i - d - 1, n - d - 1)) d++;
    depths[i - start] = d;
  }
  return depths;
}
