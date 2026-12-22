/**
 * Story 6.8 (FR53, FR19): Expansion's own decision events. Invariants only.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { DECISIONS, getDecision } from '../../src/data/content/decisions';
import { applyChoice, isEligible } from '../../src/systems/DecisionSystem';
import { post, postedWorkers, busiestOutpost } from '../../src/systems/TerritorySystem';
import { freeWorkers } from '../../src/systems/Workforce';
import { territoryBalance } from '../../src/data/balance/territory';

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;

/** Expansion with two claimed forests beside home; `posted` workers on the first, 2 on the second. */
function colony(posted = 6): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  for (const i of [at(HOME.x, HOME.y), at(HOME.x + 1, HOME.y), at(HOME.x - 1, HOME.y)]) tiles[i] = { ...tiles[i], type: TileType.FOREST, discovered: true, claimed: true };
  let st: GameState = { ...s, phase: Phase.EXPANSION, mapTiles: tiles, combatSoldiers: 10, resources: { ...s.resources, workers: 40, food: 10_000, wood: 1000, stone: 1000, nestCapacity: 1e6 } };
  if (posted > 0) st = post(st, HOME.x + 1, HOME.y, posted);
  return post(st, HOME.x - 1, HOME.y, 2);
}
const open = (s: GameState, id: 'border_raid' | 'migrating_herd' | 'rival_trail', roll = 1): GameState => ({
  ...s,
  decision: { ...s.decision, open: { id, remainingMs: getDecision(id).timerMs ?? null, roll, openedAtSessionMs: 0 } },
});

describe("Expansion's events (Story 6.8)", () => {
  it('three events fire only in Expansion, each with a cost on both choices', () => {
    const own = DECISIONS.filter((d) => d.phases.length === 1 && d.phases[0] === Phase.EXPANSION);
    expect(own.map((d) => d.id).sort()).toEqual(['border_raid', 'migrating_herd', 'rival_trail']);
    for (const d of own) for (const c of d.choices) expect(c.costLine).toMatch(/[−+]|OUTPOST|TILES/);
  });

  it('a border raid waits for an outpost with workers', () => {
    const def = getDecision('border_raid');
    expect(isEligible(colony(), def)).toBe(true);
    const empty = { ...colony(0), mapTiles: colony(0).mapTiles.map((t) => ({ ...t, posted: 0 })) };
    expect(isEligible(empty, def)).toBe(false);
  });

  it('calling them home empties the busiest outpost into the free pool; ignoring it does too, and loses food', () => {
    const s = colony();
    const busiest = busiestOutpost(s)!;
    expect(busiest).toBe(at(HOME.x + 1, HOME.y));
    const out = applyChoice(open(s, 'border_raid'), getDecision('border_raid'), 'withdraw');
    expect(out.mapTiles[busiest].posted).toBe(0);
    expect(out.mapTiles[at(HOME.x - 1, HOME.y)].posted).toBe(2);
    expect(freeWorkers(out)).toBe(freeWorkers(s) + 6);
    expect(out.resources.workers).toBe(s.resources.workers);
    const ignored = applyChoice(open(s, 'border_raid'), getDecision('border_raid'), 'ignore');
    expect(ignored.mapTiles[busiest].posted).toBe(0);
    expect(ignored.resources.food).toBeLessThan(s.resources.food);
    const defended = applyChoice(open(s, 'border_raid'), getDecision('border_raid'), 'defend');
    expect(defended.mapTiles[busiest].posted).toBe(6);
    expect(defended.combatSoldiers).toBeLessThan(s.combatSoldiers);
  });

  it('property: an outcome that takes workers keeps posted + role + free equal to the worker count', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 8 }), (posted, gather) => {
        let s = colony(Math.min(posted, territoryBalance.outpostCap));
        s = { ...s, workersAssigned: { ...s.workersAssigned, gather: Math.min(gather, freeWorkers(s)) } };
        // HUNT IT under its risk: −3 workers, from wherever they are.
        const out = applyChoice(open({ ...s, resources: { ...s.resources, workers: postedWorkers(s) + s.workersAssigned.gather + 1 } }, 'migrating_herd', 0), getDecision('migrating_herd'), 'hunt');
        const a = out.workersAssigned;
        const roles = a.gather + a.forage + a.tend + a.dig + a.guard;
        expect(postedWorkers(out) + roles + freeWorkers(out)).toBe(out.resources.workers);
      }),
    );
  });
});
