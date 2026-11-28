/**
 * Reinforced rooms (Story 9.21, FR67, FR60): a stone upgrade that lets every
 * dug room hold more before it crowds. Each level adds `perLevel` % of the dug
 * rooms' size to the room space crowding reads; nest capacity, the hard cap on
 * workers, never changes (Gallery and the Warehouse raise that). Offered from
 * Colony on once the nest has been crowded this run. Level `n` costs
 * `floor(baseCost × costMultiplier^n)` stone. Read by `systems/Reinforce.ts`.
 * Tests import these; they never restate them.
 */
export const reinforceBalance = {
  baseCost: 400,
  costMultiplier: 2.4,
  maxLevel: 5,
  /** Percent of the dug rooms' size each level adds to the room space. */
  perLevel: 10,
} as const;
