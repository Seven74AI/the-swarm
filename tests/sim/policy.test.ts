// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { defaultPolicy, wantsGalleryFromLarder, wantsLarder, wantsMandibles, wantsReinforcement, type SimMove } from '../../src/sim/policy';
import { getFoodLimit } from '../../src/systems/FoodLimit';
import { roomJobCost } from '../../src/systems/RoomJobs';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { goalFor } from '../../src/phases/transitions';
import { getNextAction } from '../../src/systems/NextAction';
import { digPoints, getAutoDigCost, nextRoom, roomCost } from '../../src/systems/Dig';
import { automationBalance } from '../../src/data/balance/automation';

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as Record<string, unknown>)) deepFreeze(v);
  }
  return o;
}

const kinds = (moves: readonly SimMove[]) => moves.map((m) => m.kind);

/** A Colony state whose goal is met but for its guard. */
function colonyWithoutGuard(): GameState {
  const base = createInitialState();
  const s: GameState = { ...base, phase: Phase.COLONY };
  const workers = goalFor(Phase.COLONY)!.conditions.find((c) => c.id === 'workers')!.target(s);
  return {
    ...s,
    resources: { ...s.resources, workers, nestCapacity: workers * 4, food: 1_000_000 },
    workersAssigned: { ...s.workersAssigned, guard: 0 },
  };
}

