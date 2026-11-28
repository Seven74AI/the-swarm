import type { GameState } from '../state/GameState';
import { reinforceBalance } from '../data/balance/reinforce';
import { digBalance } from '../data/balance/dig';
import { PERCENT } from '../data/constants';
import { Phase } from '../phases/phases';

/**
 * Reinforced rooms (Story 9.21, FR67): shoring up the dug rooms lets more
 * creatures fit before crowding bites. Pure functions; they never write the
 * state given. The room space they add is read by `systems/Crowding.ts`.
 */

/** The level bought (0 for an older save until it migrates). */
function level(s: GameState): number {
  return Math.max(0, Math.floor(s.dig.reinforced ?? 0));
}

/** The room space reinforcement adds: `floor(roomsDug × roomSize × perLevel × level / 100)`. */
export function reinforcedSpace(s: GameState): number {
  return Math.floor((s.dig.roomsDug * digBalance.roomSize * reinforceBalance.perLevel * level(s)) / PERCENT);
}

/** Stone for level `level + 1`. */
export function getReinforceCost(at: number): { readonly stone: number } {
  return { stone: Math.floor(reinforceBalance.baseCost * reinforceBalance.costMultiplier ** Math.max(0, at)) };
}

/** On sale: from Colony on, once the nest has been crowded this run, below the last level. */
export function isReinforceOpen(s: GameState): boolean {
  return s.phase !== Phase.EGG_LAYING && s.dig.crowdedThisRun === true && level(s) < reinforceBalance.maxLevel;
}

export function canBuyReinforcement(s: GameState): boolean {
  return isReinforceOpen(s) && s.resources.stone >= getReinforceCost(level(s)).stone;
}

/** Buy one level: the stone goes, the rooms hold more before they crowd. Unchanged when it can't be bought. */
export function buyReinforcement(s: GameState): GameState {
  if (!canBuyReinforcement(s)) return s;
  const at = level(s);
  return {
    ...s,
    resources: { ...s.resources, stone: s.resources.stone - getReinforceCost(at).stone },
    dig: { ...s.dig, reinforced: at + 1 },
  };
}
