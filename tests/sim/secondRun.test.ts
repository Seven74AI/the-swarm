/**
 * Story 7.10 (FR52): the prestige player prestiges once a run reaches
 * Transcendence and spends its Legacy Points through the same actions; the
 * report judges the second run's time to the first run's furthest phase.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { judgeRuns } from '../../src/sim/report';
import { legacyToBuy, prestigePolicy } from '../../src/sim/policy';
import { canPurchasePrestigeUpgrade } from '../../src/systems/PrestigeSystem';
import { pacingTargets } from '../../src/data/balance/pacing';
import { DAY_MS } from '../../src/data/constants';

const turn = { taps: 0 };
const withLp = (lp: number, over: Partial<GameState> = {}): GameState => {
  const s = createInitialState();
  return { ...s, prestige: { ...s.prestige, legacyPoints: lp }, ...over };
};

describe('judging the second run (Story 7.10)', () => {
  it('passes at or under the share, fails over it or when the second run never gets back', () => {
    const max = pacingTargets.secondRun.maxSharePercent;
    expect(judgeRuns(Phase.TRANSCENDENCE, 60 * DAY_MS, 30 * DAY_MS, max)).toMatchObject({ sharePercent: 50, verdict: 'pass' });
    expect(judgeRuns(Phase.TRANSCENDENCE, 60 * DAY_MS, 31 * DAY_MS, max).verdict).toBe('fail');
    expect(judgeRuns(Phase.TRANSCENDENCE, 60 * DAY_MS, null, max)).toMatchObject({ sharePercent: null, verdict: 'fail' });
  });
});

describe('the prestige player (Story 7.10)', () => {
  it('buys a Legacy upgrade it can pay for before anything else, and none it cannot', () => {
    const id = legacyToBuy(withLp(1000));
    expect(id).not.toBeNull();
    expect(canPurchasePrestigeUpgrade(withLp(1000), id!)).toBe(true);
    expect(prestigePolicy(2)(withLp(1000), turn)[0]).toEqual({ kind: 'buyPrestigeUpgrade', id });
    expect(legacyToBuy(withLp(0))).toBeNull();
  });

  it('prestiges in Transcendence while it has runs left, and only there', () => {
    expect(prestigePolicy(2)(withLp(0, { phase: Phase.TRANSCENDENCE }), turn)).toEqual([{ kind: 'prestige' }]);
    const after = withLp(0, { phase: Phase.TRANSCENDENCE, prestige: { ...createInitialState().prestige, count: 1 } });
    expect(prestigePolicy(2)(after, turn)).not.toContainEqual({ kind: 'prestige' });
    expect(prestigePolicy(2)(withLp(0, { phase: Phase.SPACE }), turn)).not.toContainEqual({ kind: 'prestige' });
  });
});

describe('the prestige player and the limits (Story 10.5)', () => {
  it('buys the limit nodes before the rest of the tree', async () => {
    const { PRESTIGE_UPGRADES } = await import('../../src/data/prestigeTree');
    const first = legacyToBuy(withLp(1000))!;
    expect(PRESTIGE_UPGRADES.find((u) => u.id === first)!.type).toBe('limit');
  });

  it('never waits on a claim reserve the food store could not hold', async () => {
    const { tileToClaim } = await import('../../src/sim/policy');
    const { getClaimCost, frontier } = await import('../../src/systems/TerritorySystem');
    const { getFoodLimit } = await import('../../src/systems/FoodLimit');
    const { TileType } = await import('../../src/state/GameState');
    const s0 = createInitialState();
    const tiles = s0.mapTiles.map((t, i) => ({ ...t, discovered: true, type: TileType.MEADOW, claimed: i < 15 }));
    let base: GameState = { ...s0, phase: Phase.EXPANSION, mapTiles: tiles, territory: { ...s0.territory, ownedTiles: 15 } };
    const cost = getClaimCost(base);
    expect(frontier(base).length).toBeGreaterThan(0);
    // Dig rooms until the store holds the price but not twice it: the case the cap is for.
    let rooms = 0;
    while (getFoodLimit({ ...base, dig: { ...base.dig, roomsDug: rooms } }) <= cost.food) rooms += 1;
    base = { ...base, dig: { ...base.dig, roomsDug: rooms } };
    const limit = getFoodLimit(base);
    expect(limit).toBeGreaterThan(cost.food);
    expect(limit).toBeLessThan(2 * cost.food);
    const wood = cost.wood * 2;
    // A store filled to its limit claims; one with only the price waits for what fits.
    expect(tileToClaim({ ...base, resources: { ...base.resources, food: limit, wood } })).not.toBeNull();
    expect(tileToClaim({ ...base, resources: { ...base.resources, food: cost.food, wood } })).toBeNull();
    // Where the store could hold twice the price, the full reserve is still kept.
    const roomy = { ...base, dig: { ...base.dig, roomsDug: rooms * 4 + 1000 } };
    expect(getFoodLimit(roomy)).toBeGreaterThanOrEqual(2 * cost.food);
    expect(tileToClaim({ ...roomy, resources: { ...roomy.resources, food: limit, wood } })).toBeNull();
  });
});
