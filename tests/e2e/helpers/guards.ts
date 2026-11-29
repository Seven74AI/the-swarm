import { goalFor } from '../../../src/phases/transitions';
import { createInitialState } from '../../../src/state/GameState';

/**
 * A phase goal's target for one condition, read from `transitions.ts` (the
 * only guard source), so a seed that must meet or latch a goal never restates
 * a tuned number (Story 9.9 retuned them).
 */
export function goalTarget(phase: string, id: string): number {
  const c = goalFor(phase)?.conditions.find((x) => x.id === id);
  if (!c) throw new Error(`no ${id} condition on the ${phase} goal`);
  return c.target(createInitialState());
}

/**
 * Story 6.9: a map whose surface is won, for a seed on Expansion's goal: its
 * `tiles` target held, the rival queen's nest (the far corner, `rivalNest`)
 * taken among them. Read from the guard, never restated.
 */
export function surfaceWonMap(): { mapTiles: { x: number; y: number; type: string; discovered: boolean; claimed: boolean; posted: number }[]; rivalNest: number; territory: { ownedTiles: number; bonuses: Record<string, never> } } {
  const held = goalTarget('expansion', 'tiles');
  const rivalNest = 63;
  const mapTiles = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = y * 8 + x;
      mapTiles.push({ x, y, type: i === rivalNest ? 'enemy_nest' : 'meadow', discovered: true, claimed: i === rivalNest || i < held - 1, posted: 0 });
    }
  }
  return { mapTiles, rivalNest, territory: { ownedTiles: held, bonuses: {} } };
}
