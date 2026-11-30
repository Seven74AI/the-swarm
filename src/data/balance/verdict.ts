/**
 * The verdict line's steps (Story 11.4, #437): a falling food store reads
 * `FOOD FALLING · LASTS <t>` until its runway is within `runsOutWithinMs`,
 * then `FOOD RUNS OUT IN <t>`, then `STARVING` once it is empty. About a
 * check-in's span plus slack, so the urgent step means "this check-in".
 */
export const verdictBalance = {
  runsOutWithinMs: 10 * 60 * 1000,
  /** `NEST FULL IN`: the smallest this-many terms of its sum are summed exactly, the rest in closed form. */
  exactRoomTerms: 256,
} as const;
