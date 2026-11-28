/**
 * The colony's milestones (Story 9.26, FR70): the first time in a run the ants
 * (workers plus soldiers) reach each count, the nest scene pulls back over
 * `pullMs`, holds for `holdMs`, and returns over `returnMs`, scaled to `scale`.
 * Under reduced motion it doesn't move: it holds for the same time. Read by
 * `ui/log/milestoneWatcher.ts` and the scene; tests import these.
 */
export const milestoneBalance = {
  ants: [1_000, 10_000],
  pullMs: 2_000,
  holdMs: 1_500,
  returnMs: 1_200,
  scale: 0.82,
} as const;
