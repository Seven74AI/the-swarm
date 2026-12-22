/**
 * Story 6.6 (FR48): enemy nests hold the best ground. Invariants only; the
 * numbers are in `territoryBalance` (`raid`, `nestOutpostCap`, `yields`).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as fc from 'fast-check';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { MapSystem, placeRivalNest } from '../../src/systems/MapSystem';
import { nestEnemy, raidRefusal, raidableNests, takeNest } from '../../src/systems/Raids';
import { outpostCapOf, post, TerritorySystem } from '../../src/systems/TerritorySystem';
import { territoryBalance } from '../../src/data/balance/territory';
import { ENEMIES } from '../../src/data/content/enemies';
import { EventBus } from '../../src/engine/EventBus';
import { createActions, type Actions } from '../../src/actions';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { BattleSystem } from '../../src/systems/BattleSystem';
import { PhaseStateMachine } from '../../src/phases/PhaseStateMachine';
import { migrateSave } from '../../src/persistence/migrations';
import { Phase } from '../../src/phases/phases';

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const NEST = at(HOME.x + 1, HOME.y);
const FAR_NEST = at(6, 6);
const RIVAL = at(7, 7);

/** Home claimed; a seen nest next to it, another far off, the rival in the corner with a nest beside it. */
function colony(soldiers = 50): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, type: TileType.MEADOW, discovered: true, claimed: t.x === HOME.x && t.y === HOME.y }));
  for (const i of [NEST, FAR_NEST, RIVAL]) tiles[i] = { ...tiles[i], type: TileType.ENEMY_NEST };
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, rivalNest: RIVAL, combatSoldiers: soldiers, resources: { ...s.resources, workers: 100, food: 1e6, nestCapacity: 1e6 } };
}

describe('the rival queen’s nest (Story 6.6)', () => {
  it('property: every drawn map has one rival nest, an enemy nest at the far edge from home', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), (seed) => {
        const s = new MapSystem().generateMap(createInitialState(), seed);
        expect(s.rivalNest).not.toBeNull();
        const t = s.mapTiles[s.rivalNest!];
        expect(t.type).toBe(TileType.ENEMY_NEST);
        const far = (x: { x: number; y: number }) => Math.max(Math.abs(x.x - HOME.x), Math.abs(x.y - HOME.y));
        for (const n of s.mapTiles.filter((x) => x.type === TileType.ENEMY_NEST)) expect(far(t)).toBeGreaterThanOrEqual(far(n));
        expect(new MapSystem().generateMap(createInitialState(), seed).rivalNest).toBe(s.rivalNest);
      }),
      { numRuns: 100 },
    );
  });

  it('a map with no nest gets one: the furthest tile', () => {
    const tiles = createInitialState().mapTiles.map((t) => ({ ...t, type: TileType.FOREST }));
    const r = placeRivalNest(tiles);
    expect(r.tiles[r.index].type).toBe(TileType.ENEMY_NEST);
    expect(r.tiles.filter((t) => t.type === TileType.ENEMY_NEST)).toHaveLength(1);
  });
});

describe('raiding (Story 6.6)', () => {
  it('refuses a nest away from the land, hidden, not a nest, claimed, or with no soldiers', () => {
    const s = colony();
    expect(raidRefusal(s, NEST)).toBeNull();
    expect(raidRefusal(s, FAR_NEST)).toBe('not_adjacent');
    expect(raidRefusal({ ...s, mapTiles: s.mapTiles.map((t, i) => (i === NEST ? { ...t, discovered: false } : t)) }, NEST)).toBe('hidden');
    expect(raidRefusal(s, at(HOME.x - 1, HOME.y))).toBe('unavailable');
    expect(raidRefusal(s, at(HOME.x, HOME.y))).toBe('unavailable');
    expect(raidRefusal({ ...s, combatSoldiers: 0 }, NEST)).toBe('no_soldiers');
    expect(raidRefusal(takeNest(s, NEST), NEST)).toBe('already_owned');
    expect(raidRefusal(s, -1)).toBe('locked');
    expect(raidableNests(s)).toEqual([NEST]);
  });

  it('the rival’s nest is locked until every nest next to it is taken', () => {
    // Land reaches the rival through its neighbour at (6,7); the nest at (6,6) still stands.
    const s = colony();
    const tiles = s.mapTiles.map((t, i) => (i === at(6, 7) ? { ...t, claimed: true } : t));
    const near = { ...s, mapTiles: tiles };
    expect(raidRefusal(near, RIVAL)).toBe('locked');
    expect(raidRefusal(takeNest(near, FAR_NEST), RIVAL)).toBeNull();
  });

  it('each nest’s enemy is shown before the raid; it grows with the nests taken, and the rival is the strongest', () => {
    const s = colony();
    const e = nestEnemy(s, NEST);
    expect(ENEMIES[e.type]).toBeDefined();
    expect(nestEnemy(s, NEST)).toEqual(e);
    expect(nestEnemy({ ...s, nestsTaken: 3 }, NEST).level).toBeGreaterThan(e.level);
    expect(nestEnemy(s, RIVAL).rival).toBe(true);
    expect(nestEnemy(s, RIVAL).level).toBeGreaterThan(nestEnemy(s, FAR_NEST).level);
  });

  it('a taken nest is claimed land with the best outposts: more yield and room than any plain tile', () => {
    const s = colony();
    const after = takeNest(s, NEST);
    expect(after.mapTiles[NEST].claimed).toBe(true);
    expect(after.nestsTaken).toBe(s.nestsTaken + 1);
    expect(after.resources.food).toBeGreaterThan(s.resources.food);
    const nestYield = territoryBalance.yields[TileType.ENEMY_NEST]!.perWorkerPerSec;
    for (const type of [TileType.FOREST, TileType.MEADOW, TileType.MOUNTAIN]) {
      expect(nestYield).toBeGreaterThan(territoryBalance.yields[type]!.perWorkerPerSec);
      expect(outpostCapOf(s, TileType.ENEMY_NEST)).toBeGreaterThan(outpostCapOf(s, type));
    }
    const worked = post(after, HOME.x + 1, HOME.y, outpostCapOf(s, TileType.ENEMY_NEST));
    expect(worked.mapTiles[NEST].posted).toBe(outpostCapOf(s, TileType.ENEMY_NEST));
    expect(new TerritorySystem().getBonuses(worked).food).toBeGreaterThan(0);
  });
});

