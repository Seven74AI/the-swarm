/**
 * Entropy (Story 7.4, FR50, FR53): the cost of holding dark matter. Read by
 * `systems/EntropySystem.ts`; tests import these and never restate them.
 * Values are tuned by Story 7.12.
 *
 * Units (FR53): entropy is a meter from 0 to `max`; it rises per second of
 * game time by `risePerDarkMatterPerSec` for each dark matter held (the old
 * "per tick" comment was wrong: it was always applied per second).
 */
export const entropyBalance = {
  max: 100,
  risePerDarkMatterPerSec: 0.00000007,
  /**
   * Each threshold reached cuts every production rate by its share (the
   * highest reached applies, live and offline alike, through
   * `computeResourceRates`); the cut never takes production below `floor`.
   */
  thresholds: [
    { at: 25, productionCut: 0.05 },
    { at: 50, productionCut: 0.1 },
    { at: 75, productionCut: 0.2 },
    { at: 100, productionCut: 0.3 },
  ] as readonly { readonly at: number; readonly productionCut: number }[],
  floor: 0.6,
  /** The meter reads `warn` above this (UX-DR45). */
  warnAbove: 75,
  /** The Entropy Dampener: each level multiplies the rise by `riseShare`; its price grows by `costGrowth` a level. */
  dampener: {
    riseShare: 0.8,
    maxLevel: 5,
    cost: { voidCrystals: 10, stone: 50 },
    costGrowth: 2,
  },
} as const;
