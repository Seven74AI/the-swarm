/**
 * Story 10.2 (decisions #95–#97, ADR 0053): forays. A pool of charges refills
 * while time passes from Expansion on; a charge sends a small party from a
 * claimed outpost on a short trip that comes back with the tile's resource.
 * Invariants only: every number comes from `data/balance/forays.ts`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { forayBalance } from '../../src/data/balance/forays';
import { forayLoot, forayOutcome, forayRefusal, forayRisk, refillForays, resolveForay, sendForay, tickForays } from '../../src/systems/Forays';
import { territoryBalance } from '../../src/data/balance/territory';
import { Phase } from '../../src/phases/phases';
import { migrateSave } from '../../src/persistence/migrations';
import { SaveManager } from '../../src/persistence/SaveManager';
import { fixedRng } from './helpers/rng';
import { MS_PER_SEC } from '../../src/data/constants';
import { freeWorkers } from '../../src/systems/Workforce';

const at = (x: number, y: number) => y * 8 + x;
const HOME = territoryBalance.home;
const MEADOW = at(HOME.x + 1, HOME.y);
const FOREST = at(HOME.x - 1, HOME.y);
const WILD = at(HOME.x + 2, HOME.y);

/** An Expansion colony: home and a meadow and a forest claimed, each outpost with `posted` workers; an unclaimed seen tile. */
function colony(posted = 20, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  tiles[at(HOME.x, HOME.y)] = { ...tiles[at(HOME.x, HOME.y)], type: TileType.MEADOW, discovered: true, claimed: true };
  tiles[MEADOW] = { ...tiles[MEADOW], type: TileType.MEADOW, discovered: true, claimed: true, posted };
  tiles[FOREST] = { ...tiles[FOREST], type: TileType.FOREST, discovered: true, claimed: true, posted };
  tiles[WILD] = { ...tiles[WILD], type: TileType.FOREST, discovered: true, claimed: false };
  return {
    ...s,
    phase: Phase.EXPANSION,
    mapTiles: tiles,
    territory: { ...s.territory, ownedTiles: 3 },
    resources: { ...s.resources, workers: 1000, nestCapacity: 1e6, food: 1000 },
    ...over,
  };
}
const withCharges = (s: GameState, charges: number): GameState => ({ ...s, forays: { ...s.forays, charges, refillMs: 0 } });

describe('the foray pool refills (Story 10.2)', () => {
  it('gains a charge for every refill interval from Expansion on, never past the cap', () => {
    const empty = withCharges(colony(), 0);
    const two = refillForays(empty, 2 * forayBalance.refillMs);
    expect(two.forays.charges).toBe(Math.min(2, forayBalance.maxCharges));
    const long = refillForays(empty, 100 * forayBalance.refillMs);
    expect(long.forays.charges).toBe(forayBalance.maxCharges);
    expect(Number.isInteger(long.forays.charges)).toBe(true);
  });

  it('refills nothing before Expansion, and nothing while full', () => {
    const combat = withCharges(colony(20, { phase: Phase.COMBAT }), 0);
    expect(refillForays(combat, 10 * forayBalance.refillMs).forays.charges).toBe(0);
    const full = withCharges(colony(), forayBalance.maxCharges);
    const after = refillForays(full, 3 * forayBalance.refillMs);
    expect(after.forays.charges).toBe(forayBalance.maxCharges);
    expect(after.forays.refillMs).toBe(0);
  });

  it('gives the same count for one long step as for many short ones', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 0, max: forayBalance.maxCharges }), (parts, start) => {
        const s = withCharges(colony(), start);
        const total = Math.floor(forayBalance.refillMs * 2.5);
        const once = refillForays(s, total);
        let many = s;
        const piece = Math.floor(total / parts);
        for (let i = 0; i < parts; i++) many = refillForays(many, piece);
        many = refillForays(many, total - piece * parts);
        expect(many.forays).toEqual(once.forays);
      }),
    );
  });
});

