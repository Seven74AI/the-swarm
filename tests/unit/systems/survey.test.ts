/**
 * Story 11.2 (#561, decision #104): far ground takes more than one good trip
 * to scout. A success or a partial return adds one survey point to its target
 * only; the tile comes out of the fog once its points reach its depth, which
 * grows with its distance from home. Invariants only; depths come from
 * `territoryBalance.survey`.
 */
import { describe, it, expect } from 'vitest';
import { applyOutcome, expeditionOutcome, launchExpedition, surveyDepth } from '../../../src/systems/ExpeditionSystem';
import { TileType, createInitialState, type GameState } from '../../../src/state/GameState';
import { territoryBalance } from '../../../src/data/balance/territory';
import { migrateSave } from '../../../src/persistence/migrations';
import { tilesToExplore } from '../../../src/sim/policy';
import { fixedRng } from '../helpers/rng';

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const ring = (i: number) => Math.max(Math.abs((i % 8) - HOME.x), Math.abs(Math.floor(i / 8) - HOME.y));
const FAR = at(7, 7);
const SUCCESS = 0.999;

/** Home claimed, its ring seen; the rest hidden. The rival nest sits at `rival` (or nowhere). */
function colony(rival: number | null = null): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t, i) => ({
    ...t,
    type: i === rival ? TileType.ENEMY_NEST : TileType.FOREST,
    discovered: Math.abs(t.x - HOME.x) <= 1 && Math.abs(t.y - HOME.y) <= 1,
    claimed: t.x === HOME.x && t.y === HOME.y,
    surveyed: 0,
  }));
  return { ...s, mapTiles: tiles, rivalNest: rival, soldiers: { ...s.soldiers, scouts: 50, warriors: 50 } };
}

/** One trip to `target` that comes back with `roll`, applied. */
function trip(s: GameState, target: number, roll: number): GameState {
  const out = launchExpedition(s, 1, 1, target);
  const exp = out.expeditions[out.expeditions.length - 1];
  return applyOutcome(out, exp, expeditionOutcome(out, exp, fixedRng(roll)));
}

describe('survey depth (Story 11.2)', () => {
  it('reads from a table of whole depths of at least 1', () => {
    const t = territoryBalance.survey.depthByRing;
    expect(t.length).toBeGreaterThan(0);
    for (const d of t) {
      expect(Number.isInteger(d)).toBe(true);
      expect(d).toBeGreaterThanOrEqual(1);
    }
    expect(Number.isInteger(territoryBalance.survey.rivalTrail)).toBe(true);
  });

  it('is at least 1, and a farther ring is never shallower than a nearer one', () => {
    const s = colony();
    for (let i = 0; i < 64; i++) expect(surveyDepth(s, i)).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) if (ring(i) < ring(j)) expect(surveyDepth(s, i)).toBeLessThanOrEqual(surveyDepth(s, j));
    // Far ground really takes more than one trip.
    expect(surveyDepth(s, FAR)).toBeGreaterThan(1);
  });

  it("gives the rival nest one point less than its ring (its foragers' trail), never below 1", () => {
    const plain = colony();
    const withRival = colony(FAR);
    expect(surveyDepth(withRival, FAR)).toBe(Math.max(1, surveyDepth(plain, FAR) - territoryBalance.survey.rivalTrail));
    expect(surveyDepth(withRival, FAR)).toBeLessThan(surveyDepth(plain, FAR));
  });
});

