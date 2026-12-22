/**
 * Story 6.5 (FR48, FR37): expeditions go to a tile and come back with news.
 * Invariants only; numbers come from `territoryBalance.expedition`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  MAX_ACTIVE_EXPEDITIONS,
  applyOutcome,
  distanceToLand,
  expeditionDurationMs,
  expeditionOutcome,
  expeditionRefusal,
  expeditionRisk,
  launchExpedition,
  resolveExpedition,
  tickExpeditions,
  surveyDepth,
} from '../../src/systems/ExpeditionSystem';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { territoryBalance } from '../../src/data/balance/territory';
import { fixedRng } from './helpers/rng';

const E = territoryBalance.expedition;
const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const NEAR = at(HOME.x + 1, HOME.y);
const FAR = at(7, 7);

/** Home claimed, its ring seen; the rest hidden. Forests everywhere so loot is wood. */
function colony(scouts = 10, warriors = 10): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({
    ...t,
    type: TileType.FOREST,
    discovered: Math.abs(t.x - HOME.x) <= 1 && Math.abs(t.y - HOME.y) <= 1,
    claimed: t.x === HOME.x && t.y === HOME.y,
  }));
  return { ...s, mapTiles: tiles, soldiers: { ...s.soldiers, scouts, warriors } };
}

describe('sending an expedition (Story 6.5)', () => {
  it('sends the party to an unclaimed tile: soldiers leave, the expedition holds its target', () => {
    const s = colony();
    const next = launchExpedition(s, 2, 1, FAR);
    expect(next.soldiers.scouts).toBe(s.soldiers.scouts - 2);
    expect(next.soldiers.warriors).toBe(s.soldiers.warriors - 1);
    expect(next.expeditions).toHaveLength(1);
    expect(next.expeditions[0].target).toBe(FAR);
    expect(next.expeditions[0].destination).toMatch(/8,8$/);
  });

  it('refuses claimed land, off the map, a full set of slots, an empty party or more than held', () => {
    const s = colony(2, 0);
    expect(expeditionRefusal(s, at(HOME.x, HOME.y), 1, 0)).toBe('already_owned');
    expect(expeditionRefusal(s, -1, 1, 0)).toBe('locked');
    expect(expeditionRefusal(s, 64, 1, 0)).toBe('locked');
    expect(expeditionRefusal(s, FAR, 0, 0)).toBe('no_soldiers');
    expect(expeditionRefusal(s, FAR, 3, 0)).toBe('no_soldiers');
    expect(expeditionRefusal(s, FAR, 0, 1)).toBe('no_soldiers');
    expect(expeditionRefusal(s, FAR, 1.5, 0)).toBe('unavailable');
    let full = colony();
    for (let i = 0; i < MAX_ACTIVE_EXPEDITIONS; i++) full = launchExpedition(full, 1, 0, FAR);
    expect(full.expeditions).toHaveLength(MAX_ACTIVE_EXPEDITIONS);
    expect(expeditionRefusal(full, FAR, 1, 0)).toBe('slots_full');
    expect(launchExpedition(full, 1, 0, FAR)).toBe(full);
  });

  it('takes longer the further the tile is from the claimed land, minutes to hours', () => {
    const s = colony();
    expect(distanceToLand(s, NEAR)).toBe(1);
    expect(distanceToLand(s, FAR)).toBeGreaterThan(distanceToLand(s, NEAR));
    expect(expeditionDurationMs(s, FAR)).toBeGreaterThan(expeditionDurationMs(s, NEAR));
    const MINUTE = 60_000;
    expect(expeditionDurationMs(s, NEAR)).toBeGreaterThanOrEqual(MINUTE);
    expect(expeditionDurationMs(s, FAR)).toBeLessThanOrEqual(24 * 60 * MINUTE);
    expect(Number.isInteger(expeditionDurationMs(s, FAR))).toBe(true);
  });

  it('warriors and Walls cut the risk, within the floor and the ceiling; a hidden tile never gives its terrain away', async () => {
    const s = colony();
    expect(expeditionRisk(s, NEAR, 3)).toBeLessThan(expeditionRisk(s, NEAR, 0));
    const walled = { ...s, buildings: { ...s.buildings, walls: { ...s.buildings.walls, level: 4 } } };
    expect(expeditionRisk(walled, NEAR, 0)).toBeLessThan(expeditionRisk(s, NEAR, 0));
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 63 }), fc.integer({ min: 0, max: 50 }), (i, w) => {
        const r = expeditionRisk(s, i, w);
        expect(r).toBeGreaterThanOrEqual(E.riskFloor);
        expect(r).toBeLessThanOrEqual(E.riskCeiling);
      }),
    );
    const nest = { ...s, mapTiles: s.mapTiles.map((t, i) => (i === FAR ? { ...t, type: TileType.ENEMY_NEST } : t)) };
    expect(expeditionRisk(nest, FAR, 0)).toBe(expeditionRisk(s, FAR, 0));
  });
});