describe('sending a foray (Story 10.2)', () => {
  it('spends a charge and takes the party off its outpost, in one write', () => {
    const s = withCharges(colony(20), 3);
    const sent = sendForay(s, MEADOW, 5);
    expect(sent).not.toBe(s);
    expect(sent.forays.charges).toBe(s.forays.charges - 1);
    expect(sent.mapTiles[MEADOW].posted).toBe((s.mapTiles[MEADOW].posted ?? 0) - 5);
    expect(sent.forays.out).toMatchObject({ target: MEADOW, party: 5 });
    expect(sent.forays.out!.remainingMs).toBeGreaterThan(0);
    // The trip is short: seconds, never longer than a check-in.
    expect(sent.forays.out!.durationMs).toBeLessThan(60 * MS_PER_SEC);
    // Nothing else changed in place.
    expect(s.forays.charges).toBe(3);
  });

  it('a party out is still spoken for: no role can take it while it travels', () => {
    const s = withCharges(colony(20), 3);
    const sent = sendForay(s, MEADOW, 5);
    expect(freeWorkers(sent)).toBe(freeWorkers(s));
    const back = resolveForay(sent, sent.forays.out!, fixedRng(0.999));
    expect(freeWorkers(back)).toBe(freeWorkers(s));
  });

  it('refuses with a reason, and changes nothing', () => {
    const s = withCharges(colony(20), 3);
    expect(forayRefusal(withCharges(s, 0), MEADOW, 1)).toBe('not_ready');
    expect(forayRefusal(sendForay(s, MEADOW, 1), FOREST, 1)).toBe('already_running');
    expect(forayRefusal(s, WILD, 1)).toBe('locked');
    expect(forayRefusal(s, -1, 1)).toBe('locked');
    expect(forayRefusal(colony(0, { forays: s.forays }), MEADOW, 1)).toBe('none_assigned');
    expect(forayRefusal(s, MEADOW, 21)).toBe('none_assigned');
    expect(forayRefusal(s, MEADOW, 0)).toBe('none_assigned');
    expect(forayRefusal(s, MEADOW, 1.5)).toBe('unavailable');
    expect(forayRefusal(withCharges(colony(20, { phase: Phase.COMBAT }), 3), MEADOW, 1)).toBe('locked');
    const none = withCharges(s, 0);
    expect(sendForay(none, MEADOW, 1)).toBe(none);
    expect(forayRefusal(s, MEADOW, 1)).toBeNull();
  });
});

describe('a bigger party is a trade-off (Story 10.2)', () => {
  it('brings more loot but risks more, never strictly better', () => {
    const s = colony(40);
    for (let n = 1; n < 40; n++) {
      expect(forayLoot(s, MEADOW, n + 1)).toBeGreaterThan(forayLoot(s, MEADOW, n));
      expect(forayRisk(n + 1)).toBeGreaterThanOrEqual(forayRisk(n));
    }
    expect(forayRisk(40)).toBeGreaterThan(forayRisk(1));
    expect(forayRisk(1)).toBeGreaterThan(0);
    expect(forayRisk(1000)).toBeLessThan(1);
  });

  it("brings the tile's own resource", () => {
    const s = withCharges(colony(20), 3);
    const wood = forayOutcome(s, { ...sendForay(s, FOREST, 5).forays.out! }, fixedRng(0.999));
    expect(wood.loot.wood ?? 0).toBeGreaterThan(0);
    expect(wood.loot.food ?? 0).toBe(0);
  });
});

