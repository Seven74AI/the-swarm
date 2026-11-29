import { forayBalance } from '../data/balance/forays';
import { ROLES, type RoleId } from '../data/content/roles';
import { forayLoot, forayRefusal, forayResource, forayRisk, spaceForayLoot, spaceForayRefusal, spaceForayResource, spaceLootMultiplier } from '../systems/Forays';
import { dueTips } from '../systems/Tips';
import type { TipId } from '../data/content/tips';
import { starveOrder } from '../systems/Starvation';
import type { IntruderKind, IntruderTarget } from '../data/content/intruders';
import { intruderBalance } from '../data/balance/intruders';
import { intruderRatePerSec, intruderStayMs } from '../systems/Intruders';
import type { FindKind } from '../data/content/finds';
import { computed, type ReadonlySignal } from '@preact/signals-core';
import { gameState } from './gameSignal';
import { TileType, type GameState, type PhaseGoal } from './GameState';
import { getEffects } from '../systems/BuildingSystem';
import { armyUpkeepPerSec, computeResourceRates, foodParts, isStarving, type FoodParts } from '../systems/ResourceSystem';
import { affordableKeys } from './affordances';
import { getBuildAction, getNextAction, type NextAction } from '../systems/NextAction';
import { assignedTotal, freeWorkers, getReallocation, moveWorkers, netFoodPerSec, workforceTotal, type Reallocation } from '../systems/Workforce';
import { nestEnemy, raidRefusal } from '../systems/Raids';
import { ENEMIES, TRAITS, enemyCardTitle } from '../data/content/enemies';
import { expeditionDurationMs, expeditionRefusal, expeditionRisk, shownDepth } from '../systems/ExpeditionSystem';
import { TerritorySystem, busiestOutpost, claimRefusal, claimedCount, outpostCapOf, frontier, getClaimCost, outposts, postRefusal, postedOn } from '../systems/TerritorySystem';
import { territoryBalance, type TerritoryResource } from '../data/balance/territory';
import { PHASE_ORDER, Phase } from '../phases/phases';
import { getSoldierDefense, getSoldierMaxHp, getSoldierSpeed, getSoldierStrength } from '../systems/SoldierSystem';
import { canChoose } from '../systems/DecisionSystem';
import { getEnemyDef, scaleEnemy } from '../systems/EnemySystem';
import { assessMatchup, type Matchup } from '../systems/CombatRounds';
import { getDecision } from '../data/content/decisions';
import { narrativeBalance } from '../data/balance/narrative';
import { canPurchaseMutation, isMutationUnlocked } from '../systems/MutationSystem';
import {
  canBuildAuto,
  canResearch,
  getAutoEggRate,
  type AutomationBuildingType,
  type ResearchType,
} from '../systems/AutomationSystem';
import {
  getConversionDefs,
  getConversionRate,
  canBuildParticleLab,
  isConversionUnlocked,
  type ConversionId,
} from '../systems/ResourceConversionSystem';
import { canBuild, isBuildingOpen, isBuildingUnlocked, type BuildingType } from '../systems/BuildingSystem';
import { canStartProject, getAssignedResearchers, getProjectStatus } from '../systems/ResearchSystem';
import {
  canPurchasePrestigeUpgrade,
  isLegacyRevealed,
  legacyPointsAward,
  isPrestigeAvailable,
  isRequirementMet,
  PRESTIGE_REQUIREMENTS,
  type PrestigeRequirementId,
} from '../systems/PrestigeSystem';
import { getOfflineCapMs, getOfflineEfficiency } from '../systems/OfflineProgression';
import { dampenerCost, dampenerRefusal, entropyMeter, entropyPrestigeBonusAtMax, entropyProductionShare, isEntropyWarn } from '../systems/EntropySystem';
import { entropyBalance } from '../data/balance/entropy';
import { prestigeBalance } from '../data/balance/prestige';
import {
  automationBlock,
  automationCount,
  automationStatus,
  isAutomationShown,
  type AutomationStatus,
} from '../systems/AutomationTargets';
import type { AutomationBlock, AutomationVerb } from '../data/content/automation';
import type { PrestigeUpgradeId } from '../data/prestigeTree';
import { progressionBalance } from '../data/balance/progression';
import { HOUR_MS, PERCENT } from '../data/constants';
import { PLANETS } from '../data/planets';
import { spaceBalance, type PlanetType } from '../data/balance/space';
import type { PlanetState } from '../data/content/stars';
import type { RefusalReason } from '../actions/result';
import { exploreRefusal, explorationLengthMs, explorationLoot, explorationRisk, probeRefusal } from '../systems/ExplorationSystem';
import { MAX_SHIP_LEVEL, canAffordShipCost, getShipCost, shipName } from '../systems/SpaceshipSystem';
import { canBuyAutoDig, canBuyMandibles, isAutoDigOpen, isMandiblesOpen, nextRoom, ownPressPoints, type NextRoom } from '../systems/Dig';
import { mandibleBalance } from '../data/balance/mandibles';
import { reinforceBalance } from '../data/balance/reinforce';
import { canBuyReinforcement, isReinforceOpen } from '../systems/Reinforce';
import { digBalance } from '../data/balance/dig';
import { feedRefusal, freeRooms, waitingLarvae } from '../systems/Brood';
import { resourceFlows, type ResourceFlows } from '../systems/ResourceFlows';
import { getVerdict, settlesText, verdictText, type Verdict } from '../systems/Verdict';
import type { ResearchProjectId, ResearchProjectStatus } from './GameState';
import { getCrowding } from '../systems/Crowding';
import { getFoodLimit } from '../systems/FoodLimit';
import { formatFull, formatSheetRate, formatTime } from '../utils/format';
import { MS_PER_SEC } from '../data/constants';
import { plainRooms, roomJobCost, roomJobRefusal, ROOM_JOB_IDS, type RoomJobId, type RoomSlot } from '../systems/RoomJobs';
import type { RoomJobRefusal } from '../data/content/roomJobs';
import { sceneBalance } from '../data/balance/scene';
import { nestViewOf, sameNestView, type NestView } from './nestView';
import { conditionMet, goalFor, goalPercent, type GoalCondition, type Transition } from '../phases/transitions';

export type { GoalCondition, Transition } from '../phases/transitions';
export type { MoveSource, Reallocation } from '../systems/Workforce';
export type { ActionIntent, NextAction, NextActionRule, NoAction, SuggestedAction } from '../systems/NextAction';

/**
 * Slice selectors over the single game-state signal (ADR 0001, arch D5, #186).
 *
 * `gameState` is one signal: an effect that reads `gameState.value.x` re-runs on every write, 20 times a
 * second. A `computed` slice notifies its dependents only when the value it returns changes (`===`), so
 * an effect that reads `selectBuildings.value` stays quiet on a tick that only changes food.
 *
 * Rules:
 * - UI code reads state only through these selectors, never `gameState.value`.
 * - Slices return the state's own references; never build a fresh object or array here, or the
 *   selector notifies on every write. Derive primitives (numbers, booleans, strings) instead.
 * - Ticks write one new state with spreads; untouched slices keep their reference, which is what
 *   keeps their selectors quiet. Recycling or mutating state objects would break this.
 */

function slice<K extends keyof GameState>(key: K): ReadonlySignal<GameState[K]> {
  return computed(() => gameState.value[key]);
}

// --- Top-level slices -------------------------------------------------------------------------

export const selectPhase = slice('phase');
export const selectResources = slice('resources');
/** The food limit (Story 9.15): the strip's capped food cell. */
export const selectFoodLimit = computed(() => getFoodLimit(gameState.value));

/**
 * The food block's limit line (Story 9.15): `LIMIT 2,100 · FULL IN 3M 10S`
 * while food rises under the limit (from the current rates, the runway's
 * check), `LIMIT 2,100 · FULL` at or over it, else `LIMIT 2,100`. A string,
 * so it notifies only when the text changes.
 */
export const selectFoodLimitLine = computed<string>(() => {
  const limit = selectFoodLimit.value;
  const food = selectResources.value.food;
  const head = `LIMIT ${formatFull(limit)}`;
  if (food >= limit) return `${head} · FULL`;
  // The rates the simulation runs at, territory included: the same net as the verdict's runway (Story 9.11).
  const net = netFoodPerSec(gameState.value);
  if (net <= 0) return head;
  return `${head} · FULL IN ${formatTime(Math.max(MS_PER_SEC, Math.ceil(((limit - food) / net) * MS_PER_SEC))).toUpperCase()}`;
});

