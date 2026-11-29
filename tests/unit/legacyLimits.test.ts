/**
 * Story 10.5 (FR52, decisions #98 and #100): four one-off Legacy nodes, each
 * acting on one limit of a second run: Deep Stores (the food limit), Old
 * Borders (the claim cost's growth), Star Charts (Space loot), Old Tunnels
 * (digging). Directions only, never sizes.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { PRESTIGE_UPGRADES, type PrestigeUpgradeId } from '../../src/data/prestigeTree';
import { getFoodLimit } from '../../src/systems/FoodLimit';
import { getClaimCost } from '../../src/systems/TerritorySystem';
import { explorationLoot } from '../../src/systems/ExplorationSystem';
import { spaceForayLoot } from '../../src/systems/Forays';
import { forayOutcome, sendSpaceForay } from '../../src/systems/Forays';
import { canPurchasePrestigeUpgrade } from '../../src/systems/PrestigeSystem';
import { Phase } from '../../src/phases/phases';
import { TileType } from '../../src/state/GameState';
import { fixedRng } from './helpers/rng';
import { diggerPointsPerSec, autoDigPointsPerSec } from '../../src/systems/Dig';

const NEW: readonly PrestigeUpgradeId[] = ['deep_stores', 'old_borders', 'star_charts', 'old_tunnels'];
const owning = (s: GameState, ...ids: PrestigeUpgradeId[]): GameState => ({ ...s, prestigeTree: { ...s.prestigeTree, purchased: [...s.prestigeTree.purchased, ...ids] } });

/** A colony holding `tiles` claimed tiles and `rooms` rooms dug. */
function colony(tiles = 12, rooms = 20): GameState {
  const s = createInitialState();
  const mapTiles = s.mapTiles.map((t, i) => ({ ...t, discovered: true, claimed: i < tiles, type: TileType.MEADOW, posted: i === 1 ? 20 : 0 }));
  return { ...s, phase: Phase.SPACE, mapTiles, territory: { ...s.territory, ownedTiles: tiles }, dig: { ...s.dig, roomsDug: rooms }, spaceship: { ...s.spaceship, level: 2 }, resources: { ...s.resources, workers: 100 } };
}

describe('the three limit nodes are in the tree (Story 10.5)', () => {
  it('each is a one-off node that costs LP and unlocks, skips or claims nothing', () => {
    for (const id of NEW) {
      const u = PRESTIGE_UPGRADES.find((x) => x.id === id)!;
      expect(u).toBeDefined();
      expect(u.cost).toBeGreaterThan(0);
      expect(Number.isInteger(u.cost)).toBe(true);
      expect(u.type).toBe('limit');
      // Nothing it skips, claims or unlocks: no phase rule, and none of the head-start effects.
      expect(u.phaseRequired).toBeUndefined();
      expect(['phase_skip', 'starting_resources', 'auto_egg_laying']).not.toContain(u.effect);
    }
    const rich = { ...createInitialState(), prestige: { ...createInitialState().prestige, legacyPoints: 10_000 } };
    for (const id of NEW) {
      expect(canPurchasePrestigeUpgrade(rich, id)).toBe(true);
      expect(canPurchasePrestigeUpgrade(owning(rich, id), id)).toBe(false);
    }
  });
});

describe('Deep Stores raises the food limit (Story 10.5)', () => {
  it('owning it gives a higher limit, never a lower one', () => {
    const s = colony();
    expect(getFoodLimit(owning(s, 'deep_stores'))).toBeGreaterThan(getFoodLimit(s));
    expect(Number.isInteger(getFoodLimit(owning(s, 'deep_stores')))).toBe(true);
  });
});

