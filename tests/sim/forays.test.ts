/**
 * Story 10.2 (decision #97): the simulated player sends forays, and a measured
 * check-in waits for a foray it sent that is due back soon, then ends once the
 * pool is spent. Invariants only.
 */
import { describe, it, expect } from 'vitest';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { territoryBalance } from '../../src/data/balance/territory';
import { forayBalance } from '../../src/data/balance/forays';
import { simBalance } from '../../src/data/balance/sim';
import { Phase } from '../../src/phases/phases';
import { defaultPolicy, forayStaffMoves, forayToSend } from '../../src/sim/policy';
import { runSim } from '../../src/sim/runner';
import type { PlayerPolicy } from '../../src/sim/policy';
import { forayPoolReport } from '../../src/sim/report';
import { pacingTargets } from '../../src/data/balance/pacing';
import type { CheckInRecord } from '../../src/sim/probes';
import { DAY_MS, HOUR_MS } from '../../src/data/constants';

const at = (x: number, y: number) => y * 8 + x;
const HOME = territoryBalance.home;
const MEADOW = at(HOME.x + 1, HOME.y);
const FOREST = at(HOME.x - 1, HOME.y);

/** An Expansion colony with two worked outposts, a full pool, nothing else to do (no free worker, no food for a claim). */
function colony(over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, discovered: true }));
  tiles[at(HOME.x, HOME.y)] = { ...tiles[at(HOME.x, HOME.y)], type: TileType.MEADOW, claimed: true };
  tiles[MEADOW] = { ...tiles[MEADOW], type: TileType.MEADOW, claimed: true, posted: 20 };
  tiles[FOREST] = { ...tiles[FOREST], type: TileType.FOREST, claimed: true, posted: 20 };
  return {
    ...s,
    phase: Phase.EXPANSION,
    mapTiles: tiles,
    territory: { ...s.territory, ownedTiles: 3 },
    resources: { ...s.resources, workers: 40, nestCapacity: 1e6, food: 0, wood: 0 },
    ...over,
  };
}

describe('the simulated player sends forays (Story 10.2)', () => {
  it('sends one when it has a charge and none is out, never more than are posted', () => {
    const s = colony();
    const f = forayToSend(s)!;
    expect(f).not.toBeNull();
    expect(f.party).toBeGreaterThan(0);
    expect(f.party).toBeLessThanOrEqual(s.mapTiles[at(f.x, f.y)].posted ?? 0);
    expect(defaultPolicy(s, { taps: 0 })).toContainEqual({ kind: 'sendForay', ...f });
    expect(forayToSend({ ...s, forays: { ...s.forays, charges: 0 } })).toBeNull();
    expect(forayToSend({ ...s, phase: Phase.COMBAT })).toBeNull();
  });

  it('staffs an outpost from a role when every worker has a job and none is posted', () => {
    const base = colony();
    const tiles = base.mapTiles.map((t) => ({ ...t, posted: 0 }));
    const busy = { ...base, mapTiles: tiles, workersAssigned: { ...base.workersAssigned, gather: 40 } };
    expect(forayToSend(busy)).toBeNull();
    const moves = forayStaffMoves(busy);
    expect(moves.map((m) => m.kind)).toEqual(['stepRole', 'postWorkers']);
    expect(defaultPolicy(busy, { taps: 0 })).toEqual(expect.arrayContaining(moves));
    // Nothing to staff with a charge spent or an outpost already worked.
    expect(forayStaffMoves({ ...busy, forays: { ...busy.forays, charges: 0 } })).toEqual([]);
    expect(forayStaffMoves(base)).toEqual([]);
  });

  it('sends it where the next claim lacks most', () => {
    const lacksWood = colony({ resources: { ...colony().resources, food: 1e9, wood: 0 } });
    const f = forayToSend(lacksWood)!;
    expect(at(f.x, f.y)).toBe(FOREST);
  });
});

/** A player who only sends forays, so the runner's wait rule is all that keeps a check-in going. */
const forayOnly: PlayerPolicy = (s) => {
  const f = forayToSend(s);
  return f ? [{ kind: 'sendForay', ...f }] : [];
};

