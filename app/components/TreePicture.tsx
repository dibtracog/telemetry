'use client';

import { memo, useMemo } from 'react';
import type { Grown } from '../../db/picture.ts';
import { easeOut } from './scene/motion.ts';
import { BLACK, countAt, drawTree, GREY, inkOf, leafPath, MOST_LEAVES, planTree, provenAt, WHITE, type Drawn } from './scene/shapes.ts';

/** How many leaves each branch shows. Before the first answer that is one bud each. */
export function leavesAt(tree: Grown, age: number): number[] {
  const counts = tree.branches.map((b) => countAt(b.leaves, age));
  return counts.some(Boolean) ? counts : counts.map(() => 1);
}

/** A tree as it was at an age. The same one always grows from the same theory. */
export function useTree(tree: Grown, age: number): Drawn {
  const plan = useMemo(() => planTree(tree.id, tree.branches.length), [tree.id, tree.branches.length]);
  return useMemo(() => drawTree(plan, age, leavesAt(tree, age)), [plan, age, tree]);
}

type Props = { tree: Grown; drawn: Drawn; age: number; x: number; y: number; zoom: number; /** How far the newest leaves have opened, from 0 to 1. */ open?: number };

/** One leaf for each answer. Hollow ones belong to clues that are not proven yet. */
export const TreePicture = memo(function TreePicture({ tree, drawn, age, x, y, zoom, open = 1 }: Props) {
  // Hollow leaves keep a line of the same width at any size.
  const line = Math.min(4, 3.4 / Math.sqrt(zoom));
  const many = tree.branches.length;
  const buds = tree.branches.every((b) => !countAt(b.leaves, age));
  return (
    <g transform={`translate(${x} ${y}) scale(${zoom})`}>
      <path d={drawn.trunk} fill={BLACK} />
      <path d={drawn.wood} fill={BLACK} />
      {tree.branches.map((branch, b) => {
        const colour = tree.paused ? GREY : inkOf(branch.colour, BLACK);
        const solid = provenAt(branch.proven, age);
        const all = countAt(branch.leaves, age);
        const newest = branch.leaves.at(-1) === tree.age ? Math.min(all, MOST_LEAVES) - 1 : -1;
        return (
          <g key={branch.id} fill={solid ? colour : WHITE} stroke={solid ? WHITE : colour} strokeWidth={solid ? 1 : line} strokeLinejoin="round">
            <title>{`${branch.name}: ${all.toLocaleString('en')} ${all === 1 ? 'answer' : 'answers'}${branch.colour === undefined ? '' : solid ? ', proven to matter' : ', not proven yet'}`}</title>
            {drawn.leaves[b].map((leaf, i) => {
              // Today's leaves open one after another, a branch at a time.
              const share = buds ? 0.62 : i === newest && open < 1 ? easeOut(Math.min(1, Math.max(0, (open * (many + 2) - b) / 2))) : 1;
              return share > 0 ? <path key={i} d={leafPath(leaf, share)} /> : null;
            })}
          </g>
        );
      })}
    </g>
  );
});
