/**
 * Story 6.3 (FR48): outposts put workers on the land. Invariants only; yields
 * and the cap come from `data/balance/territory.ts`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { TerritorySystem, outposts, post, postRefusal, postedWorkers } from '../../src/systems/TerritorySystem';
import { territoryBalance } from '../../src/data/balance/territory';
import { freeWorkers, stepRole } from '../../src/systems/Workforce';
import { ResourceSystem, computeResourceRates, foodParts, getAssignedWorkers } from '../../src/systems/ResourceSystem';
import { roomTakers } from '../../src/systems/Crowding';
import { computeOfflineResourceDeltas } from '../../src/systems/OfflineProgression';
import { tickStarvation } from '../../src/systems/Starvation';
import { starvationBalance } from '../../src/data/balance/starvation';
import { migrateSave } from '../../src/persistence/migrations';
import { resume } from '../../src/engine/resume';
import { EventBus } from '../../src/engine/EventBus';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { MapSystem } from '../../src/systems/MapSystem';
import { Phase } from '../../src/phases/phases';
import { defaultPolicy, outpostToPost } from '../../src/sim/policy';
import { netFoodOf } from '../../src/systems/ResourceSystem';

const at = (x: number, y: number) => y * 8 + x;
const HOME = territoryBalance.home;
const CAP = territoryBalance.outpostCap;

/** An Expansion colony: home claimed, a claimed meadow, forest and mountain beside it, one bare tile; `workers` all free. */
function colony(workers = 100, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  const set = (x: number, y: number, type: TileType) => (tiles[at(x, y)] = { ...tiles[at(x, y)], type, discovered: true, claimed: true });
  set(HOME.x, HOME.y, TileType.MEADOW);
  set(HOME.x + 1, HOME.y, TileType.MEADOW);
  set(HOME.x - 1, HOME.y, TileType.FOREST);
  set(HOME.x, HOME.y + 1, TileType.MOUNTAIN);
  set(HOME.x, HOME.y - 1, TileType.EMPTY);
  return {
    ...s,
    phase: Phase.EXPANSION,
    mapTiles: tiles,
    territory: { ...s.territory, ownedTiles: 5 },
    resources: { ...s.resources, workers, nestCapacity: 1e6, food: 1e6 },
    ...over,
  };
}
const MEADOW = { x: HOME.x + 1, y: HOME.y };
const FOREST = { x: HOME.x - 1, y: HOME.y };
const MOUNTAIN = { x: HOME.x, y: HOME.y + 1 };
const BARE = { x: HOME.x, y: HOME.y - 1 };
const posted = (s: GameState, t: { x: number; y: number }) => s.mapTiles[at(t.x, t.y)].posted ?? 0;

describe('posting workers (Story 6.3)', () => {
  it('takes free workers onto a claimed tile, and back', () => {
    const s = colony();
    const on = post(s, FOREST.x, FOREST.y, 3);
    expect(posted(on, FOREST)).toBe(posted(s, FOREST) + 3);
    expect(freeWorkers(on)).toBe(freeWorkers(s) - 3);
    expect(on.resources.workers).toBe(s.resources.workers);
    const off = post(on, FOREST.x, FOREST.y, -3);
    expect(posted(off, FOREST)).toBe(posted(s, FOREST));
    expect(freeWorkers(off)).toBe(freeWorkers(s));
  });

  it('refuses home, unclaimed land, bare ground and steps that are not whole', () => {
    const s = colony();
    expect(postRefusal(s, HOME.x, HOME.y, 1)).toBe('locked');
    expect(postRefusal(s, 0, 0, 1)).toBe('locked');
    expect(postRefusal(s, -1, 0, 1)).toBe('locked');
    expect(postRefusal(s, BARE.x, BARE.y, 1)).toBe('unavailable');
    expect(postRefusal(s, FOREST.x, FOREST.y, 0)).toBe('unavailable');
    expect(postRefusal(s, FOREST.x, FOREST.y, 1.5)).toBe('unavailable');
    for (const [x, y, d] of [[HOME.x, HOME.y, 1], [0, 0, 1], [BARE.x, BARE.y, 1], [FOREST.x, FOREST.y, 0]] as const) {
      expect(post(s, x, y, d)).toBe(s);
    }
  });

  it('refuses more than the free workers, past the cap, or more than are posted', () => {
    const few = colony(2);
    expect(postRefusal(few, FOREST.x, FOREST.y, 3)).toBe('no_free_workers');
    const full = post(colony(), FOREST.x, FOREST.y, CAP);
    expect(posted(full, FOREST)).toBe(CAP);
    expect(postRefusal(full, FOREST.x, FOREST.y, 1)).toBe('at_capacity');
    expect(postRefusal(colony(), FOREST.x, FOREST.y, -1)).toBe('none_assigned');
  });

  it('counts the outposts: workers posted and tiles with any', () => {
    let s = colony();
    expect(outposts(s)).toEqual({ workers: 0, tiles: 0 });
    s = post(post(s, FOREST.x, FOREST.y, 2), MEADOW.x, MEADOW.y, 3);
    expect(outposts(s)).toEqual({ workers: 5, tiles: 2 });
    expect(postedWorkers(s)).toBe(5);
  });

  it('property: posted + role + free workers is the worker count, whatever the steps', async () => {
    const tiles = [MEADOW, FOREST, MOUNTAIN, BARE, HOME];
    const step = fc.oneof(
      fc.record({ kind: fc.constant('post' as const), tile: fc.integer({ min: 0, max: tiles.length - 1 }), delta: fc.integer({ min: -30, max: 30 }) }),
      fc.record({ kind: fc.constant('role' as const), role: fc.constantFrom('gather', 'dig', 'guard' as const), delta: fc.integer({ min: -30, max: 30 }) }),
    );
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), fc.array(step, { maxLength: 40 }), (workers, steps) => {
        let s = colony(workers);
        for (const st of steps) {
          s = st.kind === 'post' ? post(s, tiles[st.tile].x, tiles[st.tile].y, st.delta) : stepRole(s, st.role, st.delta);
          const roles = s.workersAssigned.gather + s.workersAssigned.forage + s.workersAssigned.tend + s.workersAssigned.dig + s.workersAssigned.guard;
          expect(postedWorkers(s) + roles + freeWorkers(s)).toBe(s.resources.workers);
          expect(getAssignedWorkers(s)).toBe(roles + postedWorkers(s));
          for (const t of s.mapTiles) {
            expect(Number.isInteger(t.posted ?? 0)).toBe(true);
            expect(t.posted ?? 0).toBeGreaterThanOrEqual(0);
            expect(t.posted ?? 0).toBeLessThanOrEqual(CAP);
          }
        }
      }),
    );
  });
});

