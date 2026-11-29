import { hasPurchased } from './PrestigeBonusSystem';
import { legacyLimitBalance } from '../data/balance/prestigeBonuses';
import type { GameState, SpaceExploration, SpaceProbe } from '../state/GameState';
import { PLANETS, type PlanetDef } from '../data/planets';
import { spaceBalance, type SpaceCost } from '../data/balance/space';
import { getEffects } from './BuildingSystem';
import { MS_PER_SEC, TICK_MS } from '../data/constants';
import { STREAM_KEYS, hashString, intBetween, keyedStream, pick, type RngStream } from '../utils/rng';

/** Key the keyed streams of explorations and probe launches apart (Story 3.1). */
const EXPLORATION_KEY = STREAM_KEYS.exploration;
const PROBE_TICK_KEY = STREAM_KEYS.probeTick;
const PROBE_PLANET_KEY = STREAM_KEYS.probePlanet;

const B = spaceBalance;

/**
 * The rolls of one exploration (Story 3.1): fixed by the game's seed, the run
 * (prestige count) and the exploration's id, so it comes back the same
 * whatever the step length or the order it resolves in.
 */
export function explorationRolls(state: GameState, exploration: SpaceExploration): RngStream {
  return keyedStream(state.seed, state.prestige.count, EXPLORATION_KEY, hashString(exploration.id));
}

export const MAX_ACTIVE_EXPLORATIONS: number = B.explorationSlots;

/** Probes the player can have out at once. */
export const MAX_PROBES: number = B.probeSlots;

/** Survey data threshold to activate probe swarm auto-launching. */
export const PROBE_SWARM_THRESHOLD: number = B.swarm.threshold;

/** Survey data gained per successful exploration completion. */
export const SURVEY_DATA_PER_EXPLORATION: number = B.surveyPerReturn;

export function planetOf(destination: string): PlanetDef | null {
  return PLANETS.find((p) => p.name === destination) ?? null;
}

/** An exploration's risk (Story 7.2), cut by the Shield Array's share (Story 7.5). */
export function explorationRisk(state: GameState, destination: string): number {
  const type = planetOf(destination)?.type;
  const base = type ? B.risk[type] : B.risk.gas;
  const cut = getEffects('shield_array', state.buildings.shield_array?.level ?? 0).explorationRiskCut ?? 0;
  return base * (1 - cut);
}

/**
 * How long a trip to `destination` takes (Story 7.2, decision #89): hours by
 * the planet's distance, shorter on a better ship and with more survey data,
 * never below `trip.minMs`. Explorations and probes take the same time.
 */
export function explorationLengthMs(state: GameState, destination: string): number {
  const t = B.trip;
  const distance = B.distance[destination] ?? B.defaultDistance;
  const level = Math.max(1, state.spaceship.level);
  const ship = Math.pow(t.perShipLevel, level - 1);
  const survey = 1 + state.resources.surveyData * t.surveySpeedUp;
  // Story 7.5: the Observatory shortens every trip.
  const observatory = 1 - (getEffects('observatory', state.buildings.observatory?.level ?? 0).tripCut ?? 0);
  return Math.max(t.minMs, Math.floor(((t.baseMs + distance * t.perDistanceMs) * ship * observatory) / survey));
}

/** Pure factory: a new running exploration with the next sequential id. */
export function createExploration(state: GameState, destination: string): SpaceExploration {
  const durationMs = explorationLengthMs(state, destination);
  return {
    id: `spc_${state.nextIds.exploration}`,
    status: 'running',
    destination,
    remainingMs: durationMs,
    durationMs,
    risk: explorationRisk(state, destination),
  };
}

/** Pure factory: a new running probe with the next sequential id. */
export function createProbe(state: GameState, destination: string, scouts: number): SpaceProbe {
  const durationMs = explorationLengthMs(state, destination);
  return {
    id: `probe_${state.nextIds.probe}`,
    status: 'running',
    destination,
    scouts,
    remainingMs: durationMs,
    durationMs,
  };
}