describe('a measured check-in waits for its forays, then stops (Story 10.2)', () => {
  it('lasts about as long as the pool takes to spend, and no longer than the ceiling', () => {
    const ceiling = 5 * 60_000;
    const r = runSim({ state: colony(), seed: 1, policy: forayOnly, schedule: [{ awayMs: 0, activeMs: ceiling, untilIdle: true }] });
    const c = r.probes.checkIns[0];
    // Every charge was spent in the check-in, one trip after another.
    expect(c.byAction.sendForay).toBe(forayBalance.maxCharges);
    expect(c.activeMs).toBeGreaterThanOrEqual((forayBalance.maxCharges - 1) * forayBalance.tripMs);
    expect(c.activeMs).toBeLessThan(ceiling);
    expect(r.state.forays.charges).toBe(0);
  });

  it('never waits for a trip that is due back later than the wait', () => {
    const base = colony();
    const long = { ...base, forays: { charges: 0, refillMs: 0, out: { id: 'foray_1', target: MEADOW, party: 5, remainingMs: simBalance.waitForReturnMs + HOUR_MS, durationMs: HOUR_MS } }, nextIds: { ...base.nextIds, foray: 2 } };
    const r = runSim({ state: long, seed: 1, policy: forayOnly, schedule: [{ awayMs: 0, activeMs: 5 * 60_000, untilIdle: true }] });
    expect(r.probes.checkIns[0].activeMs).toBeLessThanOrEqual(simBalance.activeStepMs);
  });
});

describe('the foray pool report (Story 10.2)', () => {
  const rec = (i: number, over: Partial<CheckInRecord>) => ({ index: i, startMs: 8 * DAY_MS + i * HOUR_MS, activeMs: 1, byAction: {}, forayPoolFull: false, ...over }) as unknown as CheckInRecord;
  const bounds = pacingTargets.forayPool;

  it('fails a pool never full on arrival, passes one that refills, and ignores the first week', () => {
    const never = [rec(0, {}), rec(1, {})];
    expect(forayPoolReport(never, 7, bounds).verdict).toBe('fail');
    const refills = [rec(0, { forayPoolFull: true, byAction: { sendForay: 6 } }), rec(1, { forayPoolFull: true, byAction: { sendForay: 6 } })];
    const r = forayPoolReport(refills, 7, bounds);
    expect(r.verdict).toBe('pass');
    expect(r.medianSent).toBeGreaterThan(0);
    expect(forayPoolReport([rec(0, { startMs: DAY_MS })], 7, bounds).verdict).toBe('open');
  });
});

describe('the simulated player reaches near space (Story 10.4)', async () => {
  const { spaceForayToSend } = await import('../../src/sim/policy');
  const { spaceForayResource } = await import('../../src/systems/Forays');
  it('in Space with the ship, sends its foray to a planet whose resource the goal lacks', async () => {
    const s = { ...colony(), phase: Phase.SPACE, spaceship: { ...colony().spaceship, level: 1 } };
    const f = spaceForayToSend(s)!;
    expect(f).not.toBeNull();
    // The planet brings the resource the goal lacks most (as `planetToExplore` reads it).
    const { SPACE_TO_TRANSCENDENCE } = await import('../../src/phases/transitions');
    const lack = SPACE_TO_TRANSCENDENCE.conditions
      .map((c) => ({ id: c.id, missing: (c.target(s) - c.current(s)) / c.target(s) }))
      .sort((a, b) => b.missing - a.missing)[0].id;
    expect(spaceForayResource(f.planet)).toBe(lack);
    expect(defaultPolicy(s, { taps: 0 })).toContainEqual({ kind: 'sendSpaceForay', ...f });
    expect(spaceForayToSend(colony())).toBeNull();
  });
});

describe('the simulated player keeps one exploration on a long trip (#614)', async () => {
  const { spaceMoves, planetToExplore } = await import('../../src/sim/policy');
  const { explorationLengthMs, launchExploration } = await import('../../src/systems/ExplorationSystem');
  const { PLANETS } = await import('../../src/data/planets');
  it('with explorations out but none lasting past the long-trip mark, the next goes where the trip is longest', () => {
    const base = { ...colony(), phase: Phase.SPACE, spaceship: { ...colony().spaceship, level: 1 } };
    const first = planetToExplore(base)!;
    const one = launchExploration(base, first);
    expect(Math.max(...one.spaceExplorations.map((e) => e.remainingMs))).toBeLessThan(simBalance.longTripMs);
    const move = spaceMoves(one)[0];
    expect(move.kind).toBe('explore');
    const longest = Math.max(...PLANETS.map((p) => explorationLengthMs(one, p.name)));
    if (move.kind !== 'explore') throw new Error('expected EXPLORE');
    expect(explorationLengthMs(one, move.destination)).toBe(longest);
    // With nothing out it still explores where the goal lacks most.
    expect(spaceMoves(base)[0]).toEqual({ kind: 'explore', destination: first });
  });
});
