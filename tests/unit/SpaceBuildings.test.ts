/**
 * Story 7.5 (FR53 Phase 5 depth, FR7, decision #90): Space has its own
 * buildings. The Observatory, Refinery, Shield Array and Cryo Vault open in
 * Space, spend only the space resources, each a different mix (none strictly
 * dominant), and each does what its card says.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { BUILDING_MAX_LEVEL, BUILDING_UNLOCK_PHASE } from '../../src/data/content/buildings';
import { FIRST_PRODUCED_IN } from '../../src/data/content/producers';
import { isUnlocked } from '../../src/data/content/tabs';
import { build, canBuild, getBuildCost, isLevelPayableIn, type BuildingType } from '../../src/systems/BuildingSystem';
import { explorationLengthMs, explorationRisk } from '../../src/systems/ExplorationSystem';
import { getConversionRate } from '../../src/systems/ResourceConversionSystem';
import { cryoVaultLegacyPoints, legacyPointsAward } from '../../src/systems/PrestigeSystem';
import { CRITICAL_PATH } from '../../src/data/content/criticalPath';
import { migrateSave } from '../../src/persistence/migrations';

const SPACE_KEYS = ['voidCrystals', 'antimatter', 'darkMatter'] as const;
const SPACE_BUILDINGS = (Object.keys(BUILDING_UNLOCK_PHASE) as BuildingType[]).filter((b) => BUILDING_UNLOCK_PHASE[b] === Phase.SPACE);

function inSpace(over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase: Phase.SPACE,
    spaceship: { ...s.spaceship, level: 1 },
    resources: { ...s.resources, voidCrystals: 1e6, antimatter: 1e6, darkMatter: 1e6, stone: 1e6, nectar: 1e6 },
    ...over,
  };
}

const withLevel = (s: GameState, b: BuildingType, level: number): GameState => ({ ...s, buildings: { ...s.buildings, [b]: { level } } });

describe('Space has its own purchasables (Story 7.5)', () => {
  it('at least four buildings open in Space and none before', () => {
    expect(SPACE_BUILDINGS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(SPACE_BUILDINGS)).toEqual(new Set(['observatory', 'refinery', 'shield_array', 'cryo_vault']));
    const expansion = { ...inSpace(), phase: Phase.EXPANSION };
    for (const b of SPACE_BUILDINGS) expect(canBuild(b, expansion)).toBe(false);
  });

  it('they spend only the space resources, each a different mix, so none is strictly cheaper than another', () => {
    const mixes = SPACE_BUILDINGS.map((b) => {
      const cost = getBuildCost(b, 1);
      for (const [k, n] of Object.entries(cost)) if (!(SPACE_KEYS as readonly string[]).includes(k)) expect(n, `${b} ${k}`).toBe(0);
      return SPACE_KEYS.map((k) => cost[k]);
    });
    for (let i = 0; i < mixes.length; i++) {
      for (let j = 0; j < mixes.length; j++) {
        if (i === j) continue;
        const cheaperEverywhere = mixes[i].every((n, k) => n <= mixes[j][k]) && mixes[i].some((n, k) => n < mixes[j][k]);
        expect(cheaperEverywhere, `${SPACE_BUILDINGS[i]} vs ${SPACE_BUILDINGS[j]}`).toBe(false);
      }
    }
  });

  it('every level is payable from what Space and the phases before it produce (no catch-22)', () => {
    for (const k of SPACE_KEYS) expect(isUnlocked(FIRST_PRODUCED_IN[k], Phase.SPACE)).toBe(true);
    for (const b of SPACE_BUILDINGS) for (let level = 1; level <= (BUILDING_MAX_LEVEL[b] ?? 10); level++) expect(isLevelPayableIn(b, level, Phase.SPACE)).toBe(true);
  });

  it('buying one pays its whole price', () => {
    for (const b of SPACE_BUILDINGS) {
      const s = inSpace();
      const out = build(b, s);
      expect(out.buildings[b].level).toBe(1);
      const cost = getBuildCost(b, 1);
      for (const k of SPACE_KEYS) expect(out.resources[k]).toBe(s.resources[k] - cost[k]);
    }
  });

  it('the next-action rule offers the ones that serve the goal in Space, after the research chain and the ship; never the Cryo Vault', () => {
    const row = CRITICAL_PATH[Phase.SPACE];
    const at = (id: string) => row.findIndex((r) => r.kind === 'building' && r.id === id);
    for (const b of ['refinery', 'observatory', 'shield_array']) expect(at(b)).toBeGreaterThan(row.findIndex((r) => r.kind === 'ship'));
    // Story 7.6: it pays only at a prestige and spends what the goal counts.
    expect(at('cryo_vault')).toBe(-1);
  });
});

describe('each does what its card says (Story 7.5)', () => {
  it('the Observatory shortens explorations, never below none', () => {
    let prev = explorationLengthMs(inSpace(), 'SATURN');
    for (let level = 1; level <= (BUILDING_MAX_LEVEL.observatory ?? 0); level++) {
      const ms = explorationLengthMs(withLevel(inSpace(), 'observatory', level), 'SATURN');
      expect(ms).toBeLessThanOrEqual(prev);
      expect(ms).toBeGreaterThan(0);
      prev = ms;
    }
    expect(prev).toBeLessThan(explorationLengthMs(inSpace(), 'SATURN'));
  });

  it('the Shield Array cuts exploration risk, never to nothing', () => {
    const base = explorationRisk(inSpace(), 'KEPLER-442B');
    let prev = base;
    for (let level = 1; level <= (BUILDING_MAX_LEVEL.shield_array ?? 0); level++) {
      const r = explorationRisk(withLevel(inSpace(), 'shield_array', level), 'KEPLER-442B');
      expect(r).toBeLessThanOrEqual(prev);
      expect(r).toBeGreaterThan(0);
      prev = r;
    }
    expect(prev).toBeLessThan(base);
  });

  it('the Refinery raises the converter’s runs', () => {
    const s = inSpace({
      research: { ...createInitialState().research, projects: { ...createInitialState().research.projects, voidCrystalSynthesis: { status: 'done' } } } as GameState['research'],
      workersAssigned: { ...createInitialState().workersAssigned, researchers: 40 },
    });
    const before = getConversionRate(s, 'voidCrystalSynthesis');
    expect(before).toBeGreaterThan(0);
    expect(getConversionRate(withLevel(s, 'refinery', 2), 'voidCrystalSynthesis')).toBeGreaterThan(before);
  });

  it('the Cryo Vault turns space resources held at a prestige into whole Legacy Points, and none without it', () => {
    const s = inSpace();
    expect(cryoVaultLegacyPoints(s)).toBe(0);
    const vault = withLevel(s, 'cryo_vault', 2);
    const lp = cryoVaultLegacyPoints(vault);
    expect(lp).toBeGreaterThan(0);
    expect(Number.isInteger(lp)).toBe(true);
    expect(legacyPointsAward(vault)).toBe(legacyPointsAward(s) + lp);
  });
});

describe('the v55 → v56 migration (Story 7.5)', () => {
  it('adds the Space buildings at level 0 and keeps any level already there', () => {
    const s = createInitialState() as unknown as Record<string, unknown>;
    const buildings = { ...(s.buildings as Record<string, unknown>) };
    delete buildings.observatory;
    delete buildings.refinery;
    buildings.cryo_vault = { level: 3 };
    const out = migrateSave({ version: 55, timestamp: 0, playTimeMs: 0, gameState: { ...s, buildings } as unknown as GameState }, 55, 56);
    expect(out.version).toBe(56);
    expect(out.gameState.buildings.observatory.level).toBe(0);
    expect(out.gameState.buildings.refinery.level).toBe(0);
    expect(out.gameState.buildings.cryo_vault.level).toBe(3);
  });
});
