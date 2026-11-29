import { settleHome } from '../systems/TerritorySystem';
import { PHASE_ORDER, Phase } from '../phases/phases';
import { advanceIntruder } from '../systems/Intruders';
import type { GameState } from '../state/GameState';
import type { EventSink } from './events';
import type { ResourceSystem } from '../systems/ResourceSystem';
import type { SoldierSystem } from '../systems/SoldierSystem';
import type { MapSystem } from '../systems/MapSystem';
import type { TerritorySystem } from '../systems/TerritorySystem';
import { tickExpeditions, expeditionOutcome, applyOutcome, returnNote, tileLabel } from '../systems/ExpeditionSystem';
import { tickForays } from '../systems/Forays';
import { explorationResult, explorationRolls, resolveExploration, resolveProbe, tickExplorations, tickProbeSwarm, tickProbes } from '../systems/ExplorationSystem';
import { tickResearch } from '../systems/ResearchSystem';
import { tickConversions } from '../systems/ResourceConversionSystem';
import { isEntropyWarn, tickEntropy } from '../systems/EntropySystem';
import { tickAutoProduction } from './AutoProductionLoop';
import { tickAutomationTargets } from '../systems/AutomationTargets';
import { tickStarvation } from '../systems/Starvation';
import { rngStream, type RngStream } from '../utils/rng';
import { MS_PER_SEC } from '../data/constants';
import { roleBalance } from '../data/balance/roles';
import { getAssignedWorkers } from '../systems/ResourceSystem';

/**
 * Advance the simulation by one step of `dtSec` (Story 2.5, AR4): the live
 * tick (main's `step`, 50 ms) and offline catch-up both run it. Every system
 * here gives the same result for one long step as for many short ones, within
 * the tolerance stated in `tests/unit/engine/stepLength.test.ts`.
 * Pure: events go to `events`, the state is returned, nothing is written.
 *
 * Randomness (Story 3.1, ADR 0005): shared draws (the map) come from `rng`,
 * the tick context's stream (live) or a stream opened on `state.rng`
 * (catch-up), and the returned state carries its advanced state. Timed
 * outcomes (expeditions, explorations, probe launches) use keyed streams, so
 * they draw per game time, not per call, and step length can't change them.
 */
