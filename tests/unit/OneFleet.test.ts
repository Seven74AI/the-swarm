/**
 * Story 7.2 (FR49, UX-DR45, decision #89): ships and planets work as one
 * fleet. The colony ship's levels are the fleet; explorations and probes go
 * somewhere, take hours, and come back with whole loot for any step length.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createActions, type Actions } from '../../src/actions';
import { EventBus } from '../../src/engine/EventBus';
import { processTick } from '../../src/engine/processTick';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { BattleSystem } from '../../src/systems/BattleSystem';
import { MapSystem } from '../../src/systems/MapSystem';
import { TerritorySystem } from '../../src/systems/TerritorySystem';
import { gameState } from '../../src/state/gameSignal';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { PLANETS } from '../../src/data/planets';
import { spaceBalance } from '../../src/data/balance/space';
import { HOUR_MS, TICK_MS } from '../../src/data/constants';
import { MAX_SHIP_LEVEL, buildShip, getShipCost, shipName, upgradeShip } from '../../src/systems/SpaceshipSystem';
import { explorationLengthMs, resolveExploration } from '../../src/systems/ExplorationSystem';
import { migrateSave } from '../../src/persistence/migrations';
import { fixedRng } from './helpers/rng';

const SPACE_KEYS = ['voidCrystals', 'antimatter', 'darkMatter'] as const;

function inSpace(level = 1, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase: Phase.SPACE,
    spaceship: { ...s.spaceship, level },
    soldiers: { ...s.soldiers, scouts: 5 },
    ...over,
  };
}

function step(state: GameState, dtSec: number, bus = new EventBus()): GameState {
  return processTick(state, new ResourceSystem(bus), new SoldierSystem(bus), new MapSystem(), new TerritorySystem(), bus, dtSec);
}

/** `ms` of play as one step, or as `parts` equal steps. */
function play(state: GameState, ms: number, parts = 1): GameState {
  let s = state;
  for (let i = 0; i < parts; i++) s = step(s, ms / parts / 1000);
  return s;
}

let bus: EventBus;
let actions: Actions;

beforeEach(() => {
  bus = new EventBus();
  actions = createActions({
    bus,
    resourceSystem: new ResourceSystem(bus),
    soldierSystem: new SoldierSystem(bus),
    battleSystem: new BattleSystem(bus),
    territorySystem: new TerritorySystem(),
  });
});

afterEach(() => {
  gameState.value = createInitialState();
});

describe('the colony ship is the fleet', () => {
  it('its levels are the fleet ships, each with a name and a whole price from the space balance', () => {
    expect(MAX_SHIP_LEVEL).toBe(spaceBalance.ship.levels.length);
    const names = spaceBalance.ship.levels.map((_, i) => shipName(i + 1));
    expect(names).toEqual(['SCOUT SHIP', 'CRUISER', 'CAPITAL SHIP']);
    for (let level = 0; level < MAX_SHIP_LEVEL; level++) {
      for (const n of Object.values(getShipCost(level))) expect(Number.isInteger(n) && n >= 0).toBe(true);
    }
  });

  it('the first ship costs no space resource, so it never waits on Space (FR49)', () => {
    const first = getShipCost(0);
    for (const k of SPACE_KEYS) expect(first[k]).toBe(0);
  });

  it('building and upgrading pay the level’s price and stop at the top level', () => {
    const rich = (s: GameState): GameState => ({ ...s, resources: { ...s.resources, food: 1e7, wood: 1e7, stone: 1e7, nectar: 1e7, voidCrystals: 1e7, antimatter: 1e7, darkMatter: 1e7 } });
    let s = buildShip(rich(inSpace(0)));
    expect(s.spaceship.level).toBe(1);
    expect(buildShip(s)).toBe(s);
    while (s.spaceship.level < MAX_SHIP_LEVEL) {
      const before = s;
      s = upgradeShip(s);
      expect(s.spaceship.level).toBe(before.spaceship.level + 1);
      const cost = getShipCost(before.spaceship.level);
      for (const k of SPACE_KEYS) expect(s.resources[k]).toBe(before.resources[k] - cost[k]);
      expect(s.spaceship.maxFuel).toBeGreaterThan(before.spaceship.maxFuel);
    }
    expect(upgradeShip(s)).toBe(s);
  });

  it('no legacy fleet is left in the state', () => {
    expect('spaceships' in createInitialState()).toBe(false);
  });
});

