/**
 * The DIG rhythm (Story 9.20, FR67): the player's own DIG presses that land a
 * steady beat apart (`windowMs`) raise the rhythm a step, up to `maxSteps`;
 * each step adds `percentPerStep` % to the press's own points (the base and
 * the mandibles, never the diggers' share). Faster than the window (mashing,
 * hold-to-repeat) or slower (a pause) drops it to zero. Session-only, never
 * saved; no gate may depend on it (Pillar 3). Tests import these.
 */
export const rhythmBalance = {
  /** The gap since the last press that keeps the beat, in ms. Hold-to-repeat (~125 ms) is faster than `min`, so a hold earns at most one step. */
  windowMs: { min: 250, max: 900 },
  /** The highest rhythm. */
  maxSteps: 5,
  /** Percent of the press's own points each step adds. */
  percentPerStep: 4,
} as const;
