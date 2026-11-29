/**
 * The ending's timing (Story 6.10, UX-DR53): the map fills a tile at a time,
 * the scene pulls back, then each line holds. All of it plays in well under
 * the 5 minutes the story allows (`tests/unit/ui/overlays/Ending.test.tsx`).
 */
export const endingBalance = {
  /** Between one tile filling and the next (64 tiles). */
  tileMs: 120,
  /** The pull back after the last tile. */
  pullBackMs: 2_500,
  /** Each line holds this long before the next. */
  lineMs: 4_000,
  /** The most the whole ending may take, the story's bound. */
  maxMs: 5 * 60_000,
} as const;