/** Story 3.7 (AR15): the default player policy. */
describe('defaultPolicy', () => {
  it('is pure: never changes the state and answers the same state the same way', () => {
    const s = deepFreeze(colonyWithoutGuard());
    const a = defaultPolicy(s, { taps: 5 });
    const b = defaultPolicy(s, { taps: 5 });
    expect(a).toEqual(b);
  });

  it('lays eggs in Egg Laying with the turn’s taps, and not without them', () => {
    const s = createInitialState();
    expect(defaultPolicy(s, { taps: 7 })).toContainEqual({ kind: 'layEgg', taps: 7 });
    expect(kinds(defaultPolicy(s, { taps: 0 }))).not.toContain('layEgg');
  });

  it('keeps tapping after Egg Laying while the goal still needs workers (Story 3.11)', () => {
    const s = colonyWithoutGuard();
    const short = { ...s, resources: { ...s.resources, workers: s.resources.workers - 1, eggs: 0, larvae: 0 } };
    expect(defaultPolicy(short, { taps: 7 })).toContainEqual({ kind: 'layEgg', taps: 7 });
  });

  it('stops tapping after Egg Laying once the brood covers the workers the goal lacks', () => {
    const s = colonyWithoutGuard();
    const brood = { ...s, resources: { ...s.resources, workers: s.resources.workers - 2, eggs: 1, larvae: 1 } };
    expect(kinds(defaultPolicy(brood, { taps: 7 }))).not.toContain('layEgg');
  });

  it('keeps tapping in Egg Laying whatever the brood', () => {
    const s = createInitialState();
    const brood = { ...s, resources: { ...s.resources, eggs: 10_000, larvae: 10_000 } };
    expect(defaultPolicy(brood, { taps: 7 })).toContainEqual({ kind: 'layEgg', taps: 7 });
  });

  it('presses DIG with the turn’s taps from Colony on while the nest cannot hold its brood (Story 9.2)', () => {
    const s = colonyWithoutGuard();
    const full = { ...s, resources: { ...s.resources, nestCapacity: s.resources.workers, larvae: 3 } };
    expect(defaultPolicy(full, { taps: 7 })).toContainEqual({ kind: 'dig', presses: 7 });
    expect(kinds(defaultPolicy(full, { taps: 0 }))).not.toContain('dig');
    // Room to spare: no digging.
    expect(kinds(defaultPolicy(s, { taps: 7 }))).not.toContain('dig');
    // Egg Laying has no DIG.
    expect(kinds(defaultPolicy({ ...full, phase: Phase.EGG_LAYING }, { taps: 7 }))).not.toContain('dig');
  });

  it('taps FEED while larvae wait and a room is free, no more taps than free rooms (Story 9.4)', () => {
    const s = colonyWithoutGuard();
    const waiting = { ...s, resources: { ...s.resources, larvae: 9 }, larvaPipeline: { count: 9, progress: 0 } };
    const feed = defaultPolicy(waiting, { taps: 7 }).find((m) => m.kind === 'feed');
    expect(feed).toBeDefined();
    expect(feed && feed.kind === 'feed' ? feed.taps : 0).toBeGreaterThan(0);
    // A full nest: no FEED.
    const full = { ...waiting, resources: { ...waiting.resources, nestCapacity: waiting.resources.workers } };
    expect(kinds(defaultPolicy(full, { taps: 7 }))).not.toContain('feed');
  });

  it('buys auto-dig once it can, then leaves the digging to it (Story 9.5)', () => {
    const s = colonyWithoutGuard();
    const full = { ...s, resources: { ...s.resources, nestCapacity: s.resources.workers, larvae: 3, stone: getAutoDigCost().stone }, dig: { ...s.dig, roomsByHand: automationBalance.autoDig.unlockAfterRoomsByHand } };
    expect(defaultPolicy(full, { taps: 7 })).toContainEqual({ kind: 'intent', intent: { action: 'buyAutoDig' } });
    const on = { ...full, dig: { ...full.dig, auto: true } };
    expect(kinds(defaultPolicy(on, { taps: 7 }))).not.toContain('dig');
  });

  it('stops tapping once the goal has its workers', () => {
    expect(kinds(defaultPolicy(colonyWithoutGuard(), { taps: 7 }))).not.toContain('layEgg');
  });

  it('follows the next-action rule', () => {
    const s = colonyWithoutGuard();
    const next = getNextAction(s);
    expect(next.kind).toBe('act');
    if (next.kind === 'act') expect(defaultPolicy(s, { taps: 0 })).toContainEqual({ kind: 'intent', intent: next.intent });
  });

  it('puts a worker on GUARD when the goal needs a guard', () => {
    const moves = defaultPolicy(colonyWithoutGuard(), { taps: 0 });
    expect(moves.some((m) => (m.kind === 'stepRole' || m.kind === 'moveWorkers') && ('role' in m ? m.role : m.to) === 'guard')).toBe(true);
  });

  it('leaves GUARD alone once the goal has its guard', () => {
    const s = colonyWithoutGuard();
    const guarded = { ...s, workersAssigned: { ...s.workersAssigned, guard: 1 } };
    const moves = defaultPolicy(guarded, { taps: 0 });
    expect(moves.some((m) => m.kind === 'stepRole' && m.role === 'guard')).toBe(false);
  });

  it('trains soldiers in Combat when it has none, and fights once it has an army', () => {
    const base = createInitialState();
    const s: GameState = {
      ...base,
      phase: Phase.COMBAT,
      resources: { ...base.resources, workers: 200, nestCapacity: 800, food: 1_000_000 },
      combatSoldiers: 0,
    };
    expect(kinds(defaultPolicy(s, { taps: 0 }))).toContain('trainSoldier');
    const army = { ...s, combatSoldiers: 1_000 };
    expect(kinds(defaultPolicy(army, { taps: 0 }))).toContain('fight');
  });

  it('never prestiges and never answers a decision', () => {
    const s = colonyWithoutGuard();
    for (const m of defaultPolicy(s, { taps: 3 })) {
      if (m.kind === 'intent') expect(m.intent.action).not.toMatch(/prestige|decision/i);
    }
  });
});

