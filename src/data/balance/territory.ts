import { TileType } from '../../state/GameState';
import { HOUR_MS } from '../constants';

const MINUTE_MS = HOUR_MS / 60;

/**
 * The surface (Stories 6.2–6.6, FR48, FR53). Read by `systems/MapSystem.ts`
 * and `systems/TerritorySystem.ts`; names and lines are in
 * `data/content/territory.ts`. Tests import these; they never restate them.
 *
 * Units (FR53): a tile's yield is whole resources a second for each worker
 * posted to it (Story 6.3; the old "per tick" comment was wrong: the code
 * always applied it per second).
 */
export type TerritoryResource = 'food' | 'wood' | 'stone';

export const territoryBalance = {
  /** The share of each terrain when the map is drawn (out of their sum). */
  weights: {
    [TileType.EMPTY]: 30,
    [TileType.FOREST]: 25,
    [TileType.MOUNTAIN]: 15,
    [TileType.MEADOW]: 20,
    [TileType.ENEMY_NEST]: 10,
  } as Readonly<Record<TileType, number>>,
  /** What each terrain brings in, per posted worker a second (Story 6.3); empty brings nothing, a nest nothing until taken (Story 6.6). */
  yields: {
    [TileType.FOREST]: { resource: 'wood', perWorkerPerSec: 0.5 },
    // A meadow worker brings in what a gatherer does (Story 6.3): at 0.5 an outpost would barely feed itself.
    [TileType.MEADOW]: { resource: 'food', perWorkerPerSec: 2 },
    [TileType.MOUNTAIN]: { resource: 'stone', perWorkerPerSec: 0.5 },
    // A taken enemy nest (Story 6.6) is the best ground: more than any plain tile, so raiding competes with claiming.
    [TileType.ENEMY_NEST]: { resource: 'food', perWorkerPerSec: 3 },
  } as Readonly<Partial<Record<TileType, { readonly resource: TerritoryResource; readonly perWorkerPerSec: number }>>>,
  /** The most workers one outpost holds (Story 6.3). */
  outpostCap: 25,
  /** The most workers a taken enemy nest's outpost holds (Story 6.6): above `outpostCap`. */
  nestOutpostCap: 40,
  /**
   * Raids on enemy nests (Story 6.6, FR48). A nest's enemy fights at level
   * `levelBase + levelPerNest × nests taken` (the level `scaleEnemy` reads,
   * as battles won do in Combat); the rival queen's nest adds `rivalLevelBonus`
   * and is always `rivalType`. A won raid also brings `tileLootFood` food.
   */
  raid: {
    levelBase: 8,
    levelPerNest: 4,
    rivalLevelBonus: 16,
    rivalType: 'scorpion',
    tileLootFood: 500,
  },
  /** The nest's tile on the 8×8 map: claimed with its neighbours revealed when Expansion opens. */
  home: { x: 3, y: 3 },
  /** A claim costs `floor(base × growth^(tilesOwned − 1))` of each, so the land gets dearer as it grows. */
  // Story 6.13: a gentler growth, so the land keeps growing through weeks 2–6.
  claim: { food: 5000, wood: 3000, growth: 1.32 },
  /**
   * Survey depth (Story 11.2, decision #104): the good trips (successes or
   * partial returns) a hidden tile takes to come out of the fog, by its ring
   * (8-directional steps from home; past the last entry, the last). The rival
   * queen's nest takes `rivalTrail` fewer (its foragers wear a trail), never
   * below 1.
   *
   * Story 11.6 (decision #108), tuned against `pnpm sim` on seeds 1–4: a
   * claim reveals only its ring tiles of depth `claimRevealsUpTo` or less and
   * adds one survey point to deeper ones; a trip to hidden ground takes
   * `perDepthMs` more for each step of its ring's depth past the first, so a
   * party sent to the deepest ground at night is still out in the morning
   * (the Trail Network cuts this time too, like every trip's).
   */
  survey: { depthByRing: [1, 1, 2, 3, 5] as readonly number[], rivalTrail: 1, claimRevealsUpTo: 3, perDepthMs: 150 * MINUTE_MS },
  /**
   * Expeditions (Story 6.5, FR48, FR37): a party goes to a tile and comes
   * back. It takes `baseMs + perTileMs × distance` real time (distance: the
   * fewest steps from the nearest claimed tile, at least 1), so minutes to a
   * few hours. Its risk is the terrain's (a hidden tile's is `hidden`, so the
   * risk never gives the terrain away), cut by each warrior and Walls level,
   * between `riskFloor` and `riskCeiling`. A roll under the risk loses the
   * party; within `partialBand` above it, some come back with part of the loot;
   * above that, all come back with the full loot: `lootPerMember` of the
   * terrain's resource for each member sent, and a `spaceDropChance` of each
   * space resource.
   */
  expedition: {
    // Story 6.13: hours, not minutes, so scouting lasts into Expansion's weeks (#561).
    baseMs: 60 * MINUTE_MS,
    perTileMs: 180 * MINUTE_MS,
    risk: {
      hidden: 0.5,
      [TileType.EMPTY]: 0.3,
      [TileType.MEADOW]: 0.3,
      [TileType.FOREST]: 0.4,
      [TileType.MOUNTAIN]: 0.5,
      [TileType.ENEMY_NEST]: 0.8,
    } as Readonly<Record<TileType | 'hidden', number>>,
    warriorCut: 0.1,
    wallsCut: 0.05,
    riskFloor: 0.1,
    riskCeiling: 0.9,
    partialBand: 0.2,
    partialLoot: 0.5,
    lootPerMember: 40,
    spaceDropChance: 0.1,
    slots: 3,
  },
} as const;
