import { TileType } from '../../state/GameState';

/** The surface's names (Story 6.2): each terrain as the map and its sheet name it. */
export const TERRAIN_NAMES: Readonly<Record<TileType, string>> = {
  [TileType.EMPTY]: 'BARE GROUND',
  [TileType.FOREST]: 'FOREST',
  [TileType.MOUNTAIN]: 'ROCK',
  [TileType.MEADOW]: 'MEADOW',
  [TileType.ENEMY_NEST]: 'ENEMY NEST',
};

/** MAP's words (Story 6.4, UX-DR44): each tile state, the risks, and the hint while only home's ring is seen. */
export const MAP_COPY = {
  states: {
    home: 'HOME',
    claimed: 'CLAIMED',
    frontier: 'NEXT TO YOUR LAND',
    revealed: 'SEEN',
    hidden: 'NOT YET SEEN',
  },
  risks: {
    none: 'NONE',
    nest: 'A RIVAL NEST HOLDS IT',
    unknown: 'UNKNOWN',
  },
  hiddenName: 'UNKNOWN',
  onlyHomeRing: 'SEND SCOUTS TO SEE.',
  noYield: 'BRINGS IN NOTHING',
} as const;