describe('sharper mandibles (Story 9.19)', () => {
  // A Colony nest that is full (it needs a room), dug by hand far enough for the card, with stone to spare.
  function digging(over: { taps?: number; auto?: boolean; roomsDug?: number } = {}): { s: GameState; taps: number } {
    const base = createInitialState();
    const rooms = over.roomsDug ?? 60;
    const s: GameState = {
      ...base,
      phase: Phase.COLONY,
      // Stone for a mandible level but short of auto-dig, so the policy isn't saving for auto-dig.
      resources: { ...base.resources, workers: 50, nestCapacity: 50, stone: getAutoDigCost().stone - 1, food: 1_000 },
      dig: { ...base.dig, roomsDug: rooms, roomsByHand: rooms, auto: over.auto ?? false },
    };
    return { s, taps: over.taps ?? 20 };
  }

  it('buys a level on a look where it digs by hand and the next room is more presses away than the look has taps', () => {
    const { s, taps } = digging();
    expect(nextRoom(s).presses).toBeGreaterThan(taps);
    expect(wantsMandibles(s, { taps })).toBe(true);
  });

  it('never on a look without taps, with auto-dig on or about to be bought, or with a free room', () => {
    const { s } = digging();
    expect(wantsMandibles(s, { taps: 0 })).toBe(false);
    expect(wantsMandibles(digging({ auto: true }).s, { taps: 20 })).toBe(false);
    const autoDigOpen = { ...s, dig: { ...s.dig, roomsByHand: Math.max(s.dig.roomsByHand, automationBalance.autoDig.unlockAfterRoomsByHand) }, resources: { ...s.resources, stone: Math.max(s.resources.stone, getAutoDigCost().stone) } };
    expect(wantsMandibles(autoDigOpen, { taps: 20 })).toBe(false);
    const roomy = { ...s, resources: { ...s.resources, nestCapacity: s.resources.workers * 10 } };
    expect(wantsMandibles(roomy, { taps: 20 })).toBe(false);
  });

  it("not while the next room is within this look's taps", () => {
    const { s } = digging();
    const near = { ...s, dig: { ...s.dig, progress: roomCost(s.dig.roomsDug) - 1 } };
    expect(wantsMandibles(near, { taps: nextRoom(near).presses })).toBe(false);
  });
});

describe('the DIG rhythm in the sim (Story 9.20)', () => {
  it('a run with every press at the cap digs further than one off the beat, from the same start', async () => {
    const { runSim } = await import('../../src/sim/runner');
    const { firstWeekSchedule } = await import('../../src/sim/schedule');
    const base = createInitialState();
    const start: GameState = { ...base, phase: Phase.COLONY, resources: { ...base.resources, workers: 30, nestCapacity: 30, food: 5_000 } };
    const schedule = firstWeekSchedule(1).slice(0, 1);
    const off = runSim({ state: start, seed: 1, schedule, rhythm: 'off' }).state;
    const cap = runSim({ state: start, seed: 1, schedule, rhythm: 'cap' }).state;
    expect(digPoints(cap)).toBeGreaterThan(digPoints(off));
  });
});

describe('reinforced rooms (Story 9.21)', () => {
  function crowded(larvae: number): GameState {
    const base = createInitialState();
    return {
      ...base,
      phase: Phase.COLONY,
      resources: { ...base.resources, workers: 50, nestCapacity: 50, larvae, stone: getAutoDigCost().stone - 1 },
      dig: { ...base.dig, roomsDug: 1, roomsByHand: 1, crowdedThisRun: true },
    };
  }
  it('buys a level at the start of a look that finds the nest badly crowded', () => {
    expect(wantsReinforcement(crowded(5_000), { taps: 20 })).toBe(true);
  });
  it('not on a re-ask (no taps), nor while the nest fits', () => {
    expect(wantsReinforcement(crowded(5_000), { taps: 0 })).toBe(false);
    expect(wantsReinforcement(crowded(0), { taps: 20 })).toBe(false);
  });
});