describe('Old Borders slows the claim cost’s growth (Story 10.5)', () => {
  it('the same land costs less, and more land still costs more', () => {
    for (const tiles of [2, 8, 20]) {
      const s = colony(tiles);
      const plain = getClaimCost(s);
      const old = getClaimCost(owning(s, 'old_borders'));
      expect(old.food).toBeLessThanOrEqual(plain.food);
      expect(old.wood).toBeLessThanOrEqual(plain.wood);
    }
    expect(getClaimCost(owning(colony(20), 'old_borders')).food).toBeLessThan(getClaimCost(colony(20)).food);
    expect(getClaimCost(owning(colony(20), 'old_borders')).food).toBeGreaterThan(getClaimCost(owning(colony(8), 'old_borders')).food);
  });
});

describe('Star Charts raises Space loot (Story 10.5)', () => {
  it('explorations and space forays bring more space resources; food is unchanged', () => {
    const s = colony();
    const plain = explorationLoot(s, 'EUROPA', 'success');
    const charted = explorationLoot(owning(s, 'star_charts'), 'EUROPA', 'success');
    expect(charted.voidCrystals ?? 0).toBeGreaterThan(plain.voidCrystals ?? 0);
    expect(charted.food ?? 0).toBe(plain.food ?? 0);
    const sent = sendSpaceForay({ ...s, forays: { charges: 3, refillMs: 0, out: null } }, 'MARS', 20);
    const base = forayOutcome(sent, sent.forays.out!, fixedRng(0.999)).loot.antimatter ?? 0;
    const more = forayOutcome(owning(sent, 'star_charts'), sent.forays.out!, fixedRng(0.999)).loot.antimatter ?? 0;
    expect(base).toBe(spaceForayLoot('MARS', 20, s.spaceship.level));
    expect(more).toBeGreaterThan(base);
  });
});

describe('without the nodes nothing changes (Story 10.5)', () => {
  it('a first run’s limits are the plain ones', () => {
    const s = colony();
    expect(s.prestigeTree.purchased).toEqual([]);
    expect(getFoodLimit(owning(s, 'food_bonus'))).toBe(getFoodLimit(s));
    expect(getClaimCost(owning(s, 'food_bonus'))).toEqual(getClaimCost(s));
  });
});

describe('Old Tunnels digs the nest faster (Story 10.5, decision #100)', () => {
  it('the diggers and auto-dig dig more a second; nobody digging still digs nothing', () => {
    const base = colony();
    const digging = { ...base, workersAssigned: { ...base.workersAssigned, dig: 20 }, dig: { ...base.dig, auto: true } };
    expect(diggerPointsPerSec(owning(digging, 'old_tunnels'))).toBeGreaterThan(diggerPointsPerSec(digging));
    expect(autoDigPointsPerSec(owning(digging, 'old_tunnels'))).toBeGreaterThan(autoDigPointsPerSec(digging));
    const idle = { ...base, workersAssigned: { ...base.workersAssigned, dig: 0 } };
    expect(diggerPointsPerSec(owning(idle, 'old_tunnels'))).toBe(0);
  });
});

describe('each node acts on its one limit only (Story 10.5)', () => {
  it('owning one leaves the other limits as they were', () => {
    const base = colony();
    const digging = { ...base, workersAssigned: { ...base.workersAssigned, dig: 20 }, dig: { ...base.dig, auto: true } };
    const limits = (s: GameState) => ({
      food: getFoodLimit(s),
      claim: getClaimCost(s),
      loot: explorationLoot(s, 'EUROPA', 'success'),
      dig: diggerPointsPerSec(s) + autoDigPointsPerSec(s),
    });
    const plain = limits(digging);
    const touches: Record<string, keyof ReturnType<typeof limits>> = { deep_stores: 'food', old_borders: 'claim', star_charts: 'loot', old_tunnels: 'dig' };
    for (const id of NEW) {
      const owned = limits(owning(digging, id));
      for (const k of Object.keys(plain) as (keyof typeof plain)[]) {
        if (k === touches[id]) expect(owned[k]).not.toEqual(plain[k]);
        else expect(owned[k]).toEqual(plain[k]);
      }
    }
  });
});