/** FAR one survey point short of its depth (Story 11.2), so the next good trip reveals it and brings its loot. */
function oneShort(s: GameState): GameState {
  return { ...s, mapTiles: s.mapTiles.map((t, i) => (i === FAR ? { ...t, surveyed: surveyDepth(s, FAR) - 1 } : t)) };
}

describe('an expedition comes back (Story 6.5)', () => {
  const out = (s: GameState, roll: number) => {
    const next = launchExpedition(s, 3, 2, FAR);
    const exp = next.expeditions[0];
    return { next, exp, o: expeditionOutcome(next, exp, fixedRng(roll)) };
  };

  it('a success brings everyone back, the terrain resource in whole amounts, and surveys the target only (Story 11.2)', () => {
    const { next, exp, o } = out(oneShort(colony()), 0.999);
    expect(o.result).toBe('success');
    expect(o.scoutsLost + o.warriorsLost).toBe(0);
    expect(o.loot.wood).toBeGreaterThan(0);
    expect(o.loot.food ?? 0).toBe(0);
    for (const v of Object.values(o.loot)) expect(Number.isInteger(v)).toBe(true);
    // Story 11.2: never the ring; the target itself, as this trip reaches its depth.
    expect(o.revealed).toEqual([FAR]);
    expect(o.survey).not.toBeNull();
    const after = applyOutcome(next, exp, o);
    expect(after.mapTiles[FAR].surveyed).toBe(o.survey!.points);
    expect(after.mapTiles[FAR].discovered).toBe(o.survey!.points >= o.survey!.depth);
    expect(after.mapTiles[FAR].claimed).toBe(false);
    expect(after.territory.ownedTiles).toBe(next.territory.ownedTiles);
    expect(after.soldiers.scouts).toBe(next.soldiers.scouts + exp.scouts);
    expect(after.expeditions).toHaveLength(0);
  });

  it('a partial return loses some, brings less, and surveys only the target', () => {
    const s = oneShort(colony());
    const { exp, o } = out(s, 0);
    const partial = expeditionOutcome(launchExpedition(s, 3, 2, FAR), exp, fixedRng(exp.risk + E.partialBand / 2));
    const full = expeditionOutcome(launchExpedition(s, 3, 2, FAR), exp, fixedRng(0.999));
    expect(o.result).toBe('failure');
    expect(partial.result).toBe('partial');
    expect(partial.scoutsLost + partial.warriorsLost).toBeGreaterThan(0);
    expect(partial.scoutsLost + partial.warriorsLost).toBeLessThan(exp.scouts + exp.warriors);
    expect(partial.loot.wood ?? 0).toBeLessThan(full.loot.wood ?? 0);
    expect(partial.revealed.every((i) => i === FAR)).toBe(true);
    expect(partial.survey).not.toBeNull();
  });

  it('a failure loses the party, brings nothing and reveals nothing', () => {
    const { next, exp, o } = out(colony(), 0);
    expect(o).toEqual({ result: 'failure', scoutsLost: exp.scouts, warriorsLost: exp.warriors, loot: {}, revealed: [], survey: null });
    const after = applyOutcome(next, exp, o);
    expect(after.soldiers.scouts).toBe(next.soldiers.scouts);
    expect(after.soldiers.totalKilled).toBe(next.soldiers.totalKilled + exp.scouts + exp.warriors);
  });

  it('never brings silk, chitin or venom; space drops come in whole units', async () => {
    await fc.assert(
      fc.property(fc.double({ min: 0, max: 0.9999, noNaN: true }), (roll) => {
        const s = launchExpedition(colony(), 2, 2, FAR);
        const o = expeditionOutcome(s, s.expeditions[0], fixedRng(roll));
        for (const k of Object.keys(o.loot)) expect(['food', 'wood', 'stone', 'voidCrystals', 'antimatter', 'darkMatter']).toContain(k);
        for (const v of Object.values(o.loot)) expect(Number.isInteger(v) && v > 0).toBe(true);
      }),
    );
  });

  it('property: the same expedition resolves the same whatever the step length (its rolls are its own)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 1, max: 40 }), (seed, steps) => {
        const s = launchExpedition({ ...colony(), seed }, 2, 1, FAR);
        const ms = s.expeditions[0].durationMs;
        let a = tickExpeditions(s, ms / 1000);
        let b = s;
        for (let i = 0; i < steps; i++) b = tickExpeditions(b, ms / steps / 1000 + 0.001);
        expect(a.expeditions[0].remainingMs).toBeLessThanOrEqual(0);
        expect(b.expeditions[0].remainingMs).toBeLessThanOrEqual(0);
        a = resolveExpedition(a, a.expeditions[0]);
        b = resolveExpedition(b, b.expeditions[0]);
        expect(b.resources).toEqual(a.resources);
        expect(b.soldiers).toEqual(a.soldiers);
        expect(b.mapTiles).toEqual(a.mapTiles);
      }),
      { numRuns: 30 },
    );
  });
});

