/**
 * Legacy production bonuses (Story 3.2): what each purchase of a production
 * upgrade adds, stacking `1 + bonus × purchases`. Read by
 * `systems/PrestigeBonusSystem.ts`.
 */
export const prestigeBonusBalance = {
  egg_laying: 2.0,
  hatching: 2.0,
  food: 0.25,
  soldier_training: 0.25,
  worker_efficiency: 0.5,
} as const;

/**
 * The limit nodes (Story 10.5, FR52, decision #98): each acts on one limit of
 * a run after a prestige, never skipping anything. Costs in Legacy Points (a
 * first run's LP buys them and the rest of the tree on seeds 1–4; the prestige
 * player buys them first), and the
 * effects: Deep Stores raises the food limit by `foodLimitShare`; Old Borders
 * takes `claimGrowthCut` off the claim cost's growth; Star Charts raises the
 * space resources explorations and space forays bring by `spaceLootShare`;
 * Old Tunnels (decision #100: workers, capped by rooms dug, held the second
 * run's Expansion) digs `digShare` faster.
 */
export const legacyLimitBalance = {
  costs: { deep_stores: 25, old_borders: 30, star_charts: 25, old_tunnels: 30 },
  /** Old Tunnels (decision #100): the diggers and auto-dig dig this share faster. */
  digShare: 2.0,
  foodLimitShare: 2.0,
  claimGrowthCut: 0.2,
  spaceLootShare: 1.0,
} as const;