describe('a trip to hidden ground (Story 11.2)', () => {
  it('a success adds one point to its target only, and never reveals the ring around it', () => {
    const s = colony();
    const after = trip(s, FAR, SUCCESS);
    expect(after.mapTiles[FAR].surveyed).toBe(1);
    for (let i = 0; i < 64; i++) {
      if (i !== FAR) expect(after.mapTiles[i].discovered).toBe(s.mapTiles[i].discovered);
      if (i !== FAR) expect(after.mapTiles[i].surveyed ?? 0).toBe(s.mapTiles[i].surveyed ?? 0);
    }
  });

  it('reveals the tile on the trip that reaches its depth, and not before', () => {
    let s = colony();
    const depth = surveyDepth(s, FAR);
    for (let n = 1; n <= depth; n++) {
      const launched = launchExpedition(s, 1, 1, FAR);
      const o = expeditionOutcome(launched, launched.expeditions.at(-1)!, fixedRng(SUCCESS));
      expect(o.revealed).toEqual(n === depth ? [FAR] : []);
      s = trip(s, FAR, SUCCESS);
      expect(s.mapTiles[FAR].discovered).toBe(n === depth);
      expect(Number.isInteger(s.mapTiles[FAR].surveyed)).toBe(true);
      expect(s.mapTiles[FAR].surveyed!).toBeLessThanOrEqual(depth);
    }
  });

  it('two good trips to the same tile scored against the same state each add their point', () => {
    const s = colony();
    const one = launchExpedition(s, 1, 1, FAR);
    const two = launchExpedition(one, 1, 1, FAR);
    const [a, b] = two.expeditions;
    const oa = expeditionOutcome(two, a, fixedRng(SUCCESS));
    const ob = expeditionOutcome(two, b, fixedRng(SUCCESS));
    const after = applyOutcome(applyOutcome(two, a, oa), b, ob);
    expect(after.mapTiles[FAR].surveyed).toBe(Math.min(2, surveyDepth(s, FAR)));
    expect(after.mapTiles[FAR].discovered).toBe(surveyDepth(s, FAR) <= 2);
  });

  it("never gives a hidden tile's type away: no terrain loot until the trip that reveals it", () => {
    const s = colony();
    const depth = surveyDepth(s, FAR);
    let cur = s;
    for (let n = 1; n <= depth; n++) {
      const launched = launchExpedition(cur, 1, 1, FAR);
      const o = expeditionOutcome(launched, launched.expeditions.at(-1)!, fixedRng(SUCCESS));
      const terrain = (o.loot.food ?? 0) + (o.loot.wood ?? 0) + (o.loot.stone ?? 0);
      if (n < depth) expect(terrain).toBe(0);
      else expect(terrain).toBeGreaterThan(0);
      cur = applyOutcome(launched, launched.expeditions.at(-1)!, o);
    }
  });

  it('a partial return adds a point too; a lost party adds nothing', () => {
    const s = colony();
    const launched = launchExpedition(s, 1, 1, FAR);
    const exp = launched.expeditions[0];
    const partial = applyOutcome(launched, exp, expeditionOutcome(launched, exp, fixedRng(exp.risk + territoryBalance.expedition.partialBand / 2)));
    expect(partial.mapTiles[FAR].surveyed).toBe(1);
    const lost = applyOutcome(launched, exp, expeditionOutcome(launched, exp, fixedRng(0)));
    expect(lost.mapTiles[FAR].surveyed ?? 0).toBe(0);
    expect(lost.mapTiles[FAR].discovered).toBe(false);
  });

  it('a tile one point short of its depth is revealed by the next good trip', () => {
    const base = colony();
    const s = { ...base, mapTiles: base.mapTiles.map((t, i) => (i === FAR ? { ...t, surveyed: surveyDepth(base, FAR) - 1 } : t)) };
    expect(trip(s, FAR, SUCCESS).mapTiles[FAR].discovered).toBe(true);
  });

  it('a tile already seen needs nothing more: no point, nothing revealed', () => {
    const s = colony();
    const seen = at(HOME.x + 1, HOME.y);
    const launched = launchExpedition(s, 1, 1, seen);
    const o = expeditionOutcome(launched, launched.expeditions[0], fixedRng(SUCCESS));
    expect(o.revealed).toEqual([]);
    expect(applyOutcome(launched, launched.expeditions[0], o).mapTiles[seen].surveyed ?? 0).toBe(0);
  });
});

describe('saves from before survey depth (Story 11.2)', () => {
  it('keeps survey points a save already carries', () => {
    const s = createInitialState();
    const data = { version: 58, timestamp: 0, playTimeMs: 0, gameState: { ...s, mapTiles: s.mapTiles.map((t, i) => ({ ...t, surveyed: i === 5 ? 2 : 0 })) } as GameState };
    expect(migrateSave(data, 58, 59).gameState.mapTiles[5].surveyed).toBe(2);
  });

  it('a numbered step gives every tile `surveyed: 0` and keeps the fog where it was', () => {
    const s = createInitialState();
    const old = s.mapTiles.map((t, i) => {
      const { surveyed: _drop, ...rest } = t as typeof t & { surveyed?: number };
      return { ...rest, discovered: i % 3 === 0 };
    });
    const data = { version: 58, timestamp: 0, playTimeMs: 0, gameState: { ...s, mapTiles: old } as GameState };
    const out = migrateSave(data, 58, 59);
    expect(out.version).toBe(59);
    out.gameState.mapTiles.forEach((t, i) => {
      expect(t.surveyed).toBe(0);
      expect(t.discovered).toBe(old[i].discovered);
    });
  });
});

describe('the simulated player surveys (Story 11.2)', () => {
  it('among the nearest hidden tiles, sends to the one with the most survey points first', () => {
    const s = colony();
    const open = tilesToExplore(s);
    const nearest = open.filter((t) => ring(at(t.x, t.y)) === ring(at(open[0].x, open[0].y)));
    expect(nearest.length).toBeGreaterThan(1);
    const pick = nearest[nearest.length - 1];
    const idx = at(pick.x, pick.y);
    const started = { ...s, mapTiles: s.mapTiles.map((t, i) => (i === idx ? { ...t, surveyed: 1 } : t)) };
    expect(tilesToExplore(started)[0]).toEqual(pick);
  });
});