/** Room jobs (Story 9.14): counts by job and the rooms never assigned. */
export const selectRoomJobs = slice('roomJobs');
export const selectRoomsDug = computed(() => gameState.value.dig.roomsDug);
/** The run's finds by kind (Story 9.22), for the nest close-up. */
export const selectFinds = computed(() => gameState.value.finds.counts);
/** Workers plus soldiers (trained and in training): the colony's ants, as the milestones count them (Story 9.26). */
export const selectAnts = computed(() => {
  const s = gameState.value;
  return s.resources.workers + s.combatSoldiers + s.soldierPipeline.count;
});
/** The first-time lines due now (Story 9.25): conditions met, not yet told. Keeps its reference while the list reads the same. */
let lastDue: readonly TipId[] = [];
export const selectDueTips = computed<readonly TipId[]>(() => {
  const next = dueTips(gameState.value);
  if (next.length !== lastDue.length || next.some((id, i) => id !== lastDue[i])) lastDue = next;
  return lastDue;
});
/** The starve order in force (Story 9.24): as they come until the mess hall is built. */
export const selectStarveOrder = computed(() => starveOrder(gameState.value));
/**
 * The intruder in the nest (Story 9.23), as the scene and its peek show it:
 * its kind and target, the real time it still stays, what it takes a minute
 * (whole), the guards it faces. Null when there is none.
 */
export const selectIntruder = computed(() => {
  const s = gameState.value;
  if (!s.intruder) return null;
  const kind = s.intruder.kind;
  return {
    kind,
    target: intruderBalance.kinds[kind].target,
    stayMs: intruderStayMs(s),
    perMinute: Math.ceil(intruderRatePerSec(s) * 60),
    guards: s.workersAssigned.guard,
  };
});
/** The intruder's kind and target only (the scene redraws only when it changes). */
let lastIntruderView: { readonly kind: IntruderKind; readonly target: IntruderTarget } | null = null;
export const selectIntruderMark = computed(() => {
  const i = gameState.value.intruder;
  if (!i) return (lastIntruderView = null);
  if (lastIntruderView?.kind !== i.kind) lastIntruderView = { kind: i.kind, target: intruderBalance.kinds[i.kind].target };
  return lastIntruderView;
});
/** The newest find while its room is still the newest room (Story 9.22), else null; keeps its reference while it reads the same. */
let lastFindView: { readonly kind: FindKind; readonly room: number } | null = null;
export const selectNewestFind = computed(() => {
  const s = gameState.value;
  const f = s.finds?.last ?? null;
  const next = f && f.room === s.dig.roomsDug - 1 ? f : null;
  if (next?.kind !== lastFindView?.kind || next?.room !== lastFindView?.room) lastFindView = next ? { kind: next.kind, room: next.room } : null;
  return lastFindView;
});

/** One way to change a room (Story 9.14): its stone cost (0 = free) and why it is refused, or null. */
export interface RoomJobChange {
  readonly stone: number;
  readonly refused: RoomJobRefusal | null;
}
/** The room jobs sheet's rows: each job's rooms, and giving a plain room the job (`add`) or taking it back (`remove`). */
export interface RoomJobRows {
  readonly plain: number;
  readonly jobs: readonly { readonly id: RoomJobId; readonly rooms: number; readonly add: RoomJobChange; readonly remove: RoomJobChange }[];
}
let lastRoomJobRows: RoomJobRows | null = null;
let lastRoomJobKey = '';
/** The room jobs sheet (Story 9.14), from `systems/RoomJobs`; keeps its last value while nothing it shows changed. */
export const selectRoomJobRows = computed<RoomJobRows>(() => {
  const s = gameState.value;
  const change = (from: RoomSlot, to: RoomSlot): RoomJobChange => ({ stone: roomJobCost(s, from, to).stone, refused: roomJobRefusal(s, from, to) });
  const next: RoomJobRows = {
    plain: plainRooms(s),
    jobs: ROOM_JOB_IDS.map((id) => ({ id, rooms: s.roomJobs.jobs[id], add: change('plain', id), remove: change(id, 'plain') })),
  };
  const key = JSON.stringify(next);
  if (lastRoomJobRows && key === lastRoomJobKey) return lastRoomJobRows;
  lastRoomJobKey = key;
  lastRoomJobRows = next;
  return next;
});
export const selectEggPipeline = slice('eggPipeline');
export const selectLarvaPipeline = slice('larvaPipeline');
export const selectSoldierPipeline = slice('soldierPipeline');
export const selectWorkersAssigned = slice('workersAssigned');
export const selectSoldiers = slice('soldiers');
export const selectBuildings = slice('buildings');
export const selectTerritory = slice('territory');
export const selectMapTiles = slice('mapTiles');
export const selectExpeditions = slice('expeditions');
export const selectSpaceExplorations = slice('spaceExplorations');
export const selectDiscoveredPlanets = slice('discoveredPlanets');
export const selectStats = slice('stats');
export const selectCombatSoldiers = slice('combatSoldiers');
export const selectSoldierStats = slice('soldierStats');
export const selectEquipment = slice('equipment');
export const selectLastBattle = slice('lastBattle');
export const selectCombatResources = slice('combatResources');
export const selectBattlesWon = slice('battlesWon');
/** The seeded generator's state (Story 3.1): the enemy card peeks the next enemy from it. */
export const selectRng = slice('rng');
export const selectBattlesLost = slice('battlesLost');
/** The enemy type the next battle fights (Story 4.1). */
export const selectNextEnemy = slice('nextEnemy');
export const selectVictoryAchieved = slice('victoryAchieved');
export const selectPhaseGoal = slice('phaseGoal');
export const selectDecision = slice('decision');
/** The open decision event (Story 1.28), or null. */
export const selectOpenDecision = computed(() => selectDecision.value.open);
/** The id of the open decision event: changes only when an event opens or closes. */
export const selectOpenDecisionId = computed(() => selectDecision.value.open?.id ?? null);
export const selectLifetime = slice('lifetime');
export const selectSpaceship = slice('spaceship');
export const selectSpaceProbes = slice('spaceProbes');
export const selectDiscoveries = slice('discoveries');
export const selectPrestige = slice('prestige');
export const selectAutoProduction = slice('autoProduction');
export const selectResearch = slice('research');
export const selectConversions = slice('conversions');
export const selectPrestigeTree = slice('prestigeTree');
export const selectMutations = slice('mutations');
export const selectUpgrades = slice('upgrades');

// --- Derived slices (primitives, so they notify only when the number changes) ---------------

export const selectTotalClicks = computed(() => selectStats.value.totalClicks);
export const selectWorkers = computed(() => selectResources.value.workers);
export const selectNestCapacity = computed(() => selectResources.value.nestCapacity);
export const selectLarvae = computed(() => selectResources.value.larvae);
export const selectResearchers = computed(() => selectWorkersAssigned.value.researchers);


/** Base nest capacity plus the warehouse bonus (there is no `getEffectiveNestCapacity()`). */
export const selectEffectiveNestCapacity = computed(
  () =>
    selectResources.value.nestCapacity +
    (getEffects('warehouse', selectBuildings.value.warehouse.level).nestCapacity ?? 0),
);

/** Net food per second (unfloored, for rate display). Notifies only when the number changes. */
export const selectFoodRatePerSec = computed(() => {
  const rates = computeResourceRates(gameState.value);
  return rates.foodProducedPerSec - rates.foodConsumedPerSec;
});

/**
 * Starving (Story 1.32): the food store is empty and upkeep (workers and the
 * army, Story 4.4) exceeds production; the same rule refuses training
 * (`isStarving`). A primitive: notifies on its edges only.
 */
export const selectStarving = computed(() => isStarving(gameState.value, territoryBonuses(gameState.value)));

let lastNestView: NestView | null = null;
/**
 * The nest scene's view (Story 8.5, AR14): whole workers, eggs and larvae,
 * and whether the colony starves (Story 8.7, `selectStarving`). Keeps its
 * reference while none of them changes, so a tick that only moves food
 * notifies nobody. The scene reads it through a 4 Hz throttle
 * (`ui/primitives/throttledSignal.ts`, `sceneBalance.viewRefreshMs`).
 */
export const selectNestView = computed<NestView>(() => {
  const next = nestViewOf(selectResources.value, selectStarving.value, gameState.value.dig.roomsDug, Math.min(getCrowding(gameState.value).overfill, sceneBalance.spillAntsMax));
  if (lastNestView && sameNestView(lastNestView, next)) return lastNestView;
  lastNestView = next;
  return next;
});

let lastNextRoom: NextRoom | null = null;
const sameNextRoom = (a: NextRoom, b: NextRoom): boolean =>
  a.auto === b.auto && a.size === b.size && a.progress === b.progress && a.cost === b.cost && a.percent === b.percent && a.presses === b.presses && a.timeLeftMs === b.timeLeftMs && a.crowdedPercent === b.crowdedPercent;