describe('a paid room-job change (Story 9.28)', () => {
  function full(over: { fresh?: number; stone?: number; plain?: boolean } = {}): GameState {
    const base = createInitialState();
    const s: GameState = {
      ...base,
      phase: Phase.COLONY,
      dig: { ...base.dig, roomsDug: 6, roomsByHand: 6 },
      roomJobs: { jobs: { ...base.roomJobs.jobs, gallery: over.plain === false ? 6 : 2 }, fresh: over.fresh ?? 0 },
      resources: { ...base.resources, workers: 10, nestCapacity: 1_000, stone: over.stone ?? 1e6 },
    };
    return { ...s, resources: { ...s.resources, food: getFoodLimit(s) } };
  }

  it('makes a plain room a Larder, for stone, once the store is full', () => {
    const s = full();
    expect(wantsLarder(s, { taps: 20 })).toBe('plain');
    expect(roomJobCost(s, 'plain', 'larder').stone).toBeGreaterThan(0);
  });

  it('not while the store has room, a fresh room could take it for free, or the stone is short; a spare Gallery when no room is plain', () => {
    const s = full();
    expect(wantsLarder({ ...s, resources: { ...s.resources, food: 0 } }, { taps: 20 })).toBeNull();
    expect(wantsLarder(full({ fresh: 1 }), { taps: 20 })).toBeNull();
    expect(wantsLarder(full({ stone: 0 }), { taps: 20 })).toBeNull();
    // No plain room: a Gallery the nest can spare (here it has room to spare) becomes the Larder…
    expect(wantsLarder(full({ plain: false }), { taps: 20 })).toBe('gallery');
    // …but never while the nest is crowded (the next room would take the Gallery back).
    const crowded = full({ plain: false });
    expect(wantsLarder({ ...crowded, resources: { ...crowded.resources, eggs: 100_000 } }, { taps: 20 })).toBeNull();
  });
});

describe('a Larder no longer needed (Story 9.28)', () => {
  it('becomes a Gallery, for stone, when crowded and the store is under half full; not otherwise', () => {
    const base = createInitialState();
    const s: GameState = {
      ...base,
      phase: Phase.COLONY,
      dig: { ...base.dig, roomsDug: 6, roomsByHand: 6 },
      roomJobs: { jobs: { ...base.roomJobs.jobs, larder: 2 }, fresh: 0 },
      resources: { ...base.resources, workers: 20, nestCapacity: 20, eggs: 5_000, stone: 1e6, food: 0 },
    };
    expect(wantsGalleryFromLarder(s, { taps: 20 })).toBe(true);
    expect(roomJobCost(s, 'larder', 'gallery').stone).toBeGreaterThan(0);
    expect(wantsGalleryFromLarder({ ...s, resources: { ...s.resources, eggs: 0 } }, { taps: 20 })).toBe(false);
    expect(wantsGalleryFromLarder({ ...s, resources: { ...s.resources, food: getFoodLimit(s) } }, { taps: 20 })).toBe(false);
    expect(wantsGalleryFromLarder(s, { taps: 0 })).toBe(false);
  });
});

describe('the simulated player keeps a goal reserve in Space (Story 11.6, decision #109)', () => {
  it('a building paid in a goal stock waits until twice its price is held; other buys go through', async () => {
    const { keepsGoalReserve } = await import('../../src/sim/policy');
    const { itemPrice } = await import('../../src/systems/NextAction');
    const base = { ...createInitialState(), phase: Phase.SPACE };
    const price = itemPrice(base, { kind: 'building', id: 'observatory' });
    const goalIds = (goalFor(Phase.SPACE)?.conditions ?? []).map((c) => c.id);
    const paidInGoal = Object.keys(price).filter((k) => goalIds.includes(k));
    expect(paidInGoal.length).toBeGreaterThan(0);
    const holding = (times: number): GameState => ({
      ...base,
      resources: { ...base.resources, ...Object.fromEntries(Object.entries(price).map(([k, v]) => [k, Math.ceil((v ?? 0) * times)])) },
    });
    expect(keepsGoalReserve(holding(1.5), { action: 'buyBuilding', id: 'observatory' })).toBe(false);
    expect(keepsGoalReserve(holding(2), { action: 'buyBuilding', id: 'observatory' })).toBe(true);
    // Not a building, or no goal stock in Expansion: as the rule says.
    expect(keepsGoalReserve(holding(0), { action: 'continuePhase' })).toBe(true);
    expect(keepsGoalReserve({ ...holding(0), phase: Phase.EXPANSION }, { action: 'buyBuilding', id: 'trail_network' })).toBe(true);
  });
});