describe('the v49 migration (Story 6.5)', () => {
  it('gives each expedition in flight a target tile that is not claimed, and keeps its clock', async () => {
    const { migrateSave } = await import('../../src/persistence/migrations');
    const s = colony();
    const legacy = { id: 'exp_1', status: 'running' as const, scouts: 1, warriors: 0, destination: 'FOREST', remainingMs: 1200, durationMs: 3000, risk: 0.4 };
    const old = { version: 48, timestamp: 0, playTimeMs: 0, gameState: { ...s, expeditions: [legacy] } };
    const out = migrateSave(old, 48, 49).gameState.expeditions[0];
    expect(typeof out.target).toBe('number');
    expect(s.mapTiles[out.target!].claimed).toBe(false);
    expect(out.remainingMs).toBe(legacy.remainingMs);
    expect(out.destination).toBe(legacy.destination);
  });

  it('leaves a save with no expedition as it was', async () => {
    const { migrateSave } = await import('../../src/persistence/migrations');
    const old = { version: 48, timestamp: 0, playTimeMs: 0, gameState: { phase: 'expansion' } as unknown as GameState };
    expect('expeditions' in migrateSave(old, 48, 49).gameState).toBe(false);
  });
});

describe('the simulated player explores (Story 6.5)', () => {
  it('sends one scout to the nearest hidden tile while a slot is free, else recruits a scout', async () => {
    const { expeditionMoves, tilesToExplore } = await import('../../src/sim/policy');
    const { Phase } = await import('../../src/phases/phases');
    // Only home is seen, so its ring is hidden land next to the claimed tile.
    const c = colony(1, 5);
    const s = { ...c, phase: Phase.EXPANSION, mapTiles: c.mapTiles.map((t) => ({ ...t, discovered: t.claimed })) };
    const moves = expeditionMoves(s);
    expect(moves).toHaveLength(1);
    const m = moves[0];
    expect(m.kind).toBe('startExpedition');
    if (m.kind !== 'startExpedition') return;
    expect(m.scouts).toBe(1);
    expect(s.mapTiles[at(m.x, m.y)].discovered).toBe(false);
    // The nearest hidden ground: one step from home here.
    expect(distanceToLand(s, at(m.x, m.y))).toBe(1);
    expect(tilesToExplore(s)).toContainEqual({ x: m.x, y: m.y });
    // A party out to a tile takes it off the list.
    const out = launchExpedition(s, 1, 0, at(m.x, m.y));
    expect(tilesToExplore(out)).not.toContainEqual({ x: m.x, y: m.y });
    // With no scout at home and the barracks, it recruits one.
    const none = { ...s, soldiers: { ...s.soldiers, scouts: 0 }, resources: { ...s.resources, workers: 10, food: 1e6 }, buildings: { ...s.buildings, barracks: { ...s.buildings.barracks, level: 3 } } };
    expect(expeditionMoves(none)).toEqual([{ kind: 'recruitScout' }]);
    // Before Expansion, or with every slot taken, nothing.
    expect(expeditionMoves({ ...s, phase: Phase.COMBAT })).toEqual([]);
    let full: GameState = s;
    for (let i = 0; i < MAX_ACTIVE_EXPEDITIONS; i++) full = launchExpedition({ ...full, soldiers: { ...full.soldiers, scouts: 1 } }, 1, 0, i);
    expect(expeditionMoves(full)).toEqual([]);
  });

  it('the return summary counts the parties back while away and the tiles they revealed', async () => {
    const { expeditionsBack } = await import('../../src/engine/resume');
    const s = launchExpedition(colony(), 1, 0, FAR);
    const back = resolveExpedition(s, s.expeditions[0], fixedRng(0.999));
    expect(expeditionsBack(s, back)).toEqual({ expeditionsAway: 1, tilesSeenAway: back.mapTiles.filter((t) => t.discovered).length - s.mapTiles.filter((t) => t.discovered).length });
    expect(expeditionsBack(s, s)).toEqual({ expeditionsAway: 0, tilesSeenAway: 0 });
  });
});