/**
 * The NEXT ROOM strip (Story 9.3, FR56): how close the next room is, from
 * Colony on (null in Egg Laying, where there is no DIG). Recomputes on every
 * write; keeps its last value while nothing it shows changed, so the strip
 * (behind a 4 Hz throttle) re-renders only on a change.
 */
export const selectNextRoom = computed<NextRoom | null>(() => {
  const s = gameState.value;
  if (s.phase === Phase.EGG_LAYING) return null;
  const next = nextRoom(s);
  if (lastNextRoom && sameNextRoom(lastNextRoom, next)) return lastNextRoom;
  lastNextRoom = next;
  return next;
});

/**
 * FEED on the brood (Story 9.4, FR57): null in Egg Laying (the brood opens its
 * peek there); from Colony on, why a tap can't feed (`NEST FULL`, `NO LARVAE`)
 * or null when it can. A string, so it notifies only when the answer changes.
 */
export type FeedBlock = 'NEST FULL' | 'NO LARVAE';
export const selectFeed = computed<{ readonly blocked: FeedBlock | null } | null>(() => {
  const why = selectFeedReason.value;
  return why === 'phase' ? null : why === 'ok' ? FEED_OPEN : why === 'NEST FULL' ? FEED_FULL : FEED_EMPTY;
});
const FEED_OPEN = { blocked: null } as const;
const FEED_FULL = { blocked: 'NEST FULL' } as const;
const FEED_EMPTY = { blocked: 'NO LARVAE' } as const;
const selectFeedReason = computed<'phase' | 'ok' | FeedBlock>(() => {
  const why = feedRefusal(gameState.value);
  return why === 'locked' ? 'phase' : why === 'at_capacity' ? 'NEST FULL' : why === 'unavailable' ? 'NO LARVAE' : 'ok';
});

/**
 * DIG's hint line (Story 9.7, UX-DR48): what a press digs and the stone it
 * brings (`chunk +12 · 1 stone/17 digs`, or `· 2 stone` once a press brings
 * whole stone); while a room is free and larvae wait, the FEED tip in place
 * of the stone (`chunk +12 · tap the brood`). Short enough for one line on
 * the full grid; below it the line drops (nest.css), it never clips.
 * Read from the balance, never restated; a string, so it notifies on change.
 */
export const selectDigHint = computed<string>(() => {
  const s = gameState.value;
  // The player's own press (Story 9.19: mandibles included).
  const chunk = ownPressPoints(s);
  const perPress = chunk / digBalance.pointsPerStone;
  if (feedRefusal(s) === null) return `chunk +${chunk} · tap the brood`;
  const stone = perPress >= 1 ? `${Math.floor(perPress)} stone` : `1 stone/${Math.ceil(1 / perPress)} digs`;
  return `chunk +${chunk} · ${stone}`;
});

/** The resource sheet's verdict line (Story 9.11): the worst current state and its text; keeps its value while the line reads the same. */
let lastVerdict: { readonly verdict: Verdict; readonly text: string } | null = null;
export const selectVerdict = computed<{ readonly verdict: Verdict; readonly text: string }>(() => {
  const verdict = getVerdict(gameState.value);
  const text = verdictText(verdict);
  const fix = 'fix' in verdict ? verdict.fix : null;
  // Same line, same value: only a change of what it says (or where its tap goes) notifies (#186).
  const lastFix = lastVerdict && 'fix' in lastVerdict.verdict ? lastVerdict.verdict.fix : null;
  if (lastVerdict && lastVerdict.text === text && lastVerdict.verdict.kind === verdict.kind && lastFix === fix) return lastVerdict;
  lastVerdict = { verdict, text };
  return lastVerdict;
});

/**
 * What the settling size depends on (Story 9.17): the eaters, their jobs and
 * the food rate, under a starving or falling verdict; '' otherwise. A string,
 * so the walk below reruns only when one of them changes, not on every tick.
 */
const settleKey = computed<string>(() => {
  const kind = selectVerdict.value.verdict.kind;
  if (kind !== 'starving' && kind !== 'food') return '';
  const s = gameState.value;
  const r = computeResourceRates(s, new TerritorySystem().getBonuses(s));
  const a = s.workersAssigned;
  return [kind, s.resources.workers, a.gather, a.forage, a.tend, a.dig, a.guard, a.researchers, s.combatSoldiers, s.soldierPipeline.count, r.foodProducedPerSec, r.foodConsumedPerSec].join('|');
});

/** Under a starving or falling verdict, `IF NOTHING CHANGES: SETTLES AT <n> WORKERS.` (Story 9.17), else null. */
export const selectSettlesLine = computed<string | null>(() => (settleKey.value === '' ? null : settlesText(selectVerdict.peek().verdict, gameState.peek())));

/** What hunger (Story 9.16) and the food limit (Story 9.15) cost the run so far (Story 9.17). */
export interface RunLosses {
  readonly starvedWorkers: number;
  readonly starvedSoldiers: number;
  readonly lostAtLimit: number;
}
let lastLosses: RunLosses | null = null;
export const selectRunLosses = computed<RunLosses>(() => {
  const s = gameState.value;
  const next = { starvedWorkers: s.starvation.starvedWorkers, starvedSoldiers: s.starvation.starvedSoldiers, lostAtLimit: s.foodLostAtLimit };
  if (lastLosses && lastLosses.starvedWorkers === next.starvedWorkers && lastLosses.starvedSoldiers === next.starvedSoldiers && lastLosses.lostAtLimit === next.lostAtLimit) return lastLosses;
  lastLosses = next;
  return lastLosses;
});

let lastFoodParts: FoodParts | null = null;
const sameFoodParts = (a: FoodParts, b: FoodParts): boolean =>
  a.in.total === b.in.total && a.eaten.total === b.eaten.total && a.in.gatherers === b.in.gatherers && a.in.idle === b.in.idle &&
  a.eaten.workers === b.eaten.workers && a.eaten.soldiers === b.eaten.soldiers && a.oneGathererFeeds === b.oneGathererFeeds &&
  a.counts.gatherers === b.counts.gatherers && a.counts.idle === b.counts.idle && a.counts.workers === b.counts.workers && a.counts.soldiers === b.counts.soldiers &&
  a.in.territory === b.in.territory && a.counts.outposts === b.counts.outposts;

/**
 * The resource sheet's food block (Story 9.12, UX-DR51): where the food comes
 * from and where it goes, with the territory WRKR's net counts, so IN − EATEN
 * is that net. Keeps its value while nothing in it changed (#186).
 */
export const selectFoodParts = computed<FoodParts>(() => {
  const s = gameState.value;
  const next = foodParts(s, new TerritorySystem().getBonuses(s));
  if (lastFoodParts && sameFoodParts(lastFoodParts, next)) return lastFoodParts;
  lastFoodParts = next;
  return next;
});

/** Whether outposts are open (Story 6.3): from Expansion on, where the land can be claimed. */
export const selectOutpostsOpen = computed(() => PHASE_ORDER.indexOf(gameState.value.phase as Phase) >= PHASE_ORDER.indexOf(Phase.EXPANSION));

let lastOutposts: { readonly workers: number; readonly tiles: number } | null = null;
/** WRKR's `OUTPOSTS <n> WORKERS ON <n> TILES` (Story 6.3). Keeps its value while the counts hold (#186). */
export const selectOutposts = computed(() => {
  const next = outposts(gameState.value);
  if (lastOutposts && lastOutposts.workers === next.workers && lastOutposts.tiles === next.tiles) return lastOutposts;
  lastOutposts = next;
  return next;
});

/** The tiles claimed (MAP's `TERRITORY <n> TILES`). */
export const selectClaimedCount = computed(() => claimedCount(gameState.value));

/** A tile's state on MAP (Story 6.4): what its button says, never by colour alone. */
export type TileState = 'home' | 'claimed' | 'frontier' | 'revealed' | 'hidden';

/** One tile of MAP's grid (Story 6.4). A hidden tile's terrain is not told. */
export interface MapTileView {
  readonly x: number;
  readonly y: number;
  readonly type: string | null;
  readonly state: TileState;
  readonly posted: number;
}

/** MAP's grid (Story 6.4, UX-DR44): every tile in map order, and whether only home's ring is revealed (`SEND SCOUTS TO SEE.`). */
export interface MapView {
  readonly tiles: readonly MapTileView[];
  readonly onlyHomeRing: boolean;
}

const HOME = territoryBalance.home;
const isHome = (x: number, y: number) => x === HOME.x && y === HOME.y;

function tileState(s: GameState, i: number, frontierSet: ReadonlySet<number>): TileState {
  const t = s.mapTiles[i];
  if (!t.discovered) return 'hidden';
  if (t.claimed) return isHome(t.x, t.y) ? 'home' : 'claimed';
  return frontierSet.has(i) ? 'frontier' : 'revealed';
}

