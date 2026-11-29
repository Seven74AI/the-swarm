/**
 * The resource sheet's verdict line (Story 9.11, UX-DR50): the worst current
 * state, first match wins, in this order. `systems/Verdict.ts` checks them;
 * the text is here.
 */
export type VerdictKind = 'starving' | 'food' | 'limit' | 'nest' | 'nestSoon' | 'growing';
/**
 * The screen a hunger verdict opens (Story 9.17, FR27): WRKR's Gather row, or
 * NEST's room jobs when a room job is what helps (a Larder for a full store; a
 * Pantry once more gatherers can no longer stop the fall).
 */
export type VerdictFix = 'gather' | 'room_jobs';
/**
 * Story 9.16 puts starving first: food at zero and use outrunning production.
 * Story 9.17 adds the full food store (Story 9.15) after food falling.
 * Story 11.4 adds the nest's runway (`NEST FULL IN`) after the full nest.
 */
export const VERDICT_ORDER: readonly VerdictKind[] = ['starving', 'food', 'limit', 'nest', 'nestSoon', 'growing'];

/**
 * Price tags where the player decides (Story 11.4, #437): a role's `[+]`
 * shows the net food change of moving one free worker there; the maturing
 * larvae show what the new workers will eat. `rate` is `formatSheetRate`'s.
 */
export const PRICE_TAG_COPY = {
  role: (rate: string) => `FOOD ${rate}`,
  larvae: (rate: string) => `${rate} EATEN`,
} as const;

export const VERDICT_COPY = {
  /** Story 11.4: `FOOD FALLING · LASTS 3H 10M` while the runway is long; at zero, the store is already empty. */
  foodFalling: (time: string) => `FOOD FALLING · LASTS ${time}`,
  /** Story 11.4: `FOOD RUNS OUT IN 4M 10S` once the runway is within `verdictBalance.runsOutWithinMs`. */
  foodRunsOut: (time: string) => `FOOD RUNS OUT IN ${time}`,
  foodGone: 'FOOD IS GONE',
  /** `STARVING · AN ANT DIES EVERY 5S` (Story 9.16). */
  starving: (time: string) => `STARVING · AN ANT DIES EVERY ${time}`,
  /** The store is at the limit (Story 9.17): new food is lost until it is spent or a Larder holds more. */
  atLimit: 'FOOD AT THE LIMIT · NEW FOOD IS LOST',
  /** Under a starving or falling verdict (Story 9.17): where the colony settles from `getSettlesAt`. */
  settles: (workers: string) => `IF NOTHING CHANGES: SETTLES AT ${workers} WORKERS.`,
  nestFull: (larvae: string) => `NEST FULL · ${larvae} LARVAE WAIT`,
  /** Story 11.4: the larvae waiting fill the free rooms in this long. */
  nestSoon: (time: string) => `NEST FULL IN ${time}`,
  growing: 'EVERYTHING IS GROWING',
} as const;
