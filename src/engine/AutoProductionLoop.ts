import type { GameState } from '../state/GameState';
import { getAutoEggRate } from '../systems/AutomationSystem';
import { getPrestigeBonuses } from '../systems/PrestigeBonusSystem';
import { resourceBalance } from '../data/balance/resources';
import { automationCount } from '../systems/AutomationTargets';


/** Eggs the brood can still take before the lay target (Story 4.10's `lay` row counts eggs and larvae waiting). */
function broodRoom(state: GameState): number {
  return state.automation.targets.lay.target - automationCount(state, 'lay');
}

/**
 * Eggs laid a second without a tap: automation (when enabled) plus the
 * prestige auto egg layer.
 */
export function getAutoLayRate(state: GameState): number {
  // Story 7.10: like the queen (Story 4.10), it lays only while the brood waiting is under the lay target.
  if (broodRoom(state) <= 0) return 0;
  const automation = state.autoProduction.enabled ? getAutoEggRate(state) : 0;
  const layer = getPrestigeBonuses(state).autoEggLayer ? resourceBalance.autoEggLayerPerSec : 0;
  return automation + layer;
}

/**
 * AutoProductionLoop — per-tick auto egg generation.
 *
 * Uses the same fractional-progress pattern as the resource pipelines:
 * rate * dtSec is accumulated, floor() determines how many whole eggs are laid
 * (any step length lays the same eggs, Story 2.5). Every egg laid enters the
 * egg pipeline, so it hatches like a tapped one.
 */
export function tickAutoProduction(
  state: GameState,
  dtSec: number,
): GameState {
  const rate = getAutoLayRate(state);
  if (rate <= 0) return state;

  const progress = state.autoProduction.progress + rate * dtSec;
  // Never past the lay target, whatever the step length; at it, no fraction is banked for a burst later.
  const room = broodRoom(state);
  const eggsProduced = Math.min(Math.floor(progress), room);
  const remaining = eggsProduced === room ? 0 : progress - eggsProduced;

  if (eggsProduced <= 0) {
    return {
      ...state,
      autoProduction: {
        ...state.autoProduction,
        progress,
      },
    };
  }

  return {
    ...state,
    resources: {
      ...state.resources,
      eggs: state.resources.eggs + eggsProduced,
    },
    eggPipeline: {
      ...state.eggPipeline,
      count: state.eggPipeline.count + eggsProduced,
    },
    stats: {
      ...state.stats,
      totalEggsLaid: state.stats.totalEggsLaid + eggsProduced,
    },
    autoProduction: {
      ...state.autoProduction,
      progress: remaining,
    },
  };
}