describe('actions.raidNest (Story 6.6)', () => {
  let s: GameState;
  let actions: Actions;
  beforeEach(() => {
    s = colony();
    const bus = new EventBus();
    const store = { get: () => s, set: (n: GameState) => void (s = n) };
    actions = createActions({ bus, resourceSystem: new ResourceSystem(bus), soldierSystem: new SoldierSystem(bus), battleSystem: new BattleSystem(bus), territorySystem: new TerritorySystem(), phases: new PhaseStateMachine(), store });
  });

  it('fights the nest’s enemy through the battle system: losses cost soldiers, a win claims the tile', () => {
    const before = s;
    const r = actions.raidNest({ x: HOME.x + 1, y: HOME.y });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(['victory', 'defeat', 'draw']).toContain(r.value.outcome);
    expect(r.value.enemyType).toBe(nestEnemy(before, NEST).type);
    expect(s.combatSoldiers).toBe(before.combatSoldiers - r.value.soldiersLost);
    expect(s.mapTiles[NEST].claimed).toBe(r.value.victory);
    expect(s.nestsTaken).toBe(before.nestsTaken + (r.value.victory ? 1 : 0));
  });

  it('refuses with its reason and leaves the state as it was', () => {
    const before = s;
    const r = actions.raidNest({ x: 6, y: 6 });
    expect(r).toEqual({ ok: false, reason: 'not_adjacent' });
    expect(s).toBe(before);
  });
});

describe('the v50 migration (Story 6.6)', () => {
  it('adds no nests taken and places the rival nest on a drawn map', () => {
    const drawn = new MapSystem().generateMap(createInitialState(), 5);
    const { rivalNest: _r, nestsTaken: _n, ...gs } = drawn;
    const out = migrateSave({ version: 49, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState }, 49, 50).gameState;
    expect(out.nestsTaken).toBe(0);
    expect(out.rivalNest).toBe(drawn.rivalNest);
    expect(out.mapTiles[out.rivalNest!].type).toBe(TileType.ENEMY_NEST);
  });

  it('a map not drawn yet gets its rival with the map', () => {
    const { rivalNest: _r, nestsTaken: _n, ...gs } = createInitialState();
    const out = migrateSave({ version: 49, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState }, 49, 50).gameState;
    expect(out.rivalNest).toBeNull();
  });
});

describe('the simulated player raids (Story 6.6)', () => {
  it('raids a nest only when the matchup favours its army', async () => {
    const { raidMoves } = await import('../../src/sim/policy');
    const { assessMatchup } = await import('../../src/systems/CombatRounds');
    const { getEnemyDef, scaleEnemy } = await import('../../src/systems/EnemySystem');
    const read = (st: GameState) => {
      const e = nestEnemy(st, NEST);
      return assessMatchup(st, scaleEnemy(getEnemyDef(e.type), e.level));
    };
    const strong = colony(5_000);
    const weak = colony(1);
    expect(read(strong)).toBe('favoured');
    expect(raidMoves(strong)).toEqual([{ kind: 'raidNest', x: HOME.x + 1, y: HOME.y }]);
    expect(read(weak)).not.toBe('favoured');
    // Story 6.13: no raid then; with a free worker and the food, it trains toward one instead.
    expect(raidMoves(weak).some((m) => m.kind === 'raidNest')).toBe(false);
    expect(raidMoves(weak).every((m) => m.kind === 'trainSoldier' || m.kind === 'setAutomationTarget' || m.kind === 'setAutomation')).toBe(true);
    expect(raidMoves({ ...strong, phase: Phase.COMBAT })).toEqual([]);
  });
});

describe('the simulated player grows toward the rival (Story 6.13)', () => {
  it('claims the frontier tile nearest the rival queen\'s nest within the terrain it prefers', async () => {
    const { tileToClaim } = await import('../../src/sim/policy');
    // Home claimed; two meadows on the frontier, one each side; the rival far to the right.
    const s0 = createInitialState();
    const tiles = s0.mapTiles.map((t) => ({ ...t, type: TileType.EMPTY, discovered: Math.abs(t.x - HOME.x) <= 1 && Math.abs(t.y - HOME.y) <= 1, claimed: t.x === HOME.x && t.y === HOME.y }));
    for (const i of [at(HOME.x - 1, HOME.y), at(HOME.x + 1, HOME.y)]) tiles[i] = { ...tiles[i], type: TileType.MEADOW };
    tiles[at(7, HOME.y)] = { ...tiles[at(7, HOME.y)], type: TileType.ENEMY_NEST };
    const s = { ...s0, phase: Phase.EXPANSION, mapTiles: tiles, rivalNest: at(7, HOME.y), resources: { ...s0.resources, food: 1e9, wood: 1e9 } };
    expect(tileToClaim(s)).toEqual({ x: HOME.x + 1, y: HOME.y });
  });
});
