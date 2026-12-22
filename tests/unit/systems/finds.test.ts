/**
 * Story 9.22 (FR68): digging turns up finds. Invariants only; values come from
 * `data/balance/finds.ts`, kinds from `data/content/finds.ts`.
 */
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { findsBetween, rollFind, totalFinds } from '../../../src/systems/Finds';
import { FIND_KINDS, findLine } from '../../../src/data/content/finds';
import { findBalance } from '../../../src/data/balance/finds';
import { addDigPoints, digPress, roomCost } from '../../../src/systems/Dig';
import { getFoodLimit } from '../../../src/systems/FoodLimit';
import { ResourceSystem } from '../../../src/systems/ResourceSystem';
import { EventBus } from '../../../src/engine/EventBus';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { migrateSave } from '../../../src/persistence/migrations';
import type { SaveData } from '../../../src/persistence/SaveManager';
import { prestige } from '../../../src/systems/PrestigeSystem';
import { createInitialState, type GameState } from '../../../src/state/GameState';

const COMBAT_DROPS = ['silk', 'chitin', 'venom'];

const colony = (over: { seed?: number; rooms?: number; food?: number } = {}): GameState =>
  makeState({
    phase: Phase.COLONY,
    seed: over.seed ?? 1,
    resources: { workers: 5, food: over.food ?? 0 },
    dig: { roomsDug: over.rooms ?? 0, progress: 0, carry: 0, roomsByHand: 0, auto: false, mandibles: 0, reinforced: 0, crowdedThisRun: false },
  });

/** Open `n` rooms in one call. */
function open(s: GameState, n: number): GameState {
  let points = 0;
  for (let i = 0; i < n; i++) points += roomCost(s.dig.roomsDug + i);
  return addDigPoints(s, points - s.dig.progress);
}

describe('the find table', () => {
  it('has at least four kinds, none a combat drop, each with its line', () => {
    expect(FIND_KINDS.length).toBeGreaterThanOrEqual(4);
    for (const k of FIND_KINDS) {
      expect(COMBAT_DROPS).not.toContain(findBalance.kinds[k].resource);
      expect(findLine(k, 7)).toMatch(/7/);
    }
  });
});

describe('rolling a find', () => {
  it('is fixed by the seed, the run and the room: the same keys, the same find', () => {
    const s = colony({ seed: 42 });
    for (let room = 0; room < 50; room++) expect(rollFind(s, room)).toEqual(rollFind(structuredClone(s), room));
  });

  it('property: a find is whole, positive and grows with the room number; about chancePercent of rooms have one', async () => {
    let found = 0;
    const rooms = 2_000;
    for (let room = 0; room < rooms; room++) {
      const f = rollFind(colony({ seed: 7 }), room);
      if (!f) continue;
      found += 1;
      expect(Number.isInteger(f.amount)).toBe(true);
      expect(f.amount).toBeGreaterThan(0);
    }
    const share = (found * 100) / rooms;
    expect(share).toBeGreaterThan(findBalance.chancePercent / 2);
    expect(share).toBeLessThan(findBalance.chancePercent * 2);
    await fc.assert(
      fc.property(fc.constantFrom(...FIND_KINDS), fc.integer({ min: 0, max: 500 }), (kind, room) => {
        expect(findBalance.amount(kind, room + 1)).toBeGreaterThanOrEqual(findBalance.amount(kind, room));
      }),
    );
  });
});

