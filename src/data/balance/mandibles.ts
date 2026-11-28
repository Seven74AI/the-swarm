/**
 * Sharper mandibles (Story 9.19, FR67): a stone upgrade that makes every DIG
 * press of the player's own dig more. Offered from Colony on once the player
 * has dug `offerAfterRooms` rooms by hand (FR16's manual-count rule, counted
 * in rooms). Level `n` costs `floor(baseCost × costMultiplier^n)` stone.
 * Auto-dig's presses and the diggers never get the bonus (Pillar 3).
 * Read by `systems/Dig.ts`. Tests import these; they never restate them.
 */
export const mandibleBalance = {
  /** Rooms opened by hand before the card is offered. */
  offerAfterRooms: 4,
  /** Stone for the first level. */
  baseCost: 150,
  /** Each level costs this much more than the last. */
  costMultiplier: 2.5,
  /** The last level sold. */
  maxLevel: 5,
  /** Dig points a level adds to each of the player's own presses. */
  perLevel: 2,
} as const;