/**
 * Send a probe: needs the ship, a scout and a free probe slot. Returns the
 * same state when it can't launch.
 */
export function launchProbe(state: GameState, destination: string): GameState {
  const scouts = B.probeScouts;
  if (state.spaceship.level <= 0) return state;
  if (state.soldiers.scouts < scouts) return state;
  if (state.spaceProbes.length >= MAX_PROBES) return state;

  return {
    ...state,
    nextIds: { ...state.nextIds, probe: state.nextIds.probe + 1 },
    soldiers: { ...state.soldiers, scouts: state.soldiers.scouts - scouts },
    spaceProbes: [...state.spaceProbes, createProbe(state, destination, scouts)],
  };
}

/** Why PROBE would refuse a launch now, or null (Story 7.3: the peek and the action read the same rule). */
export function probeRefusal(state: GameState): 'locked' | 'slots_full' | 'no_soldiers' | null {
  if (state.spaceship.level <= 0) return 'locked';
  if (state.spaceProbes.length >= MAX_PROBES) return 'slots_full';
  if (state.soldiers.scouts < B.probeScouts) return 'no_soldiers';
  return null;
}

/** Why EXPLORE would refuse `destination` now, or null (Story 7.2). */
export function exploreRefusal(state: GameState, destination: string): 'locked' | 'unknown_id' | 'slots_full' | null {
  if (state.spaceship.level <= 0) return 'locked';
  if (!planetOf(destination)) return 'unknown_id';
  if (state.spaceExplorations.length >= MAX_ACTIVE_EXPLORATIONS) return 'slots_full';
  return null;
}

export function launchExploration(state: GameState, destination: string): GameState {
  if (state.spaceExplorations.length >= MAX_ACTIVE_EXPLORATIONS) return state;

  const exploration = createExploration(state, destination);
  const discoveredPlanets = state.discoveredPlanets.includes(destination)
    ? state.discoveredPlanets
    : [...state.discoveredPlanets, destination];

  return {
    ...state,
    nextIds: { ...state.nextIds, exploration: state.nextIds.exploration + 1 },
    spaceExplorations: [...state.spaceExplorations, exploration],
    discoveredPlanets,
  };
}

/** Count every running exploration down by the tick's game time. */
export function tickExplorations(state: GameState, dtSec: number): GameState {
  if (state.spaceExplorations.length === 0) return state;
  const dtMs = Math.round(dtSec * MS_PER_SEC);
  return {
    ...state,
    spaceExplorations: state.spaceExplorations.map((exp) => ({ ...exp, remainingMs: exp.remainingMs - dtMs })),
  };
}

/** What an exploration's return roll means (Story 7.2): the result sheet's headline. */
export type ExplorationResult = 'success' | 'partial' | 'failure';

/** The result of a roll against an exploration's risk. */
export function explorationResult(roll: number, risk: number): ExplorationResult {
  if (roll < risk) return 'failure';
  if (roll < risk + B.partialBand) return 'partial';
  return 'success';
}

/** A return's whole loot (Story 7.2): the planet type's loot, times the ship's level and the result's share, floored. */
export function explorationLoot(state: GameState, destination: string, result: ExplorationResult): Partial<SpaceCost> {
  if (result === 'failure') return {};
  const type = planetOf(destination)?.type ?? 'rocky';
  const share = (result === 'partial' ? B.partialShare : 1) * Math.max(1, state.spaceship.level);
  const out: Partial<Record<keyof SpaceCost, number>> = {};
  // Star Charts (Story 10.5): more of the space resources, the food unchanged.
  const charts = hasPurchased(state, 'star_charts') ? 1 + legacyLimitBalance.spaceLootShare : 1;
  for (const [k, n] of Object.entries(B.loot[type]) as [keyof SpaceCost, number][]) {
    const got = Math.floor(n * share * (k === 'food' ? 1 : charts));
    if (got > 0) out[k] = got;
  }
  return out;
}

