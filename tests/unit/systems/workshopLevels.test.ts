import { describe, expect, it } from 'vitest';
import { canBuild, getEffects, isBuildingOpen, type BuildingType } from '../../../src/systems/BuildingSystem';
import { BUILDING_MAX_LEVEL, BUILDING_UNLOCK_PHASE } from '../../../src/data/content/buildings';
import { Phase } from '../../../src/phases/phases';
import { isItemAffordable } from '../../../src/systems/NextAction';
import type { GameState } from '../../../src/state/GameState';
import { makeState } from '../helpers/makeState';

/**
 * Story 4.8: a level that changes nothing is not a choice. Silk Weaving and
 * the Chitin Armory only open their equipment, so they stop at the level that
 * does it, and BUILD stops selling them there.
 */

const LOTS = 1e12;
const rich = (b: BuildingType, level: number): GameState =>
  makeState({
    // Story 7.5: Space's buildings are sold from Space and paid in the space resources.
    phase: BUILDING_UNLOCK_PHASE[b] === Phase.SPACE ? 'space' : 'combat',
    resources: { food: LOTS, wood: LOTS, stone: LOTS, nectar: LOTS, voidCrystals: LOTS, antimatter: LOTS, darkMatter: LOTS },
    combatResources: { chitin: LOTS, silk: LOTS, venom: LOTS },
    buildings: { [b]: { level } },
  });

describe('workshops stop at the level that opens their equipment (Story 4.8)', () => {
  for (const [b, max] of Object.entries(BUILDING_MAX_LEVEL) as [BuildingType, number][]) {
    it(`${b} changes nothing past Lv.${max}, and is not sold there`, () => {
      expect(getEffects(b, max + 1)).toEqual(getEffects(b, max));
      expect(canBuild(b, rich(b, max - 1))).toBe(true);
      expect(isBuildingOpen(b, rich(b, max))).toBe(false);
      expect(canBuild(b, rich(b, max))).toBe(false);
      expect(isItemAffordable(rich(b, max), { kind: 'building', id: b })).toBe(false);
    });
  }

  it('covers both workshops, the one-level mess hall (Story 9.24) and the Space buildings whose cut tops out (Story 7.5)', () => {
    expect(Object.keys(BUILDING_MAX_LEVEL).sort()).toEqual(['chitin_armory', 'mess_hall', 'observatory', 'shield_array', 'silk_weaving']);
  });
});