describe('a foray comes back (Story 10.2)', () => {
  it('after its trip, with every member home and the loot on a good roll', () => {
    const s = sendForay(withCharges(colony(20), 3), FOREST, 5);
    const out = s.forays.out!;
    const o = forayOutcome(s, out, fixedRng(0.999));
    expect(o.lost).toBe(0);
    const back = resolveForay(s, out, fixedRng(0.999));
    expect(back.forays.out).toBeNull();
    expect(back.mapTiles[FOREST].posted).toBe(20);
    expect(back.resources.wood).toBe(s.resources.wood + (o.loot.wood ?? 0));
    expect(Number.isInteger(back.resources.wood)).toBe(true);
  });

  it('food loot stops at the store limit, and a tile no longer held takes no one back', async () => {
    const { getFoodLimit } = await import('../../src/systems/FoodLimit');
    const sent = sendForay(withCharges(colony(20), 3), MEADOW, 20);
    const full = { ...sent, resources: { ...sent.resources, food: getFoodLimit(sent) } };
    const back = resolveForay(full, full.forays.out!, fixedRng(0.999));
    expect(back.resources.food).toBeLessThanOrEqual(Math.max(full.resources.food, getFoodLimit(full)));
    expect(back.foodLostAtLimit).toBeGreaterThan(full.foodLostAtLimit);
    const lostTile = { ...sent, mapTiles: sent.mapTiles.map((t, i) => (i === MEADOW ? { ...t, claimed: false } : t)) };
    const home = resolveForay(lostTile, lostTile.forays.out!, fixedRng(0.999));
    expect(home.mapTiles[MEADOW].posted ?? 0).toBe(lostTile.mapTiles[MEADOW].posted ?? 0);
  });

  it('never fills an outpost past its cap, nor posts workers the colony no longer has', () => {
    const sent = sendForay(withCharges(colony(20), 3), MEADOW, 10);
    // While it was out, the outpost was filled to its cap again.
    const refilled = { ...sent, mapTiles: sent.mapTiles.map((t, i) => (i === MEADOW ? { ...t, posted: territoryBalance.outpostCap } : t)) };
    const back = resolveForay(refilled, refilled.forays.out!, fixedRng(0.999));
    expect(back.mapTiles[MEADOW].posted).toBeLessThanOrEqual(territoryBalance.outpostCap);
    // Workers were lost elsewhere: the return posts no more than there are.
    const thin = { ...sent, resources: { ...sent.resources, workers: 30 } };
    const home = resolveForay(thin, thin.forays.out!, fixedRng(0.999));
    const posted = home.mapTiles.reduce((n, t) => n + (t.posted ?? 0), 0);
    expect(posted).toBeLessThanOrEqual(home.resources.workers);
  });

  it('short on a bad roll: part of the party is lost, never more than went', () => {
    const s = sendForay(withCharges(colony(20), 3), MEADOW, 10);
    const o = forayOutcome(s, s.forays.out!, fixedRng(0));
    expect(o.lost).toBeGreaterThan(0);
    expect(o.lost).toBeLessThanOrEqual(10);
    const back = resolveForay(s, s.forays.out!, fixedRng(0));
    expect(back.mapTiles[MEADOW].posted).toBe(20 - o.lost);
    expect(back.resources.workers).toBe(s.resources.workers - o.lost);
  });

  it('only once its trip is over, and the same for any step length', () => {
    const s = sendForay(withCharges(colony(20), 3), MEADOW, 5);
    const trip = s.forays.out!.durationMs;
    const early = tickForays(s, (trip - 1) / MS_PER_SEC);
    expect(early.state.forays.out).not.toBeNull();
    expect(early.returned).toBeNull();
    const oneStep = tickForays(s, trip / MS_PER_SEC);
    expect(oneStep.state.forays.out).toBeNull();
    expect(oneStep.returned).not.toBeNull();
    let many = s;
    let returned = null;
    for (let i = 0; i < 10 && many.forays.out; i++) {
      const r = tickForays(many, trip / 10 / MS_PER_SEC + 0.001);
      many = r.state;
      returned = r.returned ?? returned;
    }
    expect(many.resources).toEqual(oneStep.state.resources);
    expect(many.mapTiles).toEqual(oneStep.state.mapTiles);
    expect(returned).toEqual(oneStep.returned);
  });
});

describe('saves from before forays (Story 10.2)', () => {
  it('migrate to a full pool with none out', () => {
    const old = createInitialState() as unknown as Record<string, unknown>;
    const { forays: _drop, ...rest } = old;
    // The foray step is v57 → v58 (later steps add other fields).
    const migrated = migrateSave({ version: 57, timestamp: 0, playTimeMs: 0, gameState: rest as unknown as GameState }, 57, 58);
    expect(migrated.version).toBe(58);
    expect(SaveManager.SAVE_VERSION).toBeGreaterThanOrEqual(58);
    expect(migrated.gameState.forays).toEqual({ charges: forayBalance.maxCharges, refillMs: 0, out: null });
    expect(migrated.gameState.nextIds.foray).toBeGreaterThanOrEqual(1);
  });

  it('a new game starts with a full pool', () => {
    expect(createInitialState().forays).toEqual({ charges: forayBalance.maxCharges, refillMs: 0, out: null });
  });
});

