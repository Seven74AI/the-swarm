/**
 * Story 9.21 (FR67, FR60): reinforced rooms hold more before they crowd.
 * Invariants only; values come from `data/balance/reinforce.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { buyReinforcement, canBuyReinforcement, getReinforceCost, isReinforceOpen, reinforcedSpace } from '../../../src/systems/Reinforce';
import { effectiveCapacity, getCrowding, roomSpace } from '../../../src/systems/Crowding';
import { roomJobRefusal } from '../../../src/systems/RoomJobs';
import { freeRooms } from '../../../src/systems/Brood';
import { reinforceBalance } from '../../../src/data/balance/reinforce';
import { digBalance } from '../../../src/data/balance/dig';
import { ResourceSystem } from '../../../src/systems/ResourceSystem';
import { EventBus } from '../../../src/engine/EventBus';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { testActions } from '../helpers/actions';
import { gameState } from '../../../src/state/gameSignal';
import { isItemAffordable, listItems, itemEffects } from '../../../src/systems/NextAction';
import { migrateSave } from '../../../src/persistence/migrations';
import type { SaveData } from '../../../src/persistence/SaveManager';
import { prestige } from '../../../src/systems/PrestigeSystem';
import { createInitialState, type GameState } from '../../../src/state/GameState';

const B = reinforceBalance;
const initial = gameState.value;
afterEach(() => {
  gameState.value = initial;
});

const colony = (over: { level?: number; crowded?: boolean; rooms?: number; stone?: number; workers?: number; larvae?: number } = {}): GameState => {
  const rooms = over.rooms ?? 20;
  return makeState({
    phase: Phase.COLONY,
    resources: { workers: over.workers ?? 10, larvae: over.larvae ?? 0, stone: over.stone ?? 0, nestCapacity: 25 + rooms * digBalance.roomSize },
    dig: { roomsDug: rooms, progress: 0, carry: 0, roomsByHand: rooms, auto: false, mandibles: 0, reinforced: over.level ?? 0, crowdedThisRun: over.crowded ?? true },
  });
};

describe('the reinforcement card', () => {
  it('opens from Colony on, once the nest has been crowded this run, below the last level', () => {
    expect(isReinforceOpen(colony())).toBe(true);
    expect(isReinforceOpen(colony({ crowded: false }))).toBe(false);
    expect(isReinforceOpen({ ...colony(), phase: Phase.EGG_LAYING })).toBe(false);
    expect(isReinforceOpen(colony({ level: B.maxLevel }))).toBe(false);
  });

  it('is paid in stone, each level more than the last', () => {
    for (let level = 0; level < B.maxLevel - 1; level++) {
      expect(Object.keys(getReinforceCost(level))).toEqual(['stone']);
      expect(getReinforceCost(level + 1).stone).toBeGreaterThan(getReinforceCost(level).stone);
    }
  });

  it('buying takes the stone and adds a level, through the action; refusals explain themselves', () => {
    const actions = testActions();
    const price = getReinforceCost(0).stone;
    gameState.value = colony({ stone: price - 1 });
    const poor = actions.reinforceRooms();
    expect(!poor.ok && poor.reason).toBe('cannot_afford');
    gameState.value = colony({ crowded: false, stone: price });
    const locked = actions.reinforceRooms();
    expect(!locked.ok && locked.reason).toBe('locked');
    gameState.value = colony({ level: B.maxLevel, stone: price * 100 });
    const maxed = actions.reinforceRooms();
    expect(!maxed.ok && maxed.reason).toBe('max_level');
    gameState.value = colony({ stone: price + 2 });
    expect(actions.reinforceRooms().ok).toBe(true);
    expect(gameState.value.dig.reinforced).toBe(1);
    expect(gameState.value.resources.stone).toBe(2);
  });

  it('is an item the next-action rule knows, with its effect as data', () => {
    expect(listItems()).toContainEqual({ kind: 'reinforce' });
    const s = colony({ stone: getReinforceCost(0).stone });
    expect(isItemAffordable(s, { kind: 'reinforce' })).toBe(true);
    expect(Object.values(itemEffects(s, { kind: 'reinforce' }) ?? {}).every((v) => v > 0)).toBe(true);
  });

  it('pure: buying never writes the state given', () => {
    const s = colony({ stone: getReinforceCost(0).stone });
    const before = structuredClone(s);
    expect(canBuyReinforcement(s)).toBe(true);
    buyReinforcement(s);
    expect(s).toEqual(before);
  });
});

describe('room space and capacity', () => {
  it('property: crowding never rises after a purchase, and capacity is the same before and after', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: B.maxLevel - 1 }), fc.integer({ min: 0, max: 400 }), fc.integer({ min: 0, max: 5_000 }), (level, rooms, larvae) => {
        const low = colony({ level, rooms, larvae, workers: 25 + rooms * digBalance.roomSize });
        const high = { ...low, dig: { ...low.dig, reinforced: level + 1 } };
        expect(getCrowding(high).multiplier).toBeGreaterThanOrEqual(getCrowding(low).multiplier);
        expect(roomSpace(high)).toBeGreaterThanOrEqual(roomSpace(low));
        expect(effectiveCapacity(high)).toBe(effectiveCapacity(low));
        expect(freeRooms(high)).toBe(freeRooms(low));
        expect(Number.isInteger(reinforcedSpace(high))).toBe(true);
      }),
    );
  });

  it('the checks that cap workers read capacity, not the reinforced room space', () => {
    // A nest exactly at capacity, with a Gallery to take away: reinforcement may not let a worker lose a room.
    const base = colony({ level: B.maxLevel, rooms: 50 });
    const full: GameState = { ...base, roomJobs: { jobs: { ...base.roomJobs.jobs, gallery: 1 }, fresh: 0 }, resources: { ...base.resources, stone: 1e9 } };
    const atCap = { ...full, resources: { ...full.resources, workers: effectiveCapacity(full) } };
    expect(roomSpace(atCap)).toBeGreaterThan(effectiveCapacity(atCap));
    expect(roomJobRefusal(atCap, 'gallery', 'plain')).toBe('at_capacity');
  });
});

describe('crowded this run', () => {
  it('the tick sets it once crowding bites, and never clears it', () => {
    const system = new ResourceSystem(new EventBus());
    const roomy = colony({ crowded: false });
    expect(system.tick(roomy, undefined, 1).dig.crowdedThisRun).toBe(false);
    const packed = colony({ crowded: false, larvae: 10_000 });
    const after = system.tick(packed, undefined, 1);
    expect(after.dig.crowdedThisRun).toBe(true);
    expect(system.tick({ ...after, resources: { ...after.resources, larvae: 0 } }, undefined, 1).dig.crowdedThisRun).toBe(true);
  });
});

describe('saves', () => {
  it('a new game starts unreinforced and never crowded', () => {
    expect(createInitialState().dig.reinforced).toBe(0);
    expect(createInitialState().dig.crowdedThisRun).toBe(false);
  });

  it('a save from before Story 9.21 gains the level at 0 and the flag unset', () => {
    const v = 42;
    const gs = structuredClone(createInitialState()) as unknown as { dig: Record<string, unknown> };
    delete gs.dig.reinforced;
    delete gs.dig.crowdedThisRun;
    const old: SaveData = { version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
    const dig = migrateSave(old, v - 1, v).gameState.dig;
    expect(dig.reinforced).toBe(0);
    expect(dig.crowdedThisRun).toBe(false);
  });

  it('prestige resets both with the run', () => {
    const after = prestige(colony({ level: B.maxLevel, crowded: true }));
    expect(after.dig.reinforced).toBe(0);
    expect(after.dig.crowdedThisRun).toBe(false);
  });
});
