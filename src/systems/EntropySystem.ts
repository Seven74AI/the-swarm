import type { GameState } from '../state/GameState';
import { prestigeBalance } from '../data/balance/prestige';
import { entropyBalance } from '../data/balance/entropy';
import { PHASE_ORDER, Phase } from '../phases/phases';

/**
 * Entropy (Story 7.4, FR50): a meter raised by the dark matter held. Past
 * each threshold it cuts every production rate (`entropyProductionShare`,
 * applied in `computeResourceRates`, so live and offline play erode the
 * same way); at its top, a prestige earns bonus Legacy Points. The Entropy
 * Dampener slows the rise. Entropy resets on prestige.
 */
const E = entropyBalance;

/** Maximum entropy value (representing 100%). */
export const ENTROPY_MAX = E.max;

/** Entropy's rise a second of game time (Story 7.4: the unit is per second). */
export function getEntropyRate(state: GameState): number {
  // Story 7.4: a Space trade-off. Dark matter first drops in Expansion, but entropy rises (and the meter shows) only from Space on.
  if (PHASE_ORDER.indexOf(state.phase as Phase) < PHASE_ORDER.indexOf(Phase.SPACE)) return 0;
  const darkMatter = state.resources.darkMatter;
  if (darkMatter <= 0) return 0;
  return darkMatter * E.risePerDarkMatterPerSec * Math.pow(E.dampener.riseShare, state.entropyDampener.level);
}

/**
 * Tick entropy accumulation.
 *
 * @param state Current game state (not mutated).
 * @param dtSec Delta time in seconds.
 * @returns New game state with updated entropy value.
 */
export function tickEntropy(state: GameState, dtSec: number): GameState {
  if (state.entropy >= ENTROPY_MAX) return state;
  const rate = getEntropyRate(state);
  if (rate <= 0) return state;
  return { ...state, entropy: Math.min(state.entropy + rate * dtSec, ENTROPY_MAX) };
}

/**
 * Entropy as the player sees it (Story 3.3, FR34): a meter from 0 to
 * `ENTROPY_MAX`, rounded to a whole percent. Entropy is not a resource: it
 * lives outside `state.resources`, accumulates as a fraction and is never
 * spent, so only the display rounds it.
 */
export function entropyMeter(state: GameState): number {
  return Math.min(ENTROPY_MAX, Math.max(0, Math.round(state.entropy)));
}

/** The highest threshold reached (its `at`), or 0 below the first. */
export function getEntropyThresholdLevel(state: GameState): number {
  let level = 0;
  for (const t of E.thresholds) if (state.entropy >= t.at) level = t.at;
  return level;
}

/** The share of production entropy leaves (Story 7.4): 1 below the first threshold, never below the floor. */
export function entropyProductionShare(state: GameState): number {
  let cut = 0;
  for (const t of E.thresholds) if (state.entropy >= t.at) cut = t.productionCut;
  return Math.max(E.floor, 1 - cut);
}

/** Whether the meter reads `warn` (above 75 %, UX-DR45). */
export function isEntropyWarn(state: GameState): boolean {
  return state.entropy > E.warnAbove;
}

/** The Entropy Dampener's price for its next level (whole resources). */
export function dampenerCost(level: number): { readonly voidCrystals: number; readonly stone: number } {
  const g = Math.pow(E.dampener.costGrowth, Math.max(0, level));
  return { voidCrystals: Math.floor(E.dampener.cost.voidCrystals * g), stone: Math.floor(E.dampener.cost.stone * g) };
}

/** Why the Entropy Dampener can't be built now, or null. */
export function dampenerRefusal(state: GameState): 'max_level' | 'cannot_afford' | null {
  const level = state.entropyDampener.level;
  if (level >= E.dampener.maxLevel) return 'max_level';
  const cost = dampenerCost(level);
  if (state.resources.voidCrystals < cost.voidCrystals || state.resources.stone < cost.stone) return 'cannot_afford';
  return null;
}

/** Build the Entropy Dampener's next level. Same state when it can't be built. */
export function buildEntropyDampener(state: GameState): GameState {
  if (dampenerRefusal(state)) return state;
  const cost = dampenerCost(state.entropyDampener.level);
  return {
    ...state,
    resources: { ...state.resources, voidCrystals: state.resources.voidCrystals - cost.voidCrystals, stone: state.resources.stone - cost.stone },
    entropyDampener: { level: state.entropyDampener.level + 1 },
  };
}

/** Reset entropy on prestige. Entropy goes to 0, dampener level is preserved. */
export function resetEntropy(state: GameState): GameState {
  return { ...state, entropy: 0 };
}

/**
 * Bonus Legacy Points from entropy on prestige (kept, Story 7.4):
 * `floor(entropy × prestigeBalance.lp.entropyLpPerPoint)`, only once entropy
 * reaches `ENTROPY_MAX`.
 */
export function calculateEntropyPrestigeBonus(state: GameState): number {
  if (state.entropy < ENTROPY_MAX) return 0;
  return Math.floor(state.entropy * prestigeBalance.lp.entropyLpPerPoint);
}

/** The bonus a prestige would earn at full entropy (shown on the prestige card before the press). */
export function entropyPrestigeBonusAtMax(): number {
  return Math.floor(ENTROPY_MAX * prestigeBalance.lp.entropyLpPerPoint);
}
