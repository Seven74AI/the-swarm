/**
 * Story 11.6 (#561, decision #108): the tuning found that claims, not
 * expeditions, cleared the fog (each one revealed its whole ring), and that
 * once the land had grown every trip was home before morning. So a claim
 * reveals only the ring tiles of depth `survey.claimRevealsUpTo` or less and
 * adds one survey point to deeper ones, and a trip to deep hidden ground takes
 * `survey.perDepthMs` more for each depth step past the first (by the ring's
 * depth, so the rival nest's trail never shows in a trip's time). The base
 * trip times are unchanged.
 */
import { describe, it, expect } from 'vitest';
import { TileType, createInitialState, type GameState } from '../../../src/state/GameState';
import { claim, settleHome } from '../../../src/systems/TerritorySystem';
import { expeditionDurationMs, shownDepth, surveyDepth } from '../../../src/systems/ExpeditionSystem';
import { territoryBalance } from '../../../src/data/balance/territory';
import { Phase } from '../../../src/phases/phases';

const S = territoryBalance.survey;
const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;

/** Land claimed from home out to `claimed` (indices), everything else hidden forest; rich. */
function land(claimed: number[], rival: number | null = null): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t, i) => ({
    ...t,
    type: i === rival ? TileType.ENEMY_NEST : TileType.FOREST,
    claimed: claimed.includes(i),
    discovered: claimed.includes(i) || claimed.some((c) => Math.max(Math.abs((c % 8) - t.x), Math.abs(Math.floor(c / 8) - t.y)) === 1 && Math.max(Math.abs(t.x - HOME.x), Math.abs(t.y - HOME.y)) <= 1),
    surveyed: 0,
  }));
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, rivalNest: rival, resources: { ...s.resources, food: 1e9, wood: 1e9 }, territory: { ...s.territory, ownedTiles: claimed.length } };
}

describe('a claim surveys deep ground instead of revealing it (Story 11.6)', () => {
  it('reveals the ring tiles shallow enough, and adds one point to the deeper ones', () => {
    // A chain of claimed land from home east (home, +1, +2); the next claim, at x = 6, borders the edge ring at x = 7.
    const chain = [0, 1, 2].map((k) => at(HOME.x + k, HOME.y));
    const s = land(chain);
    const tx = 7 - 1;
    const target = at(tx, HOME.y);
    s.mapTiles[target] = { ...s.mapTiles[target], discovered: true };
    const after = claim(s, tx, HOME.y);
    expect(after.mapTiles[target].claimed).toBe(true);
    let deep = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const y = HOME.y + dy;
        if (x < 0 || x > 7 || y < 0 || y > 7 || (dx === 0 && dy === 0)) continue;
        const i = at(x, y);
        if (s.mapTiles[i].discovered) continue;
        const d = surveyDepth(s, i);
        if (d <= S.claimRevealsUpTo) expect(after.mapTiles[i].discovered, `${x},${y}`).toBe(true);
        else {
          deep += 1;
          expect(after.mapTiles[i].discovered, `${x},${y}`).toBe(false);
          expect(after.mapTiles[i].surveyed, `${x},${y}`).toBe(1);
        }
      }
    }
    expect(deep).toBeGreaterThan(0);
  });

  it('a claim brings a deep tile one point short out of the fog', () => {
    const chain = [0, 1, 2].map((k) => at(HOME.x + k, HOME.y));
    const base = land(chain);
    const edge = at(7, HOME.y);
    const depth = surveyDepth(base, edge);
    expect(depth).toBeGreaterThan(S.claimRevealsUpTo);
    const s = { ...base, mapTiles: base.mapTiles.map((t, i) => (i === edge ? { ...t, surveyed: depth - 1 } : i === at(6, HOME.y) ? { ...t, discovered: true } : t)) };
    const after = claim(s, 6, HOME.y);
    expect(after.mapTiles[edge].discovered).toBe(true);
    expect(after.mapTiles[edge].surveyed).toBe(depth);
  });

  it("home's own ring is still all revealed when Expansion opens", () => {
    const s = createInitialState();
    const drawn = { ...s, phase: Phase.EXPANSION, mapTiles: s.mapTiles.map((t) => ({ ...t, type: TileType.FOREST })) };
    const settled = settleHome(drawn, true);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expect(settled.mapTiles[at(HOME.x + dx, HOME.y + dy)].discovered).toBe(true);
  });
});

describe('deep hidden ground takes longer to reach (Story 11.6)', () => {
  it('a trip to a deeper hidden tile at the same distance from the land takes longer; a seen tile takes the base time', () => {
    const s = land([at(HOME.x, HOME.y)]);
    // Two hidden tiles one step past the land's ring... but at different rings from home: compare by ring, same distance to land.
    const near = at(HOME.x + 2, HOME.y);
    const far = at(7, 7);
    const base = (i: number) => {
      const seen = { ...s, mapTiles: s.mapTiles.map((t, j) => (j === i ? { ...t, discovered: true } : t)) };
      return expeditionDurationMs(seen, i);
    };
    expect(shownDepth(s, far)).toBeGreaterThan(shownDepth(s, near));
    expect(expeditionDurationMs(s, far) - base(far)).toBeGreaterThan(expeditionDurationMs(s, near) - base(near));
    expect(expeditionDurationMs(s, near) - base(near)).toBe(S.perDepthMs * (shownDepth(s, near) - 1));
    expect(Number.isInteger(expeditionDurationMs(s, far))).toBe(true);
  });

  it("the rival nest's trip takes as long as its ring's, so its trail never shows in the time", () => {
    const rival = at(7, 7);
    const other = at(7, 0);
    const s = land([at(HOME.x, HOME.y)], rival);
    expect(surveyDepth(s, rival)).toBeLessThan(surveyDepth(s, other));
    expect(expeditionDurationMs(s, rival)).toBe(expeditionDurationMs(land([at(HOME.x, HOME.y)], null), rival));
  });
});
