/**
 * Tuning of the next-action rule (Story 1.21, UX-DR12, EXPERIENCE.md
 * "Next-action rule"; the values are the UX's [ASSUMPTION]s, owned by the
 * pacing pass). Tests import these; they never restate the numbers.
 */
export const nextActionBalance = {
  /** Food is critical when the net rate is negative and the stock covers less than this much upkeep time (was `foodCriticalSeconds: 60`). */
  foodCriticalMs: 60_000,
  /** Capacity is critical when workers fill at least this percentage of the effective nest capacity. */
  capacityCriticalPercent: 95,
  /** The primary action keeps its target while held and for this long after the last tap. */
  targetLockMs: 1000,
  /** A job the food and capacity fixes never take below this many workers (the Colony goal needs a guard). */
  minGuards: 1,
  /**
   * Effect names (`systems/NextAction.ts` `itemEffects`) that only add eggs or larvae: more per tap, a faster hatch.
   * While the nest is capacity-critical the rule skips an item whose every effect is one of these (#495).
   */
  broodEffects: ['eggsPerTap', 'hatchPercent', 'hatchRate'] as readonly string[],
  /**
   * Story 10.2: the rule never suggests a buy that spends more than this % of a goal stock's target (Space's
   * space resources) in one go: a building level that costs half the goal takes the goal back by a day.
   */
  maxGoalSpendPercent: 25,
} as const;