let lastMapView: { readonly key: string; readonly view: MapView } | null = null;
/** MAP's grid. Keeps its value while no tile changed (#186). */
export const selectMapView = computed<MapView>(() => {
  const s = gameState.value;
  const frontierSet = new Set(frontier(s).map((t) => t.y * 8 + t.x));
  const tiles = s.mapTiles.map((t, i) => {
    const state = tileState(s, i, frontierSet);
    return { x: t.x, y: t.y, type: state === 'hidden' ? null : t.type, state, posted: postedOn(t) };
  });
  const onlyHomeRing = s.mapTiles.every((t) => !t.discovered || (Math.abs(t.x - HOME.x) <= 1 && Math.abs(t.y - HOME.y) <= 1));
  const view = { tiles, onlyHomeRing };
  const key = JSON.stringify(view);
  if (lastMapView && lastMapView.key === key) return lastMapView.view;
  lastMapView = { key, view };
  return view;
});

/** What a tile's peek shows (Story 6.4): terrain, state, yield, risk, and the actions open for it with their price or reason. */
export interface TilePeek {
  readonly x: number;
  readonly y: number;
  readonly type: string | null;
  readonly state: TileState;
  readonly yield: { readonly resource: TerritoryResource; readonly perWorkerPerSec: number } | null;
  /** `nest`: an enemy nest holds it; `unknown`: hidden. */
  readonly risk: 'none' | 'nest' | 'unknown';
  /** CLAIM, for any tile not yet claimed: its price and why it can't be claimed now, or null. */
  readonly claim: { readonly food: number; readonly wood: number; readonly refusal: string | null } | null;
  /** RAID (Story 6.6), for a seen enemy nest not yet taken: its enemy and trait, the matchup, and why it can't be raided now. */
  readonly raid: {
    readonly title: string;
    readonly traitLine: string;
    readonly rival: boolean;
    readonly matchup: Matchup;
    readonly soldiers: number;
    readonly refusal: string | null;
  } | null;
  /** Story 11.3: a hidden tile's survey so far (`SURVEYED n OF m`), `of` its ring's depth; null with no points or once seen. */
  readonly survey: { readonly points: number; readonly of: number } | null;
  /** The outpost, for a claimed tile: its workers, the cap and why one more (or one fewer) can't move. */
  readonly outpost: { readonly posted: number; readonly cap: number; readonly addRefusal: string | null; readonly removeRefusal: string | null } | null;
}

/** A nest's raid line: its enemy as the battle scales it, the read of the fight, and the refusal. */
function raidView(s: GameState, index: number): NonNullable<TilePeek['raid']> {
  const e = nestEnemy(s, index);
  const trait = TRAITS[ENEMIES[e.type].trait];
  return {
    title: enemyCardTitle(e.type),
    traitLine: trait.line,
    rival: e.rival,
    matchup: assessMatchup(s, scaleEnemy(getEnemyDef(e.type), e.level)),
    soldiers: s.combatSoldiers,
    refusal: raidRefusal(s, index),
  };
}

const peeks = new Map<number, ReadonlySignal<TilePeek>>();
/** A tile's peek, by map index. Keeps its value while nothing in it changed (#186). */
export function selectTilePeek(index: number): ReadonlySignal<TilePeek> {
  let last: { key: string; peek: TilePeek } | null = null;
  return memo(peeks, index, () => {
    const s = gameState.value;
    const t = s.mapTiles[index];
    const frontierSet = new Set(frontier(s).map((f) => f.y * 8 + f.x));
    const state = tileState(s, index, frontierSet);
    const hidden = state === 'hidden';
    const y = hidden ? undefined : territoryBalance.yields[t.type];
    const cost = getClaimCost(s);
    const peek: TilePeek = {
      x: t.x,
      y: t.y,
      type: hidden ? null : t.type,
      state,
      yield: y ? { resource: y.resource, perWorkerPerSec: y.perWorkerPerSec } : null,
      risk: hidden ? 'unknown' : t.type === TileType.ENEMY_NEST ? 'nest' : 'none',
      // A nest is taken by a raid, never claimed (Story 6.6).
      claim: t.claimed || (!hidden && t.type === TileType.ENEMY_NEST) ? null : { food: cost.food, wood: cost.wood, refusal: claimRefusal(s, t.x, t.y) },
      raid: hidden || t.claimed || t.type !== TileType.ENEMY_NEST ? null : raidView(s, index),
      survey: hidden && (t.surveyed ?? 0) > 0 ? { points: Math.min(t.surveyed ?? 0, shownDepth(s, index)), of: shownDepth(s, index) } : null,
      outpost:
        t.claimed && !isHome(t.x, t.y) && y
          ? { posted: postedOn(t), cap: outpostCapOf(s, t.type), addRefusal: postRefusal(s, t.x, t.y, 1), removeRefusal: postRefusal(s, t.x, t.y, -1) }
          : null,
    };
    const key = JSON.stringify(peek);
    if (last && last.key === key) return last.peek;
    last = { key, peek };
    return peek;
  });
}

/** One expedition out (Story 6.5): where it went, who went, when it is back (whole seconds), its risk. */
export interface ExpeditionRow {
  readonly id: string;
  readonly destination: string;
  readonly target: number | null;
  readonly scouts: number;
  readonly warriors: number;
  readonly backInSec: number;
  readonly riskPercent: number;
}
let lastExpeditionRows: { readonly key: string; readonly rows: readonly ExpeditionRow[] } | null = null;
/** The expeditions out, soonest back first. Changes once a second at most (#186). */
export const selectExpeditionRows = computed<readonly ExpeditionRow[]>(() => {
  const rows = gameState.value.expeditions
    .map((e) => ({
      id: e.id,
      destination: e.destination,
      target: e.target ?? null,
      scouts: e.scouts,
      warriors: e.warriors,
      backInSec: Math.max(0, Math.ceil(e.remainingMs / 1000)),
      riskPercent: Math.round(e.risk * PERCENT),
    }))
    .sort((a, b) => a.backInSec - b.backInSec);
  const key = JSON.stringify(rows);
  if (lastExpeditionRows && lastExpeditionRows.key === key) return lastExpeditionRows.rows;
  lastExpeditionRows = { key, rows };
  return rows;
});

/** What sending this party to the tile would mean (Story 6.5): how long, how risky, and why it can't go now. */
export interface ExpeditionPlan {
  readonly durationMs: number;
  readonly riskPercent: number;
  readonly refusal: string | null;
}
/** The foray pool as MAP shows it (Story 10.3): charges of the cap, how long until the next, and the trip out with its progress. */
export interface ForayPoolView {
  readonly charges: number;
  readonly max: number;
  /** Until the next charge; null while the pool is full. */
  readonly nextInMs: number | null;
  readonly out: { readonly target: number; readonly planet: string | null; readonly party: number; readonly progressPercent: number; readonly remainingMs: number } | null;
}

let lastForayPool: { key: string; view: ForayPoolView } | null = null;
export const selectForayPool = computed<ForayPoolView>(() => {
  const f = gameState.value.forays;
  const out = f.out;
  const view: ForayPoolView = {
    charges: f.charges,
    max: forayBalance.maxCharges,
    nextInMs: f.charges >= forayBalance.maxCharges ? null : Math.max(0, forayBalance.refillMs - f.refillMs),
    out: out
      ? { target: out.target, planet: out.planet ?? null, party: out.party, remainingMs: Math.max(0, out.remainingMs), progressPercent: Math.min(PERCENT, Math.max(0, Math.floor(((out.durationMs - out.remainingMs) * PERCENT) / Math.max(1, out.durationMs)))) }
      : null,
  };
  const key = JSON.stringify(view);
  if (lastForayPool && lastForayPool.key === key) return lastForayPool.view;
  lastForayPool = { key, view };
  return view;
});

/** The map index a foray is out from, or null (Story 10.3): changes only when a foray leaves or comes home, so the grid doesn't re-render each tick. */
export const selectForayTarget = computed<number | null>(() => {
  const out = gameState.value.forays.out;
  // A crew in orbit (Story 10.4) left from an outpost but isn't a trip on the map.
  return out && !out.planet ? out.target : null;
});

/** The foray out's trip, as a whole percent done, or null (Story 10.3): read only by the tile it left from. */
export const selectForayProgress = computed<number | null>(() => selectForayPool.value.out?.progressPercent ?? null);

/** The pool's charges (Story 10.3): changes only when one is spent or gained. */
export const selectForayCharges = computed<number>(() => gameState.value.forays.charges);

/** A foray from `index` with `party` workers (Story 10.3): what it would bring, its risk, and why it can't go now. */
export interface ForayPlan {
  readonly resource: string | null;
  readonly loot: number;
  readonly riskPercent: number;
  readonly refusal: string | null;
}

