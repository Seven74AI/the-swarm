import { TileType } from '../../state/GameState';

/** The surface's names (Story 6.2): each terrain as the map and its sheet name it. */
export const TERRAIN_NAMES: Readonly<Record<TileType, string>> = {
  [TileType.EMPTY]: 'BARE GROUND',
  [TileType.FOREST]: 'FOREST',
  [TileType.MOUNTAIN]: 'ROCK',
  [TileType.MEADOW]: 'MEADOW',
  [TileType.ENEMY_NEST]: 'ENEMY NEST',
};