describe('the v53 → v54 migration removes the legacy fleet', () => {
  const legacy = (status: string) => ({
    id: 'ship_1', type: 'cruiser', level: 2, fuel: 0, maxFuel: 100, status, missionTicksRemaining: 40, destinationName: 'MARS',
  });

  function save(gs: Record<string, unknown>) {
    return { version: 53, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
  }

  it('drops the fleet and refunds a mission in flight as whole loot', () => {
    const before = { ...createInitialState(), spaceships: [legacy('exploring'), legacy('idle')] } as unknown as Record<string, unknown>;
    const out = migrateSave(save(before), 53, 54);
    const gs = out.gameState as unknown as Record<string, unknown> & GameState;
    expect(out.version).toBe(54);
    expect('spaceships' in gs).toBe(false);
    const r0 = (before as unknown as GameState).resources;
    const gained = SPACE_KEYS.reduce((n, k) => n + gs.resources[k] - r0[k], 0);
    expect(gained).toBeGreaterThan(0);
    for (const k of SPACE_KEYS) {
      expect(Number.isInteger(gs.resources[k])).toBe(true);
      expect(gs.resources[k]).toBeGreaterThanOrEqual(r0[k]);
    }
  });

  it('an idle fleet refunds nothing, and a ship above the top level is brought down to it', () => {
    const s = createInitialState();
    const before = { ...s, spaceship: { ...s.spaceship, level: 5 }, spaceships: [legacy('idle')] } as unknown as Record<string, unknown>;
    const gs = migrateSave(save(before), 53, 54).gameState;
    expect(gs.resources.voidCrystals).toBe(s.resources.voidCrystals);
    expect(gs.spaceship.level).toBe(MAX_SHIP_LEVEL);
  });
});

describe('EXPLORE a planet (actions.explore)', () => {
  const MARS = 'MARS';

  it('needs the ship, a planet that exists and a free slot', () => {
    let s = gameState.value = inSpace(0);
    expect(actions.explore(MARS)).toEqual({ ok: false, reason: 'locked' });
    expect(gameState.value).toBe(s);
    s = gameState.value = inSpace(1);
    expect(actions.explore('NOWHERE')).toEqual({ ok: false, reason: 'unknown_id' });
    expect(gameState.value).toBe(s);
    for (let i = 0; i < spaceBalance.explorationSlots; i++) expect(actions.explore(MARS).ok).toBe(true);
    s = gameState.value;
    expect(actions.explore(MARS)).toEqual({ ok: false, reason: 'slots_full' });
    expect(gameState.value).toBe(s);
  });

  it('takes hours, longer for a farther planet and never longer on a better ship', () => {
    const s = inSpace(1);
    const byDistance = [...PLANETS].sort((a, b) => (spaceBalance.distance[a.name] ?? 0) - (spaceBalance.distance[b.name] ?? 0));
    const lengths = byDistance.map((p) => explorationLengthMs(s, p.name));
    for (const ms of lengths) expect(ms).toBeGreaterThanOrEqual(HOUR_MS);
    for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThanOrEqual(lengths[i - 1]);
    for (let level = 2; level <= MAX_SHIP_LEVEL; level++) {
      expect(explorationLengthMs(inSpace(level), MARS)).toBeLessThanOrEqual(explorationLengthMs(inSpace(level - 1), MARS));
    }
  });

  it('comes back on its own with whole loot of the planet’s resource, the same for any step length', () => {
    gameState.value = inSpace(1);
    expect(actions.explore('EUROPA').ok).toBe(true);
    const out = gameState.value;
    const ms = out.spaceExplorations[0].remainingMs + TICK_MS;
    const one = play(out, ms, 1);
    const many = play(out, ms, 40);
    expect(one.spaceExplorations).toHaveLength(0);
    expect(many.spaceExplorations).toHaveLength(0);
    for (const k of SPACE_KEYS) {
      expect(Number.isInteger(one.resources[k])).toBe(true);
      expect(one.resources[k]).toBe(many.resources[k]);
    }
  });

  it('a full return brings the planet’s resource, scaled by the ship', () => {
    const at = (level: number) => {
      const s = inSpace(level);
      gameState.value = s;
      actions.explore('EUROPA');
      const out = gameState.value;
      return resolveExploration(out, out.spaceExplorations[0], fixedRng(0.99)).resources.voidCrystals - s.resources.voidCrystals;
    };
    expect(at(1)).toBeGreaterThan(0);
    expect(at(MAX_SHIP_LEVEL)).toBeGreaterThan(at(1));
  });

  it('shows a result sheet like an expedition’s: the event carries the result and the loot', () => {
    gameState.value = inSpace(1);
    actions.explore('MARS');
    const out = gameState.value;
    const seen: { result: string; destination: string }[] = [];
    const b = new EventBus();
    b.subscribe('exploration_return', (e) => seen.push(e));
    step(out, (out.spaceExplorations[0].remainingMs + TICK_MS) / 1000, b);
    expect(seen).toHaveLength(1);
    expect(['success', 'partial', 'failure']).toContain(seen[0].result);
    expect(seen[0].destination).toBe('MARS');
  });
});

describe('probes come back (actions.launchProbe)', () => {
  it('a probe resolves after its trip: its scout comes home, the planet is discovered and survey data rises', () => {
    gameState.value = inSpace(1);
    expect(actions.launchProbe('SATURN').ok).toBe(true);
    const out = gameState.value;
    expect(out.soldiers.scouts).toBe(4);
    const ms = out.spaceProbes[0].remainingMs + TICK_MS;
    for (const back of [play(out, ms, 1), play(out, ms, 30)]) {
      expect(back.spaceProbes).toHaveLength(0);
      expect(back.soldiers.scouts).toBe(5);
      expect(back.discoveredPlanets).toContain('SATURN');
      expect(back.resources.surveyData).toBeGreaterThan(out.resources.surveyData);
    }
  });

  it('a probe still out is not back early', () => {
    gameState.value = inSpace(1);
    actions.launchProbe('SATURN');
    const out = gameState.value;
    const half = play(out, out.spaceProbes[0].remainingMs / 2, 4);
    expect(half.spaceProbes).toHaveLength(1);
    expect(half.soldiers.scouts).toBe(4);
  });
});

describe('the simulated player explores (Story 7.2)', () => {
  it('in Space with the ship built and a slot free, EXPLOREs before it probes', async () => {
    const { spaceMoves } = await import('../../src/sim/policy');
    const moves = spaceMoves(inSpace(1));
    expect(moves[0]?.kind).toBe('explore');
  });
});

describe('scouts out on a probe count toward the scout target (Story 7.2)', () => {
  it('a probe’s scout is counted while it is out, so its return never passes the target', async () => {
    const { automationCount } = await import('../../src/systems/AutomationTargets');
    const s = inSpace(1);
    gameState.value = s;
    actions.launchProbe('MARS');
    expect(automationCount(gameState.value, 'scout')).toBe(automationCount(s, 'scout'));
  });
});
