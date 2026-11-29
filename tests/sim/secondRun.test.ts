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
  it('buys the three limit nodes before the rest of the tree', async () => {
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
    const base: GameState = { ...s0, phase: Phase.EXPANSION, mapTiles: tiles, territory: { ...s0.territory, ownedTiles: 15 } };
    // A store whose limit is under twice the claim's food, filled to the limit, with wood to spare.
    const cost = getClaimCost(base);
    const limit = getFoodLimit(base);
    expect(frontier(base).length).toBeGreaterThan(0);
    const full = { ...base, resources: { ...base.resources, food: Math.max(cost.food, limit), wood: cost.wood * 2 } };
    expect(2 * cost.food).toBeGreaterThan(getFoodLimit(full));
    expect(tileToClaim(full)).not.toBeNull();
    // It still keeps the reserve when the store could hold it.
    const short = { ...full, resources: { ...full.resources, food: cost.food } };
    expect(tileToClaim({ ...short, dig: { ...short.dig, roomsDug: 1e6 } })).toBeNull();
  });
});