const forayPlans = new Map<string, ReadonlySignal<ForayPlan>>();
export function selectForayPlan(index: number, party: number): ReadonlySignal<ForayPlan> {
  let last: { key: string; plan: ForayPlan } | null = null;
  return memo(forayPlans, `${index}:${party}`, () => {
    const s = gameState.value;
    const plan = { resource: forayResource(s, index), loot: forayLoot(s, index, party), riskPercent: Math.round(forayRisk(party) * PERCENT), refusal: forayRefusal(s, index, party) };
    const key = JSON.stringify(plan);
    if (last && last.key === key) return last.plan;
    last = { key, plan };
    return plan;
  });
}

/** A foray to near space over `planet` with `party` (Story 10.4): its resource and loot, its risk, the most the busiest outpost can send, and why it can't go now. */
export interface SpaceForayPlan {
  readonly resource: string | null;
  readonly loot: number;
  readonly riskPercent: number;
  readonly maxParty: number;
  readonly refusal: string | null;
}

const spaceForayPlans = new Map<string, ReadonlySignal<SpaceForayPlan>>();
export function selectSpaceForayPlan(planet: string, party: number): ReadonlySignal<SpaceForayPlan> {
  let last: { key: string; plan: SpaceForayPlan } | null = null;
  return memo(spaceForayPlans, `${planet}:${party}`, () => {
    const s = gameState.value;
    const from = busiestOutpost(s);
    const plan = {
      resource: spaceForayResource(planet),
      loot: spaceForayLoot(planet, party, s.spaceship.level, spaceLootMultiplier(s)),
      riskPercent: Math.round(forayRisk(party) * PERCENT),
      maxParty: from === null ? 0 : postedOn(s.mapTiles[from]),
      refusal: spaceForayRefusal(s, planet, party),
    };
    const key = JSON.stringify(plan);
    if (last && last.key === key) return last.plan;
    last = { key, plan };
    return plan;
  });
}

const plans = new Map<string, ReadonlySignal<ExpeditionPlan>>();
export function selectExpeditionPlan(index: number, scouts: number, warriors: number): ReadonlySignal<ExpeditionPlan> {
  let last: { key: string; plan: ExpeditionPlan } | null = null;
  return memo(plans, `${index}:${scouts}:${warriors}`, () => {
    const s = gameState.value;
    const plan = {
      durationMs: expeditionDurationMs(s, index),
      riskPercent: Math.round(expeditionRisk(s, index, warriors) * PERCENT),
      refusal: expeditionRefusal(s, index, scouts, warriors),
    };
    const key = JSON.stringify(plan);
    if (last && last.key === key) return last.plan;
    last = { key, plan };
    return plan;
  });
}

/** Resources whose sheet row no longer reads NEW this run (Story 9.10); null: all seen (an older save). */
export const selectSeenResources = slice('seenResources');

const flowsCache = new Map<string, ReadonlySignal<ResourceFlows>>();
/** A resource's peek in the resource sheet (Story 9.10): where it comes from and what spends it, now. */
export function selectResourceFlows(id: string): ReadonlySignal<ResourceFlows> {
  let sel = flowsCache.get(id);
  if (!sel) {
    sel = computed(() => resourceFlows(gameState.value, id));
    flowsCache.set(id, sel);
  }
  return sel;
}

/** The workforce fills the effective nest capacity (the strip's capped workers cell). */
export const selectCapacityReached = computed(() => {
  const cap = Math.floor(selectEffectiveNestCapacity.value);
  return cap > 0 && selectWorkers.value >= cap;
});

/** Net food per second, floored (WRKR summary). Recomputes on every write, notifies only on change. */
export const selectNetFoodPerSec = computed(() => {
  return Math.floor(selectFoodRatePerSec.value);
});

// --- BUILD's rules, per item (Story 1.24): primitives, so a card re-renders only when its answer changes ---

function memo<K, V>(cache: Map<K, ReadonlySignal<V>>, key: K, make: () => V): ReadonlySignal<V> {
  let sel = cache.get(key);
  if (!sel) {
    sel = computed(make);
    cache.set(key, sel);
  }
  return sel;
}

const canBuilds = new Map<BuildingType, ReadonlySignal<boolean>>();
const buildingsUnlocked = new Map<BuildingType, ReadonlySignal<boolean>>();
const buildingsOpen = new Map<BuildingType, ReadonlySignal<boolean>>();
const canChooses = new Map<string, ReadonlySignal<boolean>>();

/** Whether a choice of the open decision event can be taken now (Story 1.28; false when none is open). */
export function selectCanChoose(choiceId: string): ReadonlySignal<boolean> {
  return memo(canChooses, choiceId, () => {
    const open = gameState.value.decision.open;
    return open !== null && canChoose(gameState.value, getDecision(open.id), choiceId);
  });
}
const researchStatuses = new Map<ResearchProjectId, ReadonlySignal<ResearchProjectStatus>>();
const canStarts = new Map<ResearchProjectId, ReadonlySignal<boolean>>();
const conversionUnlocks = new Map<ConversionId, ReadonlySignal<boolean>>();

/** Whether the next level of a building is affordable now (BuildingSystem's own check). */
export function selectCanBuild(id: BuildingType): ReadonlySignal<boolean> {
  return memo(canBuilds, id, () => canBuild(id, gameState.value));
}

/** Whether the Particle Lab's next level is on sale and affordable now (Story 3.6). */
export const selectCanBuildParticleLab = computed(() => canBuildParticleLab(gameState.value));
/** Auto-dig (Story 9.5): its card is on sale, it can be bought now, it is on. */
export const selectAutoDigOpen = computed(() => isAutoDigOpen(gameState.value));
export const selectCanBuyAutoDig = computed(() => canBuyAutoDig(gameState.value));
export const selectAutoDigOn = computed(() => gameState.value.dig.auto);
/** Sharper mandibles (Story 9.19): the level, whether the card shows (on sale, or bought to the last level), whether a level can be bought now. */
export const selectMandibleLevel = computed(() => gameState.value.dig.mandibles ?? 0);
export const selectMandiblesShown = computed(() => {
  const s = gameState.value;
  return isMandiblesOpen(s) || (s.dig.mandibles ?? 0) >= mandibleBalance.maxLevel;
});
export const selectCanBuyMandibles = computed(() => canBuyMandibles(gameState.value));
/** Reinforced rooms (Story 9.21): the level, whether the card shows (on sale, or bought to the last level), whether a level can be bought now. */
export const selectReinforceLevel = computed(() => gameState.value.dig.reinforced ?? 0);
export const selectReinforceShown = computed(() => {
  const s = gameState.value;
  return isReinforceOpen(s) || (s.dig.reinforced ?? 0) >= reinforceBalance.maxLevel;
});
export const selectCanBuyReinforcement = computed(() => canBuyReinforcement(gameState.value));

/** Whether BUILD lists the building in this phase (Story 3.5). */
export function selectBuildingUnlocked(id: BuildingType): ReadonlySignal<boolean> {
  return memo(buildingsUnlocked, id, () => isBuildingUnlocked(id, selectPhase.value as Phase));
}

/** Whether the building's next level can be bought in this phase at any price (Story 3.5). */
export function selectBuildingOpen(id: BuildingType): ReadonlySignal<boolean> {
  return memo(buildingsOpen, id, () => isBuildingOpen(id, gameState.value));
}

/** A research project's status: locked, available, in_progress or completed. */
export function selectResearchStatus(id: ResearchProjectId): ReadonlySignal<ResearchProjectStatus> {
  return memo(researchStatuses, id, () => getProjectStatus(gameState.value, id));
}

/** Whether a research project can be started now (status, researchers and price). */
export function selectCanStartResearch(id: ResearchProjectId): ReadonlySignal<boolean> {
  return memo(canStarts, id, () => canStartProject(gameState.value, id));
}

/** Researchers assigned (the research pool). */
export const selectAssignedResearchers = computed(() => getAssignedResearchers(gameState.value));

/** Whether a conversion step can run (researched and ready). */
export function selectConversionUnlocked(id: ConversionId): ReadonlySignal<boolean> {
  return memo(conversionUnlocks, id, () => isConversionUnlocked(gameState.value, id));
}

// --- Parameterised slices ---------------------------------------------------------------------

const byPath = new Map<string, ReadonlySignal<unknown>>();

/**
 * A slice at a dot-notation path (for example `resources.food`). Cached per path, so every caller
 * shares one computed.
 */
export function selectByPath(path: string): ReadonlySignal<unknown> {
  let sel = byPath.get(path);
  if (!sel) {
    const keys = path.split('.');
    sel = computed(() => {
      let cur: unknown = gameState.value;
      for (const k of keys) {
        if (cur === null || typeof cur !== 'object') return undefined;
        cur = (cur as Record<string, unknown>)[k];
      }
      return cur;
    });
    byPath.set(path, sel);
  }
  return sel;
}

