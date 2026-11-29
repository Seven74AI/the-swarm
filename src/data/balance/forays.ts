import { MS_PER_SEC } from '../constants';

const MINUTE_MS = 60 * MS_PER_SEC;

/**
 * Forays (Story 10.2, decisions #95–#97, ADR 0053): short trips from the
 * land. The pool gains a charge every `refillMs` of real time from Expansion
 * on, up to `maxCharges`, so a check-in after a gap of hours finds it full
 * and a full pool lasts about 1.5–2 minutes of trips, then stops. Read by
 * `systems/Forays.ts`; tests import these and never restate them.
 *
 * A party of `n` workers from a claimed tile's outpost brings back
 * `floor(lootSecondsOfYield × the tile's yield a worker a second × n)` of the
 * tile's resource. Its risk grows with `n` (`riskBase + riskPerMember × n`,
 * at most `riskCeiling`): a roll under it loses `ceil(n × lossShare)` of the
 * party and brings `partialLoot` of the loot. A bigger party brings more and
 * risks more.
 */
export const forayBalance = {
  maxCharges: 7,
  refillMs: 20 * MINUTE_MS,
  /** One trip, real time: seconds, so the player watches it come back. */
  tripMs: 15 * MS_PER_SEC,
  lootSecondsOfYield: 300,
  riskBase: 0.04,
  riskPerMember: 0.01,
  riskCeiling: 0.5,
  lossShare: 0.3,
  partialLoot: 0.5,
  /**
   * Story 10.4: from Space on (ship built), the same pool reaches near space.
   * The crew leaves the busiest outpost for `spaceTripMs` and brings back
   * `floor(spaceLootPerMember × crew)` of the planet's space resource.
   */
  spaceTripMs: 15 * MS_PER_SEC,
  spaceLootPerMember: 0.1,
} as const;