export function processTick(
  state: GameState,
  resourceSystem: ResourceSystem,
  soldierSystem: SoldierSystem,
  mapSystem: MapSystem,
  territorySystem: TerritorySystem,
  events: EventSink,
  dtSec: number,
  skipDeterministicResources: boolean = false,
  rng: RngStream = rngStream(state.rng),
  /** Starvation (Story 9.16): catch-up holds it until the food would have run out, and floors the eaters. */
  starvation: { readonly allowed?: boolean; readonly dtSec?: number; readonly maxDeaths?: number } = {},
): GameState {
  let workingState = state;

  // Generate map if tiles are all empty
  if (state.mapTiles.length > 0 && state.mapTiles.every((t) => t.type === 'empty' && !t.discovered)) {
    workingState = mapSystem.generateMap(workingState, undefined, rng);
  }
  // Expansion's starting ground (Story 6.2): the home tile, once, whenever a colony in Expansion or later has none.
  workingState = settleHome(workingState, PHASE_ORDER.indexOf(workingState.phase as Phase) >= PHASE_ORDER.indexOf(Phase.EXPANSION));

  const bonuses = territorySystem.getBonuses(workingState);
  let newState = resourceSystem.tick(workingState, bonuses, dtSec, skipDeterministicResources, events);

  // Track gross food produced for prestige system
  // Skip when using closed-form offline computation (already counted above)
  if (!skipDeterministicResources) {
    const pWorkers = workingState.resources.workers;
    const pAssigned = workingState.workersAssigned;
    const pGatherCount = pAssigned.gather;
    const pUnassignedCount = pWorkers - getAssignedWorkers(workingState);
    const pBaseFoodProduced = pGatherCount * roleBalance.gatherFoodPerSec + Math.max(0, pUnassignedCount) * roleBalance.idleFoodPerSec;
    // Outposts (Story 6.3): the colony's territory food a second.
    const pTerritoryFood = bonuses.food ?? 0;
    const pGrossFoodProduced = (pBaseFoodProduced + pTerritoryFood) * dtSec;
    newState = {
      ...newState,
      prestige: {
        ...newState.prestige,
        totalFoodProduced: newState.prestige.totalFoodProduced + pGrossFoodProduced,
      },
    };
  }

  newState = soldierSystem.tick(newState, dtSec, events);
  // An intruder in the nest (Story 9.23) does its harm and leaves on the same formula live and in catch-up.
  newState = advanceIntruder(newState, Math.round(dtSec * MS_PER_SEC), events);
  // Automation and the prestige auto egg layer: whole eggs, into the egg pipeline.
  newState = tickAutoProduction(newState, dtSec);
  // Automation targets (Story 4.10): after the step's production, so it can pay; offline too.
  newState = tickAutomationTargets(newState, dtSec, events, bonuses);
  // Starvation (Story 9.16): after the step's food and upkeep, deaths shrink the colony to fit.
  // Catch-up holds it while the food would still have lasted: no stretch is running then.
  if (starvation.allowed !== false) newState = tickStarvation(newState, starvation.dtSec ?? dtSec, { bonuses, maxDeaths: starvation.maxDeaths });
  else if (newState.starvation.ms > 0) newState = { ...newState, starvation: { ...newState.starvation, ms: 0, stretchDeaths: 0 } };

  // Expeditions (Story 6.5): tick their clocks; each one back resolves by its own rolls and is announced as rolled.
  newState = tickExpeditions(newState, dtSec);
  for (const exp of newState.expeditions) {
    if (exp.remainingMs <= 0) {
      const o = expeditionOutcome(newState, exp);
      const before = newState;
      newState = applyOutcome(newState, exp, o);
      const note = returnNote(before, newState, exp, o);
      events.emit('expedition_return', {
        destination: exp.destination,
        target: exp.target,
        result: o.result,
        food: o.loot.food ?? 0,
        stone: o.loot.stone ?? 0,
        nectar: 0,
        wood: o.loot.wood ?? 0,
        loot: o.loot,
        scoutsReturned: exp.scouts - o.scoutsLost,
        warriorsReturned: exp.warriors - o.warriorsLost,
        scoutsLost: o.scoutsLost,
        warriorsLost: o.warriorsLost,
        revealed: o.revealed,
        tilesDiscovered: o.revealed.length,
        ...note,
      });
      workingState = newState;
    }
  }

  // Forays (Story 10.2, ADR 0053): the pool refills, the one trip out counts down and comes home on its own keyed roll.
  const foray = tickForays(newState, dtSec);
  newState = foray.state;
  if (foray.returned) {
    const { target, planet, party, outcome } = foray.returned;
    const destination = planet ?? (newState.mapTiles[target] ? tileLabel(newState.mapTiles[target]) : '');
    events.emit('foray_return', { target, destination, ...(planet ? { planet } : {}), party, lost: outcome.lost, result: outcome.result, loot: outcome.loot });
    workingState = newState;
  }

  // Space exploration system (Story 7.2): tick timers and resolve completed ones on their own keyed rolls.
  newState = tickExplorations(newState, dtSec);
  for (const exp of newState.spaceExplorations) {
    if (exp.remainingMs <= 0) {
      const before = newState.resources;
      const result = explorationResult(explorationRolls(newState, exp).float(), exp.risk);
      newState = resolveExploration(newState, exp);
      events.emit('exploration_return', {
        destination: exp.destination,
        result,
        voidCrystals: newState.resources.voidCrystals - before.voidCrystals,
        antimatter: newState.resources.antimatter - before.antimatter,
        darkMatter: newState.resources.darkMatter - before.darkMatter,
        food: newState.resources.food - before.food,
      });
      workingState = newState;
    }
  }

  // Probes (Story 7.2): they tick and come back, returning their scouts.
  newState = tickProbes(newState, dtSec);
  for (const probe of newState.spaceProbes) {
    if (probe.remainingMs <= 0) {
      newState = resolveProbe(newState, probe);
      events.emit('probe_return', { destination: probe.destination, scouts: probe.scouts });
      workingState = newState;
    }
  }

  // Probe Swarm: auto-launch explorations when enough surveyData accumulated
  newState = tickProbeSwarm(newState, dtSec);
  workingState = newState;

  // Tick research progress
  newState = tickResearch(newState, dtSec);

  // Resource conversions
  newState = tickConversions(newState, dtSec);

  // Entropy accumulation (GM-10); crossing the warn mark is a moment of its own (Story 7.11).
  const wasWarn = isEntropyWarn(newState);
  newState = tickEntropy(newState, dtSec);
  if (!wasWarn && isEntropyWarn(newState)) events.emit('entropy_warn', { entropy: Math.floor(newState.entropy) });

  // Advance playTimeMs
  newState = {
    ...newState,
    rng: rng.state,
    stats: {
      ...newState.stats,
      playTimeMs: newState.stats.playTimeMs + (dtSec * MS_PER_SEC),
    },
  };

  return newState;
}