describe('outpost income (Story 6.3)', () => {
  const territory = new TerritorySystem();

  it('claimed land brings in nothing until workers are posted to it', () => {
    const s = colony();
    expect(territory.getBonuses(s)).toEqual({ food: 0, wood: 0, stone: 0, nectar: 0 });
  });

  it('each posted worker brings in its terrain resource, and more workers bring in more', () => {
    const s = colony();
    const one = post(s, FOREST.x, FOREST.y, 1);
    const two = post(s, FOREST.x, FOREST.y, 2);
    expect(computeResourceRates(one, territory.getBonuses(one)).woodPerSec).toBeGreaterThan(computeResourceRates(s, territory.getBonuses(s)).woodPerSec);
    expect(computeResourceRates(two, territory.getBonuses(two)).woodPerSec).toBeGreaterThan(computeResourceRates(one, territory.getBonuses(one)).woodPerSec);
    const rock = post(s, MOUNTAIN.x, MOUNTAIN.y, 2);
    expect(computeResourceRates(rock, territory.getBonuses(rock)).stonePerSec).toBeGreaterThan(computeResourceRates(s, territory.getBonuses(s)).stonePerSec);
    expect(territory.getBonuses(rock).wood).toBe(0);
  });

  it('a meadow outpost brings food, and the food block counts its workers', () => {
    const s = post(colony(), MEADOW.x, MEADOW.y, 4);
    const p = foodParts(s, territory.getBonuses(s));
    expect(p.in.territory).toBeGreaterThan(0);
    expect(p.counts.outposts).toBe(4);
    expect(p.in.total).toBeCloseTo(p.in.gatherers + p.in.idle + p.in.territory);
    const forest = post(colony(), FOREST.x, FOREST.y, 4);
    expect(foodParts(forest, territory.getBonuses(forest)).counts.outposts).toBe(0);
  });

  it('posted workers still eat, and take no room in the nest', () => {
    const s = colony();
    const on = post(s, FOREST.x, FOREST.y, 5);
    expect(foodParts(on, territory.getBonuses(on)).eaten.workers).toBe(foodParts(s, territory.getBonuses(s)).eaten.workers);
    expect(roomTakers(on)).toBe(roomTakers(s) - 5);
  });

  it('offline, any step length brings in the same income, in whole resources', () => {
    const s = post(post(colony(), FOREST.x, FOREST.y, 7), MOUNTAIN.x, MOUNTAIN.y, 3);
    const b = territory.getBonuses(s);
    const once = computeOfflineResourceDeltas(s, 3600, b);
    const parts = computeOfflineResourceDeltas(s, 60, b);
    expect(once.woodDelta).toBeGreaterThan(0);
    expect(once.woodDelta).toBeCloseTo(60 * parts.woodDelta, 6);
    expect(once.stoneDelta).toBeCloseTo(60 * parts.stoneDelta, 6);
    const deps = { resourceSystem: new ResourceSystem(new EventBus()), soldierSystem: new SoldierSystem(new EventBus()), mapSystem: new MapSystem(), territorySystem: territory, latch: (x: GameState) => x };
    const after = resume(s, 3_600_000, deps).state;
    expect(after.resources.wood).toBeGreaterThan(s.resources.wood);
    expect(after.resources.stone).toBeGreaterThan(s.resources.stone);
    for (const k of ['food', 'wood', 'stone'] as const) expect(Number.isInteger(after.resources[k])).toBe(true);
  });
});

