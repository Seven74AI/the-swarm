/**
 * Story 7.10: the Legacy auto egg layer (and the old egg automation) lay only
 * while the brood waiting is under the lay target, as the queen does (Story
 * 4.10). Before, it laid one egg a second for ever: over a second run the
 * larvae piled into the millions and held crowding at its floor.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { getAutoLayRate, tickAutoProduction } from '../../src/engine/AutoProductionLoop';

function withLayer(brood: number, target: number): GameState {
  const s = createInitialState();
  return {
    ...s,
    prestigeTree: { purchased: ['auto_egg_laying'] },
    eggPipeline: { count: brood, progress: 0 },
    larvaPipeline: { count: 0, progress: 0 },
    resources: { ...s.resources, eggs: brood },
    automation: { ...s.automation, targets: { ...s.automation.targets, lay: { target, on: true } } },
  };
}

describe('the auto egg layer keeps to the brood target (Story 7.10)', () => {
  it('lays while the brood is under the target', () => {
    expect(getAutoLayRate(withLayer(10, 100))).toBeGreaterThan(0);
  });

  it('lays nothing once the brood waiting reaches the target', () => {
    expect(getAutoLayRate(withLayer(100, 100))).toBe(0);
    const s = withLayer(100, 100);
    expect(tickAutoProduction(s, 3600).eggPipeline.count).toBe(100);
  });

  it('a long step never takes the brood past the target', () => {
    const out = tickAutoProduction(withLayer(90, 100), 3600);
    expect(out.eggPipeline.count).toBeLessThanOrEqual(100);
    expect(out.eggPipeline.count).toBe(out.resources.eggs);
  });
});
