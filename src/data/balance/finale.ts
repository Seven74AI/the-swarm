/**
 * The Transcendence ending's timing (Story 7.8, UX-DR46): the colony's
 * characters hold, then scatter; then each line holds. All of it plays in
 * well under the 5 minutes the story allows.
 */
export const transcendenceEndingBalance = {
  /** The colony holds together this long before it breaks apart. */
  holdMs: 2_000,
  /** The scatter, until the first line after the opening one. */
  scatterMs: 3_000,
  /** Each line holds this long before the next. */
  lineMs: 4_000,
  /** The farthest a character flies, in rem, and how many turns it spins. */
  scatterRem: 18,
  /** The most the whole ending may take, the story's bound. */
  maxMs: 5 * 60_000,
} as const;