/** Every exploration slot taken (Story 7.2). */
function busy(): GameState['spaceExplorations'] {
  return Array.from({ length: 3 }, (_, i) => ({ id: `spc_${i}`, status: 'running' as const, destination: 'MARS', remainingMs: 1e6, durationMs: 1e6, risk: 0.3 }));
}

describe('the simulated player probes the stars (Story 7.1)', () => {
  it('in Space with the ship built, sends a scout to a planet no probe is heading for while a probe slot is free', async () => {
    const { spaceMoves } = await import('../../src/sim/policy');
    const { Phase } = await import('../../src/phases/phases');
    const { PLANETS } = await import('../../src/data/planets');
    const { MAX_PROBES, launchProbe } = await import('../../src/systems/ExplorationSystem');
    const base = colony(5, 0);
    // Every exploration slot taken (Story 7.2: EXPLORE comes first), so the player probes.
    const s: GameState = { ...base, phase: Phase.SPACE, spaceship: { ...base.spaceship, level: 1 }, spaceExplorations: busy() };
    const moves = spaceMoves(s);
    expect(moves).toHaveLength(1);
    const m = moves[0];
    expect(m.kind).toBe('launchProbe');
    if (m.kind !== 'launchProbe') return;
    expect(PLANETS.map((p) => p.name)).toContain(m.destination);
    // A probe out to that planet takes it off the list.
    const out = launchProbe(s, m.destination);
    const next = spaceMoves(out)[0];
    expect(next?.kind === 'launchProbe' && next.destination).not.toBe(m.destination);
    // Every probe slot taken, or no ship, or not yet in Space: nothing.
    let full: GameState = s;
    for (let i = 0; i < MAX_PROBES; i++) full = launchProbe(full, PLANETS[i % PLANETS.length].name);
    expect(spaceMoves(full)).toEqual([]);
    expect(spaceMoves({ ...s, spaceship: { ...s.spaceship, level: 0 } })).toEqual([]);
    expect(spaceMoves({ ...s, phase: Phase.EXPANSION })).toEqual([]);
  });

  it('with no scout at home and the barracks, recruits one', async () => {
    const { spaceMoves } = await import('../../src/sim/policy');
    const { Phase } = await import('../../src/phases/phases');
    const base = colony(0, 0);
    const s: GameState = {
      ...base,
      spaceExplorations: busy(),
      phase: Phase.SPACE,
      spaceship: { ...base.spaceship, level: 1 },
      resources: { ...base.resources, workers: 10, food: 1e6 },
      buildings: { ...base.buildings, barracks: { ...base.buildings.barracks, level: 3 } },
    };
    expect(spaceMoves(s)).toEqual([{ kind: 'recruitScout' }]);
  });
});

