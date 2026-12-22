/**
 * Story 6.2 (FR48, FR53): the surface can be claimed. Invariants only; values
 * come from `data/balance/territory.ts`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TileType, createInitialState, createEmptyMap, type GameState } from '../../src/state/GameState';
import { TerritorySystem, claim, claimRefusal, claimedCount, frontier, getClaimCost, settleHome } from '../../src/systems/TerritorySystem';
import { MapSystem } from '../../src/systems/MapSystem';
import { territoryBalance } from '../../src/data/balance/territory';
import { Phase } from '../../src/phases/phases';

const map = (seed: number): GameState => new MapSystem().generateMap({ ...createInitialState(), phase: Phase.EXPANSION }, seed);
const rich = (s: GameState): GameState => ({ ...s, resources: { ...s.resources, food: 1e9, wood: 1e9 } });
const home = territoryBalance.home.y * 8 + territoryBalance.home.x;

describe('the map', () => {
  it('createEmptyMap and MapSystem agree on the y*8+x index', () => {
    const empty = createEmptyMap();
    for (let i = 0; i < 64; i++) expect([empty[i].x, empty[i].y]).toEqual([i % 8, Math.floor(i / 8)]);
    const s = map(3);
    for (let i = 0; i < 64; i++) expect(new MapSystem().getTile(s, s.mapTiles[i].x, s.mapTiles[i].y)).toBe(s.mapTiles[i]);
  });

  it('the same seed draws the same map', () => {
    expect(map(11).mapTiles).toEqual(map(11).mapTiles);
  });
});

describe('the home tile', () => {
  it('property: in Expansion, the first settle claims home (never a nest) and reveals its neighbours, once', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000 }), (seed) => {
        const s = settleHome(map(seed), true);
        expect(claimedCount(s)).toBe(1);
        expect(s.mapTiles[home].claimed).toBe(true);
        expect(s.mapTiles[home].type).not.toBe(TileType.ENEMY_NEST);
        expect(s.territory.ownedTiles).toBe(1);
        expect(s.mapTiles.filter((t) => t.discovered).length).toBe(9);
        expect(settleHome(s, true)).toBe(s);
      }),
      { numRuns: 50 },
    );
  });

  it('not before Expansion, and not before the map is drawn', () => {
    expect(settleHome(map(1), false)).toEqual(map(1));
    const blank = { ...createInitialState(), phase: Phase.EXPANSION };
    expect(settleHome(blank, true)).toBe(blank);
  });
});

describe('claiming', () => {
  it('a frontier tile is claimed for its price; its neighbours are revealed; the input is untouched', () => {
    const s = rich(settleHome(map(5), true));
    const t = frontier(s)[0];
    expect(t).toBeDefined();
    const before = structuredClone(s);
    const cost = getClaimCost(s);
    const after = claim(s, t.x, t.y);
    expect(s).toEqual(before);
    expect(after.mapTiles[t.y * 8 + t.x].claimed).toBe(true);
    expect(after.resources.food).toBe(s.resources.food - cost.food);
    expect(after.resources.wood).toBe(s.resources.wood - cost.wood);
    expect(after.territory.ownedTiles).toBe(claimedCount(after));
    expect(after.mapTiles.filter((x) => x.discovered).length).toBeGreaterThanOrEqual(s.mapTiles.filter((x) => x.discovered).length);
  });

  it('property: each claim costs more than the last, in whole food and wood', () => {
    let s = rich(settleHome(map(9), true));
    let last = getClaimCost(s);
    for (let i = 0; i < 12; i++) {
      const t = frontier(s)[0];
      expect(t, `claim ${i + 1}`).toBeDefined();
      s = claim(s, t.x, t.y);
      const next = getClaimCost(s);
      expect(Number.isInteger(next.food) && Number.isInteger(next.wood)).toBe(true);
      expect(next.food).toBeGreaterThan(last.food);
      last = next;
    }
  });

  it('refusals explain themselves: hidden, already owned, not adjacent, too dear, a nest', () => {
    const base = rich(settleHome(map(5), true));
    const hidden = base.mapTiles.find((t) => !t.discovered)!;
    expect(claimRefusal(base, hidden.x, hidden.y)).toBe('hidden');
    expect(claimRefusal(base, territoryBalance.home.x, territoryBalance.home.y)).toBe('already_owned');
    // A corner tile two or more away from home, revealed: not next to the land.
    const corner = base.mapTiles[0];
    expect(Math.max(Math.abs(corner.x - territoryBalance.home.x), Math.abs(corner.y - territoryBalance.home.y))).toBeGreaterThan(1);
    const far = { ...base, mapTiles: base.mapTiles.map((t, i) => (i === 0 ? { ...t, discovered: true, type: TileType.FOREST } : t)) };
    expect(claimRefusal(far, corner.x, corner.y)).toBe('not_adjacent');
    const t = frontier(base)[0];
    expect(claimRefusal({ ...base, resources: { ...base.resources, food: 0 } }, t.x, t.y)).toBe('cannot_afford');
    const nest = { ...base, mapTiles: base.mapTiles.map((x, i) => (i === t.y * 8 + t.x ? { ...x, type: TileType.ENEMY_NEST } : x)) };
    expect(claimRefusal(nest, t.x, t.y)).toBe('locked');
  });
});

describe('territory income', () => {
  it('none until outposts: the every-worker bonus is gone', () => {
    let s = rich(settleHome(map(5), true));
    for (const t of frontier(s).slice(0, 4)) s = claim(s, t.x, t.y);
    expect(new TerritorySystem().getBonuses({ ...s, resources: { ...s.resources, workers: 1500 } })).toEqual({ food: 0, stone: 0, nectar: 0, wood: 0 });
  });

  it('the yields are data: forest wood, meadow food, mountain stone, a taken nest food (Story 6.6); bare ground nothing', () => {
    expect(territoryBalance.yields[TileType.FOREST]?.resource).toBe('wood');
    expect(territoryBalance.yields[TileType.MEADOW]?.resource).toBe('food');
    expect(territoryBalance.yields[TileType.MOUNTAIN]?.resource).toBe('stone');
    expect(territoryBalance.yields[TileType.EMPTY]).toBeUndefined();
    // A nest yields only once a raid has taken it (claimed land); a standing nest is never claimed.
    expect(territoryBalance.yields[TileType.ENEMY_NEST]?.resource).toBe('food');
  });
});

describe('a save already in Expansion (Story 6.2)', () => {
  it('gets its home tile from the next tick, whatever its map held', async () => {
    const { processTick } = await import('../../src/engine/processTick');
    const { ResourceSystem } = await import('../../src/systems/ResourceSystem');
    const { SoldierSystem } = await import('../../src/systems/SoldierSystem');
    const { EventBus } = await import('../../src/engine/EventBus');
    const bus = new EventBus();
    const loaded = { ...createInitialState(), phase: Phase.EXPANSION };
    const after = processTick(loaded, new ResourceSystem(bus), new SoldierSystem(bus), new MapSystem(), new TerritorySystem(), bus, 0.05);
    expect(claimedCount(after)).toBe(1);
    expect(after.mapTiles[home].claimed).toBe(true);
    const combat = processTick({ ...createInitialState(), phase: Phase.COMBAT }, new ResourceSystem(bus), new SoldierSystem(bus), new MapSystem(), new TerritorySystem(), bus, 0.05);
    expect(claimedCount(combat)).toBe(0);
  });
});

describe('the v47 migration (Story 6.2)', () => {
  it('sets ownedTiles to the claimed count of the map', async () => {
    const { migrateSave } = await import('../../src/persistence/migrations');
    const s = settleHome(map(2), true);
    const old = { version: 46, timestamp: 0, playTimeMs: 0, gameState: { ...s, territory: { ...s.territory, ownedTiles: 9 } } };
    expect(migrateSave(old, 46, 47).gameState.territory.ownedTiles).toBe(claimedCount(s));
  });
});