const conversionRates = new Map<ConversionId, ReadonlySignal<number>>();
const conversionCaps = new Map<ConversionId, ReadonlySignal<number>>();

/** Current rate of one conversion chain, per tick. */
export function selectConversionRate(id: ConversionId): ReadonlySignal<number> {
  let sel = conversionRates.get(id);
  if (!sel) {
    sel = computed(() => getConversionRate(gameState.value, id));
    conversionRates.set(id, sel);
  }
  return sel;
}

/** Rate cap of one conversion chain, per tick. */
export function selectConversionCap(id: ConversionId): ReadonlySignal<number> {
  let sel = conversionCaps.get(id);
  if (!sel) {
    const def = getConversionDefs().find((d) => d.id === id);
    sel = computed(() => (def ? def.getRateCap(gameState.value) : 0));
    conversionCaps.set(id, sel);
  }
  return sel;
}

/**
 * What the player can afford now, as `<panelId>:<item>` keys joined by `|` (Story 1.15, the tab dot).
 * A string, so a tick that changes nothing affordable leaves the value equal and stays quiet.
 */
export const selectAffordableKeys = computed(() => affordableKeys(gameState.value).join('|'));

// --- The phase goal (Story 1.18, AR5) -----------------------------------------------------------

/**
 * The current phase's goal: its outgoing transition from `phases/transitions.ts` (a module constant, so
 * the reference only changes with the phase), or `null` after the last phase. The UI reads conditions'
 * `id`, `label` and `one` from it, and their numbers through the selectors below, never a threshold.
 */
export const selectGoal = computed<Transition | null>(() => goalFor(selectPhase.value));

/**
 * The latch (Story 1.19, D3): `state.phaseGoal` when it is latched on the current phase's goal, else
 * null. It survives dips, so the meter keeps reading GOAL MET until CONTINUE.
 */
export const selectLatchedGoal = computed<PhaseGoal | null>(() => {
  const latch = selectPhaseGoal.value;
  const goal = selectGoal.value;
  return latch?.latched === true && goal !== null && latch.phase === goal.to ? latch : null;
});

/** The phase goal has latched: GOAL MET, and NEST shows CONTINUE (Story 1.19). */
export const selectGoalMet = computed(() => selectLatchedGoal.value !== null);

/** How close the goal is, 0..100 (100 only when every condition is met, or the goal latched); 0 without a goal. */
export const selectGoalPercent = computed(() => {
  const goal = selectGoal.value;
  if (!goal) return 0;
  return selectGoalMet.value ? 100 : goalPercent(goal, gameState.value);
});

/**
 * The phase whose near-goal story beat is due (Story 4.9): the current phase once its goal's
 * progress reaches `narrativeBalance.nearGoalPercent`, else null (and null without a goal).
 */
export const selectNearGoalPhase = computed<string | null>(() =>
  selectGoal.value !== null && selectGoalPercent.value >= narrativeBalance.nearGoalPercent ? selectPhase.value : null,
);

const conditionCurrents = new Map<GoalCondition, ReadonlySignal<number>>();
const conditionTargets = new Map<GoalCondition, ReadonlySignal<number>>();
const conditionMets = new Map<GoalCondition, ReadonlySignal<boolean>>();

function cached<K, T>(map: Map<K, ReadonlySignal<T>>, c: K, read: () => T): ReadonlySignal<T> {
  let sel = map.get(c);
  if (!sel) {
    sel = computed(read);
    map.set(c, sel);
  }
  return sel;
}

/** A condition's current value, floored (whole numbers only). */
export function selectConditionCurrent(c: GoalCondition): ReadonlySignal<number> {
  return cached(conditionCurrents, c, () => Math.floor(c.current(gameState.value)));
}

/** A condition's target. */
export function selectConditionTarget(c: GoalCondition): ReadonlySignal<number> {
  return cached(conditionTargets, c, () => Math.floor(c.target(gameState.value)));
}

/** Whether a condition is met, decided by the phase layer (never by comparing numbers in the UI). */
export function selectConditionMet(c: GoalCondition): ReadonlySignal<boolean> {
  return cached(conditionMets, c, () => conditionMet(c, gameState.value));
}

// --- The next action (Story 1.21, UX-DR12) ------------------------------------------------------

function sameNextAction(a: NextAction, b: NextAction): boolean {
  if (a.kind === 'none' || b.kind === 'none') return a.kind === b.kind && a.key === b.key;
  return a.key === b.key && a.rule === b.rule && a.verb === b.verb && a.target === b.target;
}

let lastNextAction: NextAction | null = null;

/**
 * The one most useful next action (`systems/NextAction.ts`), for NEST, WRKR and the offline summary.
 * Evaluated on every write, but it hands back the previous object while the suggestion is the same
 * (same target, rule and label; for none, the same item and whole seconds), so it notifies only when
 * the button would change, at most about once a second while counting down.
 */
export const selectNextAction = computed<NextAction>(() => {
  const next = getNextAction(gameState.value);
  if (lastNextAction !== null && sameNextAction(lastNextAction, next)) return lastNextAction;
  lastNextAction = next;
  return next;
});

const territory = new TerritorySystem();
const territoryBonuses = (s: GameState) => territory.getBonuses(s);

// --- WRKR: the workforce (Story 1.23) ---------------------------------------------------------

/** Workers on no role. */
export const selectFreeWorkers = computed(() => freeWorkers(gameState.value));
/** Every worker, researchers included. */
export const selectWorkforceTotal = computed(() => workforceTotal(gameState.value));
/** Workers on a role, Research included. */
export const selectAssignedTotal = computed(() => assignedTotal(gameState.value));

const foodRates = computed(() => computeResourceRates(gameState.value, territoryBonuses(gameState.value)));
/** Gross food per second (unfloored; the UI floors it). Notifies only when the number changes. */
export const selectFoodProductionPerSec = computed(() => foodRates.value.foodProducedPerSec);
/** Food upkeep per second (unfloored; the UI floors it). */
export const selectFoodUpkeepPerSec = computed(() => foodRates.value.foodConsumedPerSec);

/** Food the army eats per second, trainees included (Story 4.4; unfloored, the UI floors it). A primitive. */
export const selectArmyUpkeepPerSec = computed(() => armyUpkeepPerSec(gameState.value));

let lastReallocation: Reallocation | null = null;
/**
 * The WRKR primary action (`> MOVE 4 TO GATHER`), or null. The same object
 * while the suggestion is unchanged, so it notifies only when it changes.
 */
export const selectReallocation = computed<Reallocation | null>(() => {
  const next = getReallocation(gameState.value);
  const last = lastReallocation;
  if (next && last && next.rule === last.rule && next.from === last.from && next.to === last.to && next.count === last.count) {
    return last;
  }
  lastReallocation = next;
  return next;
});

// --- WRKR: automation (Story 1.23, replaces AutoProductionPanel) ------------------------------

/** Eggs per second from automation research and buildings (0 while auto-production is off). */
export const selectAutoEggRate = computed(() =>
  selectAutoProduction.value.enabled ? getAutoEggRate(gameState.value) : 0,
);

const canResearchBy = new Map<ResearchType, ReadonlySignal<boolean>>();
/** Whether one automation research can be bought now. */
export function selectCanResearch(id: ResearchType): ReadonlySignal<boolean> {
  let sel = canResearchBy.get(id);
  if (!sel) {
    sel = computed(() => canResearch(id, gameState.value));
    canResearchBy.set(id, sel);
  }
  return sel;
}

const canBuildAutoBy = new Map<AutomationBuildingType, ReadonlySignal<boolean>>();
/** Whether the next level of one automation building can be bought now. */
export function selectCanBuildAuto(id: AutomationBuildingType): ReadonlySignal<boolean> {
  let sel = canBuildAutoBy.get(id);
  if (!sel) {
    sel = computed(() => canBuildAuto(id, gameState.value));
    canBuildAutoBy.set(id, sel);
  }
  return sel;
}
let lastBuildAction: NextAction | null = null;

/**
 * BUILD's highlighted card (`getBuildAction`, Story 1.24): the card whose action is BUILD's pinned
 * `> BUY`, or none with the header's `NEXT: <item> IN ~<time>`. Quiet like `selectNextAction`.
 */
export const selectBuildAction = computed<NextAction>(() => {
  const next = getBuildAction(gameState.value);
  if (lastBuildAction !== null && sameNextAction(lastBuildAction, next)) return lastBuildAction;
  lastBuildAction = next;
  return next;
});

// --- FRONT → WAR: soldiers and mutations (Story 1.25) -----------------------------------------