describe('the simulated player keeps one party on a long trip (#614)', () => {
  it('with parties out but none lasting past the long-trip mark, the next goes to the farthest hidden tile', async () => {
    const { expeditionMoves, tilesToExplore } = await import('../../src/sim/policy');
    const { simBalance } = await import('../../src/data/balance/sim');
    const { Phase } = await import('../../src/phases/phases');
    const { expeditionDurationMs } = await import('../../src/systems/ExpeditionSystem');
    const c = colony(1, 5);
    // Home and its ring seen; everything else hidden, so hidden tiles lie at several distances.
    const s = { ...c, phase: Phase.EXPANSION, mapTiles: c.mapTiles.map((t) => ({ ...t, discovered: t.claimed })) };
    const near = expeditionMoves(s)[0];
    if (near.kind !== 'startExpedition') throw new Error('expected a send');
    const one = launchExpedition(s, 1, 0, at(near.x, near.y));
    expect(Math.max(...one.expeditions.map((e) => e.remainingMs))).toBeLessThan(simBalance.longTripMs);
    const next = expeditionMoves({ ...one, soldiers: { ...one.soldiers, scouts: 1 } })[0];
    if (next.kind !== 'startExpedition') throw new Error('expected a send');
    const far = Math.max(...tilesToExplore(one).map((t) => expeditionDurationMs(one, at(t.x, t.y))));
    expect(expeditionDurationMs(one, at(next.x, next.y))).toBe(far);
    // Once a long trip is out, the next goes near again.
    const two = launchExpedition({ ...one, soldiers: { ...one.soldiers, scouts: 1 } }, 1, 0, at(next.x, next.y));
    const long = { ...two, expeditions: two.expeditions.map((e, i) => (i === 1 ? { ...e, remainingMs: simBalance.longTripMs + 1 } : e)), soldiers: { ...two.soldiers, scouts: 1 } };
    const third = expeditionMoves(long)[0];
    if (third.kind !== 'startExpedition') throw new Error('expected a send');
    expect(third).toMatchObject(tilesToExplore(long)[0]);
  });
});

describe('the simulated player frees a worker to recruit a scout (#614)', () => {
  it('with no scout at home and no free worker, it takes one off a role, then recruits', async () => {
    const { expeditionMoves } = await import('../../src/sim/policy');
    const { Phase } = await import('../../src/phases/phases');
    const c = colony(1, 5);
    const s = { ...c, phase: Phase.EXPANSION, mapTiles: c.mapTiles.map((t) => ({ ...t, discovered: t.claimed })) };
    const busy = {
      ...s,
      soldiers: { ...s.soldiers, scouts: 0 },
      resources: { ...s.resources, workers: 10, food: 1e6 },
      workersAssigned: { ...s.workersAssigned, gather: 10 },
      buildings: { ...s.buildings, barracks: { ...s.buildings.barracks, level: 3 } },
    };
    expect(expeditionMoves(busy)).toEqual([{ kind: 'stepRole', role: 'gather', delta: -1 }, { kind: 'recruitScout' }]);
  });
});