export function resolveExploration(
  state: GameState,
  exploration: SpaceExploration,
  rng: RngStream = explorationRolls(state, exploration),
): GameState {
  if (!state.spaceExplorations.some((e) => e.id === exploration.id)) return state;

  const result = explorationResult(rng.float(), exploration.risk);
  const loot = explorationLoot(state, exploration.destination, result);
  const r = { ...state.resources };
  for (const [k, n] of Object.entries(loot) as [keyof SpaceCost, number][]) r[k] = r[k] + n;
  if (result !== 'failure') {
    r.surveyData = r.surveyData + Math.floor(B.surveyPerReturn * (result === 'partial' ? B.partialShare : 1));
    // A space anomaly: a few more void crystals.
    if (rng.float() < B.anomalyChance) r.voidCrystals = r.voidCrystals + intBetween(rng, B.anomalyCrystals.min, B.anomalyCrystals.max);
  }

  const exploredPlanets = state.exploredPlanets.includes(exploration.destination) ? state.exploredPlanets : [...state.exploredPlanets, exploration.destination];
  return {
    ...state,
    resources: r,
    exploredPlanets,
    spaceExplorations: state.spaceExplorations.filter((e) => e.id !== exploration.id),
  };
}

/** Count every probe down by the tick's game time (Story 7.2: before it, nothing did). */
export function tickProbes(state: GameState, dtSec: number): GameState {
  if (state.spaceProbes.length === 0) return state;
  const dtMs = Math.round(dtSec * MS_PER_SEC);
  return { ...state, spaceProbes: state.spaceProbes.map((p) => ({ ...p, remainingMs: p.remainingMs - dtMs })) };
}

/**
 * A probe back home (Story 7.2): its scouts return, the planet is discovered
 * and the survey data rises. No roll: a probe always comes back.
 */
export function resolveProbe(state: GameState, probe: SpaceProbe): GameState {
  if (!state.spaceProbes.some((p) => p.id === probe.id)) return state;
  const discoveredPlanets = state.discoveredPlanets.includes(probe.destination) ? state.discoveredPlanets : [...state.discoveredPlanets, probe.destination];
  return {
    ...state,
    soldiers: { ...state.soldiers, scouts: state.soldiers.scouts + probe.scouts },
    resources: { ...state.resources, surveyData: state.resources.surveyData + B.surveyPerProbe },
    discoveredPlanets,
    spaceProbes: state.spaceProbes.filter((p) => p.id !== probe.id),
  };
}

/**
 * Probe Swarm passive: when surveyData >= PROBE_SWARM_THRESHOLD,
 * auto-launch explorations periodically. This follows the idle game
 * pattern where manual actions become automated as you progress.
 *
 * Each tick of game time launches with a chance. The roll for a tick is fixed
 * by the game's seed, the run and that tick's number (Story 3.1), and the
 * planet by the seed and the new exploration's id, so one long step launches
 * exactly what many short ones would (Story 2.5), with no draw per call.
 *
 * Returns the updated state, or the same state if no auto-launch occurred.
 */
export function tickProbeSwarm(state: GameState, dtSec: number): GameState {
  const ticks = Math.round(Math.round(dtSec * MS_PER_SEC) / TICK_MS);
  const firstTick = Math.round(state.stats.playTimeMs / TICK_MS);
  let s = state;
  for (let i = 0; i < ticks; i++) {
    const surveyData = s.resources.surveyData;
    if (surveyData < PROBE_SWARM_THRESHOLD) return s;
    if (s.spaceExplorations.length >= MAX_ACTIVE_EXPLORATIONS) return s;

    const chance = Math.min(1, B.swarm.baseChance + (surveyData - PROBE_SWARM_THRESHOLD) * B.swarm.chancePerPoint);
    const roll = keyedStream(s.seed, s.prestige.count, PROBE_TICK_KEY, firstTick + i).float();
    if (roll >= chance) continue;

    const id = `spc_${s.nextIds.exploration}`;
    const planet = pick(keyedStream(s.seed, s.prestige.count, PROBE_PLANET_KEY, hashString(id)), PLANETS);
    s = launchExploration(s, planet.name);
  }
  return s;
}