/** A soldier's strength, defense, speed and health with equipment and mutations. */
export const selectSoldierStrength = computed(() => getSoldierStrength(gameState.value));
/** The enemy card's read of the next battle, trait included (Story 4.1). */
export const selectMatchup = computed((): Matchup => {
  const s = gameState.value;
  return assessMatchup(s, scaleEnemy(getEnemyDef(s.nextEnemy), s.battlesWon));
});
export const selectSoldierDefense = computed(() => getSoldierDefense(gameState.value));
export const selectSoldierSpeed = computed(() => getSoldierSpeed(gameState.value));
export const selectSoldierMaxHp = computed(() => getSoldierMaxHp(gameState.value));

/** Where a mutation stands: bought, behind its prerequisite, buyable now, or short of drops. */
export type MutationStatus = 'owned' | 'locked' | 'affordable' | 'short';

const mutationStatuses = new Map<string, ReadonlySignal<MutationStatus>>();

/** One mutation's status (cached per id). */
export function selectMutationStatus(id: string): ReadonlySignal<MutationStatus> {
  let sel = mutationStatuses.get(id);
  if (!sel) {
    sel = computed<MutationStatus>(() => {
      const s = gameState.value;
      if (s.mutations.find((m) => m.id === id)?.purchased) return 'owned';
      if (!isMutationUnlocked(s, id)) return 'locked';
      return canPurchaseMutation(s, id) ? 'affordable' : 'short';
    });
    mutationStatuses.set(id, sel);
  }
  return sel;
}
// --- LOG: the LEGACY section (Story 1.26, UX-DR31) --------------------------------------------

/**
 * LOG shows LEGACY from the moment the GDD's prestige unlock condition is first met, and keeps it
 * (`isLegacyRevealed`, Story 5.1): for the rest of the run, after a prestige and after the ending
 * (the victory record, read only here and by the screens, Story 5.5).
 */
export const selectLegacyUnlocked = computed(() => gameState.value.victoryAchieved || isLegacyRevealed(gameState.value));

// --- LOG → LEGACY: the prestige card and the Legacy tree (Story 1.36) --------------------------------

/** The GDD's prestige condition is met: PRESTIGE can be held. */
export const selectPrestigeAvailable = computed(() => isPrestigeAvailable(gameState.value));

const prestigeRequirementCurrents = new Map<PrestigeRequirementId, ReadonlySignal<number>>();
const prestigeRequirementMets = new Map<PrestigeRequirementId, ReadonlySignal<boolean>>();
const requirementOf = (id: PrestigeRequirementId) => PRESTIGE_REQUIREMENTS.find((r) => r.id === id)!;

/** Where one prestige requirement stands now: a building level or a lifetime total (whole). */
export function selectPrestigeRequirementCurrent(id: PrestigeRequirementId): ReadonlySignal<number> {
  return cached(prestigeRequirementCurrents, id, () => requirementOf(id).current(gameState.value));
}

/** Whether one prestige requirement is met, decided by PrestigeSystem (never by comparing in the UI). */
export function selectPrestigeRequirementMet(id: PrestigeRequirementId): ReadonlySignal<boolean> {
  return cached(prestigeRequirementMets, id, () => isRequirementMet(requirementOf(id), gameState.value));
}

/** Legacy points the next prestige awards: the same scoring `prestige()` uses (#188). */
export const selectProjectedLegacyPoints = computed(() => legacyPointsAward(gameState.value));

/**
 * The Legacy production bonus in whole percent (Story 5.2, FR29): every LP
 * ever earned, spent or not, times the per-LP share. Buying a Legacy upgrade
 * never lowers it.
 */
export const selectLegacyProductionBonusPercent = computed(() =>
  Math.round(gameState.value.prestige.lifetimeLpEarned * progressionBalance.productionPerLegacyPoint * PERCENT),
);

/** Offline efficiency as a fraction (Story 2.8): base + run research + Legacy node, at most 1. */
export const selectOfflineEfficiency = computed(() => getOfflineEfficiency(gameState.value));
/** The offline cap in ms (Story 2.4), raised by the Legacy cap nodes (Story 2.8). */
export const selectOfflineAwayLimitMs = computed(() => getOfflineCapMs(gameState.value));

/** Entropy as shown (Story 3.3): a whole percent, 0–100. A meter, not a resource. */
export const selectEntropyMeter = computed(() => entropyMeter(gameState.value));

/** Entropy's view (Story 7.4): shown from Space on once it is above 0; its share of production cut, a whole percent; and the warn above 75 %. */
export interface EntropyView {
  readonly shown: boolean;
  readonly percent: number;
  readonly warn: boolean;
  readonly cutPercent: number;
}

let lastEntropyView: { key: string; view: EntropyView } | null = null;
export const selectEntropyView = computed<EntropyView>(() => {
  const s = gameState.value;
  const percent = entropyMeter(s);
  const view: EntropyView = {
    shown: percent > 0 && PHASE_ORDER.indexOf(s.phase as Phase) >= PHASE_ORDER.indexOf(Phase.SPACE),
    percent,
    warn: isEntropyWarn(s),
    cutPercent: Math.round((1 - entropyProductionShare(s)) * PERCENT),
  };
  const key = JSON.stringify(view);
  if (lastEntropyView && lastEntropyView.key === key) return lastEntropyView.view;
  lastEntropyView = { key, view };
  return view;
});

/** The Entropy Dampener's BUILD card (Story 7.4): its level, the next level's price, or why it can't be built. */
export interface DampenerCard {
  readonly level: number;
  readonly maxLevel: number;
  readonly cost: { readonly voidCrystals: number; readonly stone: number } | null;
  readonly refusal: RefusalReason | null;
  /** How much each level slows the rise, a whole percent. */
  readonly slowsPercent: number;
}

let lastDampener: { key: string; card: DampenerCard } | null = null;
export const selectDampenerCard = computed<DampenerCard>(() => {
  const s = gameState.value;
  const level = s.entropyDampener.level;
  const maxLevel = entropyBalance.dampener.maxLevel;
  const card: DampenerCard = {
    level,
    maxLevel,
    cost: level >= maxLevel ? null : dampenerCost(level),
    refusal: dampenerRefusal(s),
    slowsPercent: Math.round((1 - entropyBalance.dampener.riseShare) * PERCENT),
  };
  const key = JSON.stringify(card);
  if (lastDampener && lastDampener.key === key) return lastDampener.card;
  lastDampener = { key, card };
  return card;
});

/**
 * The Transcendence loop on the prestige card (Story 7.9): the count, the one
 * this prestige would make (a prestige from Transcendence adds one), and the
 * share of Legacy Points each adds to every later prestige, whole percents.
 */
export interface TranscendenceReward {
  readonly shown: boolean;
  readonly count: number;
  readonly next: number;
  readonly nowPercent: number;
  readonly nextPercent: number;
}

let lastReward: { key: string; r: TranscendenceReward } | null = null;
export const selectTranscendenceReward = computed<TranscendenceReward>(() => {
  const s = gameState.value;
  const count = s.prestige.transcendences ?? 0;
  const next = count + (s.phase === Phase.TRANSCENDENCE ? 1 : 0);
  const share = prestigeBalance.lp.transcendenceShare;
  const r: TranscendenceReward = { shown: next > 0, count, next, nowPercent: Math.round(count * share * PERCENT), nextPercent: Math.round(next * share * PERCENT) };
  const key = JSON.stringify(r);
  if (lastReward && lastReward.key === key) return lastReward.r;
  lastReward = { key, r };
  return r;
});

/** The bonus Legacy Points a prestige earns at full entropy (Story 7.4: named on the prestige card). */
export const selectEntropyBonusAtMax = computed(() => entropyPrestigeBonusAtMax());

const canPurchaseUpgrades = new Map<PrestigeUpgradeId, ReadonlySignal<boolean>>();
/** Whether a Legacy-tree upgrade can be bought now. */
export function selectCanPurchasePrestigeUpgrade(id: PrestigeUpgradeId): ReadonlySignal<boolean> {
  return memo(canPurchaseUpgrades, id, () => canPurchasePrestigeUpgrade(gameState.value, id));
}

// --- Automation targets (Story 4.10, UX-DR16) --------------------------------------------------

const automationSelectors = new Map<string, ReadonlySignal<unknown>>();
function automationMemo<T>(verb: AutomationVerb, part: string, read: (s: GameState) => T): ReadonlySignal<T> {
  return memo(automationSelectors as Map<string, ReadonlySignal<T>>, `${verb}:${part}`, () => read(gameState.value));
}