describe('forays reach near space (Story 10.4)', async () => {
  const { sendSpaceForay, spaceForayRefusal, spaceForayLoot, spaceForayResource } = await import('../../src/systems/Forays');
  const { PLANETS } = await import('../../src/data/planets');
  const inSpace = (over: Partial<GameState> = {}): GameState => {
    const s = withCharges(colony(20, { phase: Phase.SPACE }), 3);
    return { ...s, spaceship: { ...s.spaceship, level: 1 }, ...over };
  };
  const MARS = PLANETS[0].name;

  it('spends the same pool, takes its crew from the busiest outpost, and brings a space resource', () => {
    const s = inSpace();
    const sent = sendSpaceForay(s, MARS, 15);
    expect(sent).not.toBe(s);
    expect(sent.forays.charges).toBe(s.forays.charges - 1);
    expect(sent.forays.out).toMatchObject({ planet: MARS, party: 15 });
    const posted = (st: GameState) => st.mapTiles.reduce((n, t) => n + (t.posted ?? 0), 0);
    expect(posted(sent)).toBe(posted(s) - 15);
    const resource = spaceForayResource(MARS)!;
    expect(['voidCrystals', 'antimatter', 'darkMatter']).toContain(resource);
    const o = forayOutcome(sent, sent.forays.out!, fixedRng(0.999));
    expect(o.loot[resource] ?? 0).toBe(spaceForayLoot(MARS, 15, s.spaceship.level));
    expect(o.loot[resource] ?? 0).toBeGreaterThan(0);
    const back = resolveForay(sent, sent.forays.out!, fixedRng(0.999));
    expect(back.resources[resource]).toBe(s.resources[resource] + (o.loot[resource] ?? 0));
    expect(posted(back)).toBe(posted(s));
  });

  it('a bigger crew brings more and risks more, as on the surface; any crew brings something; a better ship more', () => {
    for (let n = 1; n < 40; n++) {
      expect(spaceForayLoot(MARS, n + 1)).toBeGreaterThanOrEqual(spaceForayLoot(MARS, n));
      expect(forayRisk(n + 1)).toBeGreaterThanOrEqual(forayRisk(n));
    }
    expect(spaceForayLoot(MARS, 1)).toBeGreaterThan(0);
    expect(spaceForayLoot(MARS, 40)).toBeGreaterThan(spaceForayLoot(MARS, 1));
    expect(spaceForayLoot(MARS, 40, 3)).toBeGreaterThan(spaceForayLoot(MARS, 40, 1));
  });

  it('opens in Transcendence too', () => {
    const s = inSpace({ phase: Phase.TRANSCENDENCE });
    expect(spaceForayRefusal(s, MARS, 1)).toBeNull();
  });

  it('one foray out across the surface and space, and none before the ship', () => {
    const s = inSpace();
    expect(spaceForayRefusal(sendForay(s, MEADOW, 1), MARS, 1)).toBe('already_running');
    expect(forayRefusal(sendSpaceForay(s, MARS, 1), MEADOW, 1)).toBe('already_running');
    expect(spaceForayRefusal(inSpace({ spaceship: { ...s.spaceship, level: 0 } }), MARS, 1)).toBe('locked');
    expect(spaceForayRefusal(withCharges(colony(20), 3), MARS, 1)).toBe('locked');
    expect(spaceForayRefusal(withCharges(s, 0), MARS, 1)).toBe('not_ready');
    expect(spaceForayRefusal(s, 'NOWHERE', 1)).toBe('unknown_id');
    expect(spaceForayRefusal(s, MARS, 1000)).toBe('none_assigned');
    expect(spaceForayRefusal(s, MARS, 1)).toBeNull();
  });
});