describe('starvation and outposts (Story 6.3, Story 9.16)', () => {
  /** A starving colony with every worker posted: no food, and nothing but outposts. */
  function starving(type: 'meadow' | 'forest'): GameState {
    const s = colony(CAP, { resources: { ...createInitialState().resources, workers: CAP, food: 0, nestCapacity: 1e6 } });
    const t = type === 'meadow' ? MEADOW : FOREST;
    const tiles = s.mapTiles.map((x, i) => (i === at(t.x, t.y) ? { ...x, type: type === 'meadow' ? TileType.MEADOW : TileType.FOREST } : x));
    return post({ ...s, mapTiles: tiles }, t.x, t.y, CAP);
  }
  const longStretch = (starvationBalance.graceMs + 50 * starvationBalance.deathIntervalMs) / 1000;

  it('workers posted to a non-food tile die like non-food roles, and leave their tile', () => {
    const s = starving('forest');
    const after = tickStarvation(s, longStretch);
    expect(after.resources.workers).toBeLessThan(s.resources.workers);
    expect(postedWorkers(after) + freeWorkers(after)).toBe(after.resources.workers);
    expect(posted(after, FOREST)).toBeLessThan(posted(s, FOREST));
  });

  it('workers on a meadow bring food and never starve', () => {
    // A colony too big for its meadows: the forest workers die, the meadow ones never do.
    const s0 = starving('meadow');
    const s = post({ ...s0, resources: { ...s0.resources, workers: s0.resources.workers + CAP } }, FOREST.x, FOREST.y, CAP);
    const after = tickStarvation(s, longStretch * 10);
    expect(posted(after, MEADOW)).toBe(posted(s, MEADOW));
  });
});

describe('the v48 migration (Story 6.3)', () => {
  it('adds no posted workers to any tile', () => {
    const s = createInitialState();
    const tiles = s.mapTiles.map(({ posted: _p, ...t }) => t);
    const old = { version: 47, timestamp: 0, playTimeMs: 0, gameState: { ...s, mapTiles: tiles } as unknown as GameState };
    const out = migrateSave(old, 47, 48).gameState;
    expect(out.mapTiles.length).toBe(tiles.length);
    for (const t of out.mapTiles) expect(t.posted).toBe(0);
  });

  it('leaves a partial save with no map without one, so the load fills in the whole default map', () => {
    const old = { version: 47, timestamp: 0, playTimeMs: 0, gameState: { phase: Phase.EXPANSION } as unknown as GameState };
    expect('mapTiles' in migrateSave(old, 47, 48).gameState).toBe(false);
  });
});

describe('the simulated player posts workers (Story 6.3)', () => {
  const territory = new TerritorySystem();

  it('posts free workers to the outpost of the resource the colony holds least of, within the cap', () => {
    const s = colony(100, { resources: { ...colony().resources, workers: 100, food: 1e6, wood: 5, stone: 1e6 } });
    const move = outpostToPost(s);
    expect(move).not.toBeNull();
    expect(s.mapTiles[at(move!.x, move!.y)].type).toBe(TileType.FOREST);
    expect(move!.delta).toBeGreaterThan(0);
    expect(move!.delta).toBeLessThanOrEqual(CAP);
    expect(defaultPolicy(s, { taps: 0 })).toContainEqual({ kind: 'postWorkers', ...move! });
  });

  it('never posts so many to non-food land that the colony stops feeding itself', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 60 }), (workers) => {
        const s = colony(workers, { resources: { ...colony().resources, workers, food: 1e6, wood: 0, stone: 0 } });
        const tiles = s.mapTiles.map((t) => (t.type === TileType.MEADOW ? { ...t, type: TileType.FOREST } : t));
        const noMeadow = { ...s, mapTiles: tiles };
        const move = outpostToPost(noMeadow);
        fc.pre(netFoodOf(noMeadow, territory.getBonuses(noMeadow)) >= 0);
        const next = move ? post(noMeadow, move.x, move.y, move.delta) : noMeadow;
        expect(netFoodOf(next, territory.getBonuses(next))).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it('posts nothing without a free worker', () => {
    expect(outpostToPost(colony(0))).toBeNull();
  });
});