/** The verb's target row shows (learned by hand, or the phase after its own; its screen open). */
export function selectAutomationShown(verb: AutomationVerb): ReadonlySignal<boolean> {
  return automationMemo(verb, 'shown', (s) => isAutomationShown(s, verb));
}
/** The row's `KEEP N`. */
export function selectAutomationTarget(verb: AutomationVerb): ReadonlySignal<number> {
  return automationMemo(verb, 'target', (s) => s.automation.targets[verb].target);
}
/** The row's `[AUTO]`. */
export function selectAutomationOn(verb: AutomationVerb): ReadonlySignal<boolean> {
  return automationMemo(verb, 'on', (s) => s.automation.targets[verb].on);
}
/** What the target counts now (the brood, the army, the scouts or warriors). */
export function selectAutomationCount(verb: AutomationVerb): ReadonlySignal<number> {
  return automationMemo(verb, 'count', (s) => automationCount(s, verb));
}
/** off, holding (at or over target), working (under, nothing in the way) or blocked. */
export function selectAutomationState(verb: AutomationVerb): ReadonlySignal<AutomationStatus['kind']> {
  return automationMemo(verb, 'state', (s) => automationStatus(s, verb, territoryBonuses(s)).kind);
}
/** Why a blocked row can't reach its target (`food_short`, …), or null. */
export function selectAutomationBlock(verb: AutomationVerb): ReadonlySignal<AutomationBlock | null> {
  return automationMemo(verb, 'block', (s) => automationBlock(s, verb, territoryBonuses(s)));
}

// ─── FRONT → STARS (Story 7.3) ──────────────────────────────────────

/** One planet on the star map: its state and how many ships and probes are heading there. */
export interface StarMapPlanet {
  readonly name: string;
  readonly type: PlanetType;
  readonly state: PlanetState;
  readonly out: number;
}

function planetState(s: GameState, name: string): PlanetState {
  if (s.exploredPlanets.includes(name)) return 'explored';
  return s.discoveredPlanets.includes(name) ? 'discovered' : 'unknown';
}

let lastStarMap: { key: string; view: readonly StarMapPlanet[] } | null = null;
/** The star map's planets in order (Story 7.3). Keeps its value while nothing in it changed (#186). */
export const selectStarMap = computed<readonly StarMapPlanet[]>(() => {
  const s = gameState.value;
  const heading = (name: string) => s.spaceExplorations.filter((e) => e.destination === name).length + s.spaceProbes.filter((p) => p.destination === name).length;
  const view = PLANETS.map((p) => ({ name: p.name, type: p.type, state: planetState(s, p.name), out: heading(p.name) }));
  const key = JSON.stringify(view);
  if (lastStarMap && lastStarMap.key === key) return lastStarMap.view;
  lastStarMap = { key, view };
  return view;
});

/** A planet's peek (Story 7.3): what it yields on this ship, its risk, the trip, and why EXPLORE or PROBE would refuse. */
export interface PlanetPeek {
  readonly name: string;
  readonly type: PlanetType;
  readonly state: PlanetState;
  /** A full return's loot on the current ship (Story 7.2), whole resources. */
  readonly yields: readonly { readonly resource: string; readonly amount: number }[];
  readonly riskPercent: number;
  readonly tripMs: number;
  readonly exploreRefusal: RefusalReason | null;
  readonly probeRefusal: RefusalReason | null;
  readonly probeScouts: number;
}

const planetPeeks = new Map<string, ReadonlySignal<PlanetPeek>>();
export function selectPlanetPeek(name: string): ReadonlySignal<PlanetPeek> {
  let last: { key: string; peek: PlanetPeek } | null = null;
  return memo(planetPeeks, name, () => {
    const s = gameState.value;
    const planet = PLANETS.find((p) => p.name === name) ?? PLANETS[0];
    const loot = explorationLoot(s, planet.name, 'success');
    const peek: PlanetPeek = {
      name: planet.name,
      type: planet.type,
      state: planetState(s, planet.name),
      yields: Object.entries(loot).map(([resource, amount]) => ({ resource, amount: amount ?? 0 })),
      riskPercent: Math.round(explorationRisk(s, planet.name) * PERCENT),
      tripMs: explorationLengthMs(s, planet.name),
      exploreRefusal: exploreRefusal(s, planet.name),
      probeRefusal: probeRefusal(s),
      probeScouts: spaceBalance.probeScouts,
    };
    const key = JSON.stringify(peek);
    if (last && last.key === key) return last.peek;
    last = { key, peek };
    return peek;
  });
}

/** The ship card above the star map (Story 7.3): the level's name and the next level's price, or why it can't be bought. */
export interface ShipCard {
  readonly level: number;
  readonly name: string | null;
  readonly next: { readonly name: string; readonly cost: Readonly<Record<string, number>>; readonly refusal: RefusalReason | null } | null;
  readonly fuel: number;
  readonly maxFuel: number;
}

let lastShipCard: { key: string; card: ShipCard } | null = null;
export const selectShipCard = computed<ShipCard>(() => {
  const s = gameState.value;
  const level = s.spaceship.level;
  const top = level >= MAX_SHIP_LEVEL;
  const cost = top ? null : getShipCost(level);
  const card: ShipCard = {
    level,
    name: level > 0 ? shipName(level) : null,
    next: cost
      ? {
          name: shipName(level + 1),
          cost: Object.fromEntries(Object.entries(cost).filter(([, n]) => n > 0)),
          refusal: canAffordShipCost(s, cost) ? null : 'cannot_afford',
        }
      : null,
    fuel: s.spaceship.fuel,
    maxFuel: s.spaceship.maxFuel,
  };
  const key = JSON.stringify(card);
  if (lastShipCard && lastShipCard.key === key) return lastShipCard.card;
  lastShipCard = { key, card };
  return card;
});

/** What is out among the stars (Story 7.3): each exploration and probe, with the time until it is back. */
export interface StarsOut {
  readonly id: string;
  readonly kind: 'exploration' | 'probe';
  readonly destination: string;
  readonly remainingMs: number;
}

let lastOut: { key: string; out: readonly StarsOut[] } | null = null;
export const selectStarsOut = computed<readonly StarsOut[]>(() => {
  const s = gameState.value;
  const MINUTE_MS = HOUR_MS / 60;
  const minute = (ms: number) => Math.max(0, Math.ceil(ms / MINUTE_MS) * MINUTE_MS);
  const out: StarsOut[] = [
    ...s.spaceExplorations.map((e) => ({ id: e.id, kind: 'exploration' as const, destination: e.destination, remainingMs: minute(e.remainingMs) })),
    ...s.spaceProbes.map((p) => ({ id: p.id, kind: 'probe' as const, destination: p.destination, remainingMs: minute(p.remainingMs) })),
  ];
  const key = JSON.stringify(out);
  if (lastOut && lastOut.key === key) return lastOut.out;
  lastOut = { key, out };
  return out;
});

/**
 * Story 11.4 (#437): the price tags where the player changes who eats. For
 * each role, the net food change (a second) of moving one free worker there,
 * while one is free (none otherwise); and what the larvae waiting will eat
 * as workers. Keeps its value while no tag changes (#186).
 */
export interface PriceTags {
  readonly roles: Readonly<Partial<Record<RoleId, number>>>;
  readonly larvaeEatPerSec: number;
}
let lastTags: { readonly key: string; readonly tags: PriceTags } | null = null;
/** A delta this small is float noise from the rate sums, not a price. */
const TAG_EPSILON = 1e-9;
export const selectPriceTags = computed<PriceTags>(() => {
  const s = gameState.value;
  const roles: Partial<Record<RoleId, number>> = {};
  if (freeWorkers(s) >= 1) {
    const base = netFoodPerSec(s);
    // Every role but GATHER and RESEARCH changes the food the same way (the worker stops bringing in idle food), so three moves cover them all.
    const memo = new Map<string, number | null>();
    for (const r of ROLES) {
      const kind = r.id === 'gather' || r.id === 'research' ? r.id : 'other';
      if (!memo.has(kind)) {
        const moved = moveWorkers(s, 'free', r.id, 1);
        // Only where the [+] can act: a move the rules refuse leaves the state as it was.
        memo.set(kind, moved === s ? null : netFoodPerSec(moved) - base);
      }
      const d = memo.get(kind);
      if (d !== null && d !== undefined && Math.abs(d) > TAG_EPSILON) roles[r.id] = d;
    }
  }
  // Only the larvae the free rooms can take become eaters (a full nest adds none).
  const maturing = Math.min(waitingLarvae(s), freeRooms(s));
  const tags = { roles, larvaeEatPerSec: maturing > 0 ? maturing * foodParts(s).perWorkerEats : 0 };
  const key = JSON.stringify([tagKey(roles), formatSheetRate(tags.larvaeEatPerSec)]);
  if (lastTags && lastTags.key === key) return lastTags.tags;
  lastTags = { key, tags };
  return tags;
});

/** What the tags show (text and sign), so a change of raw value under the same text keeps the value but a sign change doesn't. */
function tagKey(roles: Partial<Record<RoleId, number>>): string {
  return Object.entries(roles).map(([k, v]) => `${k}:${formatSheetRate(v ?? 0)}:${Math.sign(v ?? 0)}`).join(',');
}
