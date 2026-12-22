/**
 * Story 9.24 (FR69, FR61): the mess hall sets who starves first. Invariants
 * only; no balance number is restated.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import { createInitialState, type GameState } from '../../../src/state/GameState';
import { Phase } from '../../../src/phases/phases';
import { eaters, getSettlesAt, starveOrder, tickStarvation, graceMs, deathIntervalMs } from '../../../src/systems/Starvation';
import { STARVE_ORDERS, type StarveOrder } from '../../../src/data/content/starveOrders';
import { getEffects, isBuildingOpen } from '../../../src/systems/BuildingSystem';
import { BUILDING_MAX_LEVEL } from '../../../src/data/content/buildings';
import { testActions } from '../helpers/actions';
import { gameState } from '../../../src/state/gameSignal';
import { migrateSave } from '../../../src/persistence/migrations';
import type { SaveData } from '../../../src/persistence/SaveManager';
import { prestige } from '../../../src/systems/PrestigeSystem';
import { MS_PER_SEC, TICK_MS } from '../../../src/data/constants';

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
});
const initial = gameState.value;
afterEach(() => {
  vi.restoreAllMocks();
  gameState.value = initial;
});

/** A hungry Combat colony (as Story 9.16's tests): diggers and soldiers, no food, the mess hall built with `order`. */
function hungry(order: StarveOrder, o: { workers?: number; soldiers?: number; built?: boolean; seed?: number } = {}): GameState {
  const s = createInitialState();
  const workers = o.workers ?? 100;
  return {
    ...s,
    phase: Phase.COMBAT,
    seed: o.seed ?? s.seed,
    resources: { ...s.resources, workers, food: 0, nestCapacity: 10_000 },
    workersAssigned: { ...s.workersAssigned, gather: 0, dig: workers },
    combatSoldiers: o.soldiers ?? 20,
    buildings: { ...s.buildings, mess_hall: { level: o.built === false ? 0 : 1 } },
    starvation: { ...s.starvation, order },
  };
}

function starve(s: GameState, ms: number, stepMs: number = TICK_MS): GameState {
  let out = s;
  for (let done = 0; done < ms; done += stepMs) out = tickStarvation(out, Math.min(stepMs, ms - done) / MS_PER_SEC);
  return out;
}
const several = (s: GameState) => graceMs(s) + 6 * deathIntervalMs(s);

describe('the mess hall', () => {
  it('is a one-level Combat building paid in wood and stone that unlocks the choice', () => {
    expect(BUILDING_MAX_LEVEL.mess_hall).toBe(1);
    expect(getEffects('mess_hall', 1).starveOrderUnlocked).toBe(1);
    expect(getEffects('mess_hall', 0).starveOrderUnlocked).toBe(0);
    const combat = { ...createInitialState(), phase: Phase.COMBAT };
    expect(isBuildingOpen('mess_hall', combat)).toBe(true);
    expect(isBuildingOpen('mess_hall', { ...combat, phase: Phase.COLONY })).toBe(false);
  });

  it('the order holds only once it is built; before, every colony starves as they come', () => {
    expect(starveOrder(hungry('soldiers_first', { built: false }))).toBe('as_they_come');
    expect(starveOrder(hungry('soldiers_first'))).toBe('soldiers_first');
  });

  it('setStarveOrder goes through the action; refusals explain themselves', () => {
    const actions = testActions();
    gameState.value = hungry('as_they_come', { built: false });
    const locked = actions.setStarveOrder('workers_first');
    expect(!locked.ok && locked.reason).toBe('locked');
    gameState.value = hungry('as_they_come');
    expect(actions.setStarveOrder('workers_first').ok).toBe(true);
    expect(gameState.value.starvation.order).toBe('workers_first');
    const same = actions.setStarveOrder('workers_first');
    expect(!same.ok && same.reason).toBe('unavailable');
  });
});

describe('who starves first', () => {
  it('soldiers first: every death is a soldier while one would help; workers first: every death a worker', () => {
    const s = hungry('soldiers_first');
    const a = starve(s, several(s));
    expect(eaters(s) - eaters(a)).toBeGreaterThan(0);
    expect(a.starvation.starvedWorkers).toBe(0);
    const w = hungry('workers_first');
    const b = starve(w, several(w));
    expect(b.starvation.starvedSoldiers).toBe(0);
    expect(b.starvation.starvedWorkers).toBeGreaterThan(0);
  });

  it('with none of the chosen group left to help, the other group starves', () => {
    const s = hungry('soldiers_first', { soldiers: 0 });
    const a = starve(s, several(s));
    expect(a.starvation.starvedWorkers).toBeGreaterThan(0);
  });

  it('property: for every order the settling size is fed, and deaths are the same for any step length within one', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...STARVE_ORDERS), fc.integer({ min: 10, max: 200 }), fc.integer({ min: 0, max: 60 }), (order, workers, soldiers) => {
        const s = hungry(order, { workers, soldiers });
        const at = getSettlesAt(s);
        expect(at.netFoodPerSec).toBeGreaterThanOrEqual(0);
        const ms = several(s);
        const fine = starve(s, ms, TICK_MS);
        const coarse = starve(s, ms, 7 * MS_PER_SEC);
        expect(Math.abs(eaters(fine) - eaters(coarse))).toBeLessThanOrEqual(1);
      }),
      { numRuns: 40 },
    );
  });
});

describe('the mess hall among Combat purchases (Story 9.24, FR19)', () => {
  it('neither dominates nor is dominated by any item Combat sells', async () => {
    const { dominates, purchasablesIn } = await import('../helpers/choices');
    const { itemKey } = await import('../../../src/systems/NextAction');
    const s = { ...createInitialState(), phase: Phase.COMBAT };
    const all = purchasablesIn(Phase.COMBAT, s);
    const hall = all.find((r) => itemKey(r) === itemKey({ kind: 'building', id: 'mess_hall' }));
    expect(hall).toBeDefined();
    for (const other of all) {
      if (other === hall) continue;
      expect(dominates(s, hall!, other), `mess_hall over ${itemKey(other)}`).toBe(false);
      expect(dominates(s, other, hall!), `${itemKey(other)} over mess_hall`).toBe(false);
    }
  });
});

describe('where the colony settles, by order (Story 9.17 reads it)', () => {
  it('soldiers first settles with every worker kept while soldiers can go; workers first with every soldier', () => {
    const asCome = getSettlesAt(hungry('as_they_come'));
    const soldiers = getSettlesAt(hungry('soldiers_first'));
    const workers = getSettlesAt(hungry('workers_first'));
    expect(soldiers.workers).toBeGreaterThanOrEqual(asCome.workers);
    expect(workers.soldiers).toBeGreaterThanOrEqual(asCome.soldiers);
    expect(soldiers.workers).toBeGreaterThanOrEqual(workers.workers);
  });
});

describe('saves', () => {
  it('a save from before Story 9.24 gains no mess hall and the order as it was', () => {
    const v = 45;
    const gs = structuredClone(createInitialState()) as unknown as { buildings: Record<string, unknown>; starvation: Record<string, unknown> };
    delete gs.buildings.mess_hall;
    delete gs.starvation.order;
    const old: SaveData = { version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
    const m = migrateSave(old, v - 1, v).gameState;
    expect(m.buildings.mess_hall.level).toBe(0);
    expect(m.starvation.order).toBe('as_they_come');
  });

  it('prestige resets the order with the building', () => {
    const p = prestige(hungry('soldiers_first'));
    expect(p.buildings.mess_hall.level).toBe(0);
    expect(p.starvation.order).toBe('as_they_come');
  });
});
