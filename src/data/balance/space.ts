import { HOUR_MS } from '../constants';

const MINUTE_MS = HOUR_MS / 60;

/** What one ship level, or one exploration, costs or brings: whole resources. */
export interface SpaceCost {
  readonly food: number;
  readonly wood: number;
  readonly stone: number;
  readonly nectar: number;
  readonly voidCrystals: number;
  readonly antimatter: number;
  readonly darkMatter: number;
}

export type PlanetType = 'rocky' | 'gas' | 'ice' | 'habitable';

/**
 * Space (Story 7.2, FR49, decision #89): one fleet. The colony ship's levels
 * are the fleet: each level has a name, a price and a reach. Read by
 * `systems/SpaceshipSystem.ts` and `systems/ExplorationSystem.ts`; tests
 * import these and never restate them. Values are tuned by Story 7.12.
 *
 * Units (FR53): durations in ms of game time, chances as shares of 1.
 */
export const spaceBalance = {
  ship: {
    /** One row per level (level 1 first): its name and the price of reaching it from the level below. */
    levels: [
      // Level 1 costs only what Expansion's outposts bring in (food, wood, stone), so the first ship waits on no space
      // resource (FR49's bootstrap) and on no nectar: a colony with no forager would otherwise sit in Space unable to
      // start (Story 7.6, the reachability run without finds).
      { name: 'SCOUT SHIP', cost: { food: 2000, wood: 500, stone: 500, nectar: 0, voidCrystals: 0, antimatter: 0, darkMatter: 0 } },
      // Upgrades cost only the space resources, which Expansion's expedition drops and the converter first produce.
      { name: 'CRUISER', cost: { food: 0, wood: 0, stone: 0, nectar: 0, voidCrystals: 40, antimatter: 20, darkMatter: 4 } },
      { name: 'CAPITAL SHIP', cost: { food: 0, wood: 0, stone: 0, nectar: 0, voidCrystals: 120, antimatter: 60, darkMatter: 12 } },
    ] as readonly { readonly name: string; readonly cost: SpaceCost }[],
    /** Fuel tank of a built ship (shown on its card), and what each level above 1 adds. */
    fuel: 100,
    fuelPerLevel: 100,
  },
  /** Explorations and probes out at once. */
  explorationSlots: 3,
  probeSlots: 3,
  /** Scouts a probe carries (and brings back). */
  probeScouts: 1,
  /**
   * An exploration's length (hours, decision #89): `baseMs` plus `perDistanceMs`
   * for each step of the planet's distance, times `perShipLevel` for each
   * level above 1, divided by survey data's speed-up, never below `minMs`.
   * A probe takes the same time.
   */
  trip: {
    baseMs: 3 * HOUR_MS,
    perDistanceMs: 2 * HOUR_MS,
    perShipLevel: 0.8,
    /** Each point of survey data shortens a trip by this share of its length. */
    surveySpeedUp: 0.05,
    minMs: 10 * MINUTE_MS,
  },
  /** Each planet's distance (steps from the nest) by name; one not listed is `defaultDistance`. */
  distance: { MARS: 1, EUROPA: 2, SATURN: 3, 'KEPLER-442B': 4 } as Readonly<Record<string, number>>,
  defaultDistance: 2,
  /** The chance an exploration of a planet type comes back with nothing. */
  risk: { rocky: 0.3, gas: 0.4, ice: 0.5, habitable: 0.6 } as Readonly<Record<PlanetType, number>>,
  /** A roll this far above the risk is a partial return, which brings `partialShare` of the loot. */
  partialBand: 0.2,
  partialShare: 0.5,
  /** A full return's loot by planet type, times the ship's level (Story 7.2: whole loot of the planet's resource). */
  loot: {
    rocky: { food: 5, antimatter: 3 },
    gas: { food: 5, darkMatter: 3 },
    ice: { food: 5, voidCrystals: 3 },
    habitable: { food: 15, voidCrystals: 2 },
  } as Readonly<Record<PlanetType, Partial<SpaceCost>>>,
  /** Survey data a full return brings (a partial brings `partialShare` of it, floored). */
  surveyPerReturn: 1,
  /** A returned exploration's chance of an anomaly, and the void crystals one brings. */
  anomalyChance: 0.05,
  anomalyCrystals: { min: 1, max: 5 },
  /** Survey data a probe brings back. */
  surveyPerProbe: 1,
  /**
   * The probe swarm: from `threshold` survey data on, each tick of game time
   * (`TICK_MS`) may launch an exploration by itself, with `baseChance` plus `chancePerPoint`
   * for each point above the threshold.
   */
  swarm: { threshold: 10, baseChance: 0.05, chancePerPoint: 0.005 },
  /** The old fleet's in-flight missions, refunded by the v53 → v54 migration as this loot per ship level. */
  legacyRefund: { voidCrystals: 5, antimatter: 2, darkMatter: 1 },
} as const;
