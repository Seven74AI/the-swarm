import type { GameState } from '../../../src/state/GameState';
import { EXPANSION_TO_SPACE } from '../../../src/phases/transitions';

/**
 * Story 6.9: a colony that has won the surface, as Expansion's guard reads it
 * (`transitions.ts`): the target's tiles held, the target's workers, the rival
 * queen's nest taken. Built from the guard's own targets, never restated.
 * `miss` leaves one condition one short.
 */
export function surfaceWon(s: GameState, miss?: 'tiles' | 'workers' | 'rivalNest'): GameState {
  const need = (id: string) => EXPANSION_TO_SPACE.conditions.find((c) => c.id === id)!.target(s);
  const tiles = need('tiles') - (miss === 'tiles' ? 1 : 0);
  const rival = s.mapTiles.length - 1;
  const mapTiles = s.mapTiles.map((t, i) => {
    // The rival's tile is claimed unless it is the missing condition; the first tiles make up the rest.
    const claimed = i === rival ? miss !== 'rivalNest' : i < tiles - (miss === 'rivalNest' ? 0 : 1);
    return { ...t, discovered: true, claimed };
  });
  return {
    ...s,
    mapTiles,
    rivalNest: rival,
    resources: { ...s.resources, workers: need('workers') - (miss === 'workers' ? 1 : 0) },
  };
}