describe('finds land when rooms open', () => {
  it('one roll per room opened, even when one call opens several: the same finds as opening them one by one', () => {
    const s = colony({ seed: 3 });
    const together = open(s, 30);
    let apart = s;
    for (let i = 0; i < 30; i++) apart = open(apart, 1);
    expect(together.finds).toEqual(apart.finds);
    expect(together.resources).toEqual(apart.resources);
    expect(totalFinds(together)).toBe(findsBetween(s, together).length);
  });

  it('adds each find at once to its resource, and counts it by kind', () => {
    const s = colony({ seed: 5 });
    const after = open(s, 40);
    const found = findsBetween(s, after);
    expect(found.length).toBeGreaterThan(0);
    for (const k of FIND_KINDS) expect(after.finds.counts[k]).toBe(found.filter((f) => f.kind === k).length);
    const res = findBalance.kinds[found[0].kind].resource;
    if (res !== 'food') expect(after.resources[res]).toBeGreaterThan(s.resources[res]);
    expect(after.finds.last?.room).toBe(found.at(-1)?.room);
  });

  it('food from a find stops at the food limit; the rest is counted lost', () => {
    // A store already at its limit: every food find is lost, all of it counted.
    const s = colony({ seed: 9 });
    const full = { ...s, resources: { ...s.resources, food: getFoodLimit(open(s, 200)) + 10 } };
    const after = open(full, 200);
    const food = findsBetween(full, after).filter((f) => findBalance.kinds[f.kind].resource === 'food');
    expect(food.length).toBeGreaterThan(0);
    expect(after.resources.food).toBe(full.resources.food);
    expect(after.foodLostAtLimit - full.foodLostAtLimit).toBe(food.reduce((a, f) => a + f.amount, 0));
  });

  it('the same finds by a press, the diggers or in long steps: a room\'s find never depends on how it opened', () => {
    const s = colony({ seed: 11 });
    const near = { ...s, dig: { ...s.dig, progress: roomCost(0) - 1 } };
    expect(digPress(near).finds).toEqual(open(s, 1).finds);
    const diggers = { ...s, workersAssigned: { ...s.workersAssigned, dig: 50 }, resources: { ...s.resources, workers: 50 } };
    const system = new ResourceSystem(new EventBus());
    const long = system.tick(diggers, undefined, 6 * 3_600);
    let short = diggers;
    for (let i = 0; i < 6; i++) short = system.tick(short, undefined, 3_600);
    // However the rooms came (crowding can shift how many a step digs), each run's finds are exactly its rooms' rolls.
    for (const run of [long, short]) {
      const rolled = findsBetween(diggers, run);
      for (const k of FIND_KINDS) expect(run.finds.counts[k]).toBe(rolled.filter((f) => f.kind === k).length);
    }
    const fewer = long.dig.roomsDug < short.dig.roomsDug ? long : short;
    expect(findsBetween(diggers, fewer)).toEqual(findsBetween(diggers, long.dig.roomsDug < short.dig.roomsDug ? short : long).slice(0, findsBetween(diggers, fewer).length));
  });

  it('a room_opened event carries the finds of the rooms it opened', () => {
    const bus = new EventBus();
    const seen: unknown[] = [];
    bus.subscribe('room_opened', (p) => seen.push(p.finds ?? []));
    const s = colony({ seed: 5 });
    const diggers = { ...s, workersAssigned: { ...s.workersAssigned, dig: 50 }, resources: { ...s.resources, workers: 50 } };
    const after = new ResourceSystem(bus).tick(diggers, undefined, 24 * 3_600);
    expect(seen.flat()).toEqual(findsBetween(diggers, after));
  });
});

describe('saves', () => {
  it('a new game starts with no finds', () => {
    expect(totalFinds(createInitialState())).toBe(0);
    expect(createInitialState().finds.last).toBeNull();
  });

  it('a save from before Story 9.22 gains the counts at zero', () => {
    const v = 43;
    const gs = structuredClone(createInitialState()) as unknown as Record<string, unknown>;
    delete gs.finds;
    const old: SaveData = { version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
    const migrated = migrateSave(old, v - 1, v).gameState;
    expect(totalFinds(migrated)).toBe(0);
    expect(migrated.finds.last).toBeNull();
  });

  it('prestige resets them with the run', () => {
    expect(totalFinds(prestige(open(colony({ seed: 5 }), 40)))).toBe(0);
  });
});

describe('the tick credits what the diggers turn up (Story 9.22)', () => {
  it('wood and nectar rise by exactly the finds of the rooms the diggers opened, with no other income', () => {
    const base = colony({ seed: 21 });
    // Everyone digs: no gatherers or foragers, so nothing else brings wood or nectar in (diggers do bring stone).
    const diggers: GameState = { ...base, workersAssigned: { ...base.workersAssigned, dig: 80 }, resources: { ...base.resources, workers: 80, food: 1e6 } };
    const after = new ResourceSystem(new EventBus()).tick(diggers, undefined, 24 * 3_600);
    const found = findsBetween(diggers, after);
    for (const r of ['wood', 'nectar'] as const) {
      const fromFinds = found.filter((f) => findBalance.kinds[f.kind].resource === r).reduce((a, f) => a + f.amount, 0);
      expect(after.resources[r] - diggers.resources[r], r).toBe(fromFinds);
    }
    expect(found.some((f) => ['wood', 'nectar'].includes(findBalance.kinds[f.kind].resource))).toBe(true);
  });

  it('a food find into a full store is told as lost', () => {
    const s = colony({ seed: 9 });
    const full = { ...s, resources: { ...s.resources, food: getFoodLimit(open(s, 200)) + 10 } };
    const told = findsBetween(full, open(full, 200)).filter((f) => findBalance.kinds[f.kind].resource === 'food');
    expect(told.length).toBeGreaterThan(0);
    expect(told.every((f) => f.lost === true)).toBe(true);
    expect(findLine(told[0].kind, told[0].amount, true)).not.toMatch(/\+/);
  });
});
