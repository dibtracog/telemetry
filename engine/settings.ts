/** Values marked "tested" come from the simulations in PLAN.md, section 12. */
export const ENGINE_VERSION = 4;

/** A result counts half as much after this many further ones (tested). */
export const HALF_LIFE = 60;
/** Older results weigh under a tenth, so they are left out to keep replays fast. */
export const WINDOW = 200;
/** How many past results a pattern may look back on. */
export const MEMORY = 4;

/** Bolder than this counts as a real call; below it the engine falls back (tested). */
export const BOLD = 0.65;
export const MAX_SURE = 0.95;
/** Until this many results, never claim more than EARLY_MAX_SURE. */
export const EARLY = 5;
export const EARLY_MAX_SURE = 0.6;

/** Direction certainty and results in a row needed for each stage (tested). */
export const MAYBE_SURE = 0.95;
export const LINK_SURE = 0.99;
export const IN_A_ROW = 3;
/** Same-day links are checked on top of the others, so each needs this many times stricter proof (tested). */
export const SAME_DAY_PROOF = 5;

/** How strongly recent accuracy decides who gets more say (tested). */
export const VOTE_SHARPNESS = 3;

/** Calls needed before the track record says anything. */
export const MIN_CALLS = 20;
