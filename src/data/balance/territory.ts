import { TileType } from '../../state/GameState';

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
  } as Readonly<Partial<Record<TileType, { readonly resource: TerritoryResource; readonly perWorkerPerSec: number }>>>,
  /** The most workers one outpost holds (Story 6.3). */
  outpostCap: 25,
  /** The nest's tile on the 8×8 map: claimed with its neighbours revealed when Expansion opens. */
  home: { x: 3, y: 3 },
  /** A claim costs `floor(base × growth^(tilesOwned − 1))` of each, so the land gets dearer as it grows. */
  claim: { food: 5000, wood: 3000, growth: 1.3 },
} as const;
