/**
 * Story 6.7 (FR53, FR7): Expansion's own buildings. Invariants only; prices
 * and effects come from `data/balance/buildings.ts`.
 */
import { describe, it, expect } from 'vitest';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { getBuildCost, isBuildingOpen, isBuildingUnlocked, type BuildingType } from '../../src/systems/BuildingSystem';
import { outpostCapOf } from '../../src/systems/TerritorySystem';
import { expeditionDurationMs, expeditionRisk } from '../../src/systems/ExpeditionSystem';
import { nestEnemy } from '../../src/systems/Raids';
import { getFoodLimit } from '../../src/systems/FoodLimit';
import { territoryBalance } from '../../src/data/balance/territory';
import { CRITICAL_PATH } from '../../src/data/content/criticalPath';
import { migrateSave } from '../../src/persistence/migrations';

const NEW: readonly BuildingType[] = ['waystation', 'trail_network', 'watchtower', 'granary'];
const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;

const withLevel = (s: GameState, id: BuildingType, level: number): GameState => ({ ...s, buildings: { ...s.buildings, [id]: { level } } });

/** Expansion with home and two tiles claimed, a nest and a hidden tile beyond. */
function colony(): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, discovered: t.y < 6, claimed: t.y === HOME.y && Math.abs(t.x - HOME.x) <= 1, type: TileType.FOREST }));
  tiles[at(HOME.x + 2, HOME.y)] = { ...tiles[at(HOME.x + 2, HOME.y)], type: TileType.ENEMY_NEST };
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles };
}

describe("Expansion's buildings (Story 6.7)", () => {
  it('open in Expansion, not before, priced only in the stocks the outposts bring in', () => {
    const outpostStocks = new Set(Object.values(territoryBalance.yields).map((y) => y!.resource));
    for (const id of NEW) {
      expect(isBuildingUnlocked(id, Phase.COMBAT)).toBe(false);
      expect(isBuildingUnlocked(id, Phase.EXPANSION)).toBe(true);
      expect(isBuildingOpen(id, colony())).toBe(true);
      const cost = getBuildCost(id, 1);
      const named = Object.entries(cost).filter(([, v]) => v > 0).map(([k]) => k);
      expect(named.length).toBeGreaterThan(0);
      for (const k of named) expect(outpostStocks).toContain(k);
    }
  });

  it('a Waystation raises every outpost cap', () => {
    const s = colony();
    for (const type of [TileType.FOREST, TileType.ENEMY_NEST]) expect(outpostCapOf(withLevel(s, 'waystation', 2), type)).toBeGreaterThan(outpostCapOf(s, type));
  });

  it('a Trail Network shortens every expedition, never to nothing', () => {
    const s = colony();
    const far = at(0, 7);
    const cut = withLevel(s, 'trail_network', 20);
    expect(expeditionDurationMs(withLevel(s, 'trail_network', 1), far)).toBeLessThan(expeditionDurationMs(s, far));
    expect(expeditionDurationMs(cut, far)).toBeGreaterThan(0);
  });

  it('a Watchtower cuts expedition risk and weakens the nests', () => {
    const s = colony();
    const nest = at(HOME.x + 2, HOME.y);
    const tower = withLevel(s, 'watchtower', 3);
    expect(expeditionRisk(tower, at(0, 7), 0)).toBeLessThan(expeditionRisk(s, at(0, 7), 0));
    expect(nestEnemy(tower, nest).level).toBeLessThan(nestEnemy(s, nest).level);
    expect(nestEnemy(withLevel(s, 'watchtower', 999), nest).level).toBeGreaterThanOrEqual(0);
  });

  it('a Granary raises the food limit, more with more tiles owned', () => {
    const s = colony();
    const g = withLevel(s, 'granary', 1);
    expect(getFoodLimit(g)).toBeGreaterThan(getFoodLimit(s));
    const more = { ...g, mapTiles: g.mapTiles.map((t) => (t.y === HOME.y - 1 ? { ...t, claimed: true } : t)) };
    expect(getFoodLimit(more) - getFoodLimit({ ...more, buildings: s.buildings })).toBeGreaterThan(getFoodLimit(g) - getFoodLimit(s));
    expect(Number.isInteger(getFoodLimit(more))).toBe(true);
  });

  it("Expansion's critical path names all four, before the older items", () => {
    const row = CRITICAL_PATH[Phase.EXPANSION].map((r) => ('id' in r ? r.id : r.kind));
    for (const id of NEW) expect(row).toContain(id);
    expect(Math.max(...NEW.map((id) => row.indexOf(id)))).toBeLessThan(row.indexOf('warehouse'));
  });
});

describe('the v51 migration (Story 6.7)', () => {
  it('adds the four buildings at level 0 and keeps a level already there', () => {
    const s = createInitialState();
    const buildings = { ...s.buildings } as Record<string, unknown>;
    for (const id of NEW) delete buildings[id];
    buildings.granary = { level: 2 };
    const out = migrateSave({ version: 50, timestamp: 0, playTimeMs: 0, gameState: { ...s, buildings } as unknown as GameState }, 50, 51).gameState;
    expect(out.buildings.waystation.level).toBe(0);
    expect(out.buildings.trail_network.level).toBe(0);
    expect(out.buildings.watchtower.level).toBe(0);
    expect(out.buildings.granary.level).toBe(2);
  });
});
