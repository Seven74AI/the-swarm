import type { GameState } from '../state/GameState';
import { crowdedPercent, crowdingBites } from '../systems/Crowding';
import { canBuyReinforcement } from '../systems/Reinforce';
import { roomJobRefusal, type RoomSlot } from '../systems/RoomJobs';
import { getFoodLimit } from '../systems/FoodLimit';
import { busiestOutpost, claimRefusal, frontier, getClaimCost, outpostCapOf, post, postRefusal, postedOn } from '../systems/TerritorySystem';
import { forayRefusal, forayResource, foraysOpen, spaceForayRefusal } from '../systems/Forays';
import { territoryBalance } from '../data/balance/territory';
import { netFoodOf } from '../systems/ResourceSystem';
import { TileType } from '../state/GameState';
import { PHASE_ORDER, Phase } from '../phases/phases';
import { MAX_ACTIVE_EXPEDITIONS, distanceToLand, expeditionDurationMs } from '../systems/ExpeditionSystem';
import { MAX_ACTIVE_EXPLORATIONS as MAX_ACTIVE_EXPLORATIONS_IN_SPACE, MAX_PROBES, explorationLengthMs } from '../systems/ExplorationSystem';
import { spaceBalance } from '../data/balance/space';
import { PLANETS } from '../data/planets';
import { nestEnemy, raidableNests } from '../systems/Raids';
import { recruitmentBalance } from '../data/balance/recruitment';
import { simBalance } from '../data/balance/sim';
import { conditionMet, goalFor } from '../state/queries';
import type { BuildingType } from '../systems/BuildingSystem';
import { getNextAction, isCapacityCritical, isFoodCritical, itemPrice, type ActionIntent } from '../systems/NextAction';
import { freeWorkers, getReallocation, moveWorkers, netFoodPerSec, roleCount, type MoveSource } from '../systems/Workforce';
import { getEnemyDef, scaleEnemy, type EnemyDef } from '../systems/EnemySystem';
import { assessMatchup } from '../systems/CombatRounds';
import { soldierBalance } from '../data/balance/soldiers';
import { combatBalance } from '../data/balance/combat';
import { isStarving, type WorkerRole } from '../systems/ResourceSystem';
import { TerritorySystem } from '../systems/TerritorySystem';
import type { RoleId } from '../data/content/roles';
import type { AutomationVerb } from '../data/content/automation';
import { automationCount, isAutomationActive, isAutomationShown, maxAutomationTarget } from '../systems/AutomationTargets';
import { getEffects } from '../systems/BuildingSystem';
import { feedRefusal, freeRooms } from '../systems/Brood';
import { canBuyAutoDig, canBuyMandibles, nextRoom } from '../systems/Dig';
import { canPurchasePrestigeUpgrade } from '../systems/PrestigeSystem';
import type { PrestigeUpgradeId } from '../data/prestigeTree';

/**
 * One move of the simulated player (Story 3.7, AR15). Each names the action
 * in `actions/` the runner calls for it, the same one a button calls: the
 * runner validates nothing itself.
 */
export type SimMove =
  /** A next-action suggestion, run through `actions.perform`. */
  | { readonly kind: 'intent'; readonly intent: ActionIntent }
  /** `taps` presses of LAY EGG (`actions.layEgg`). */
  | { readonly kind: 'layEgg'; readonly taps: number }
  /**
   * `presses` presses of DIG (`actions.dig`, Story 9.2). `rhythm` (Story 9.20):
   * `'off'` presses off the beat, `'cap'` every press at the highest rhythm;
   * absent, the run's `SimOptions.rhythm` decides (off by default).
   */
  | { readonly kind: 'dig'; readonly presses: number; readonly rhythm?: SimRhythm }
  /** `taps` taps on the brood to FEED it (`actions.feed`, Story 9.4). */
  | { readonly kind: 'feed'; readonly taps: number }
  | { readonly kind: 'stepRole'; readonly role: RoleId; readonly delta: number }
  | { readonly kind: 'moveWorkers'; readonly from: MoveSource; readonly to: RoleId; readonly count: number }
  | { readonly kind: 'trainSoldier' }
  /** FIGHT the enemy on the card. */
  | { readonly kind: 'fight'; readonly enemyType: string }
  /** A target row's `[−] N [+]` (`actions.setAutomationTarget`, Story 4.10). */
  | { readonly kind: 'setAutomationTarget'; readonly verb: AutomationVerb; readonly target: number }
  /** A target row's `[AUTO]` (`actions.setAutomation`). */
  | { readonly kind: 'setAutomation'; readonly verb: AutomationVerb; readonly on: boolean }
  /** One room's job (`actions.setRoomJob`, Story 9.14). */
  | { readonly kind: 'setRoomJob'; readonly from: RoomSlot; readonly to: RoomSlot }
  /** Claim a map tile (`actions.claimTile`, Story 6.2). */
  | { readonly kind: 'claimTile'; readonly x: number; readonly y: number }
  /** Raid an enemy nest (`actions.raidNest`, Story 6.6). */
  | { readonly kind: 'raidNest'; readonly x: number; readonly y: number }
  /** Recruit a scout (`actions.recruitScout`, Story 6.5: expeditions need one). */
  | { readonly kind: 'recruitScout' }
  /** Send a party to a tile (`actions.startExpedition`, Story 6.5). */
  | { readonly kind: 'startExpedition'; readonly scouts: number; readonly warriors: number; readonly x: number; readonly y: number }
  /** Post workers to an outpost (`actions.postWorkers`, Story 6.3). */
  | { readonly kind: 'postWorkers'; readonly x: number; readonly y: number; readonly delta: number }
  /** Send a crew to near space over a planet (`actions.sendSpaceForay`, Story 10.4). */
  | { readonly kind: 'sendSpaceForay'; readonly planet: string; readonly party: number }
  /** Send a foray from a claimed tile's outpost (`actions.sendForay`, Story 10.2). */
  | { readonly kind: 'sendForay'; readonly x: number; readonly y: number; readonly party: number }
  /** Send a probe with a scout to a planet (`actions.launchProbe`, Story 7.1). */
  | { readonly kind: 'launchProbe'; readonly destination: string }
  /** EXPLORE a planet (`actions.explore`, Story 7.2). */
  | { readonly kind: 'explore'; readonly destination: string }
  /** PRESTIGE (`actions.prestige`, Story 7.10's prestige player). */
  | { readonly kind: 'prestige' }
  /** Buy a Legacy upgrade (`actions.buyPrestigeUpgrade`, Story 7.10). */
  | { readonly kind: 'buyPrestigeUpgrade'; readonly id: PrestigeUpgradeId };

/** How the simulated player's DIG presses keep the rhythm (Story 9.20): never, or always at the cap. */
export type SimRhythm = 'off' | 'cap';

/** What the runner tells the policy about this look: the taps it has time for (only on its first look of a step). */
export interface PolicyTurn {
  readonly taps: number;
}

/**
 * A player: a pure function from the state to the moves it makes now, in
 * order (architecture N2). The runner applies them one by one through the
 * actions, then asks again while moves keep landing.
 */
export type PlayerPolicy = (state: GameState, turn: PolicyTurn) => readonly SimMove[];

const WORKER_ROLES: readonly WorkerRole[] = ['gather', 'forage', 'tend', 'dig', 'guard'];
const isWorkerRole = (id: string): id is WorkerRole => (WORKER_ROLES as readonly string[]).includes(id);
/** Where a goal role takes a worker from when none is free: jobs that bring no food first. */
const DONORS: readonly WorkerRole[] = ['tend', 'forage', 'dig', 'gather'];

/** A goal condition that counts a role (the Colony goal's GUARD): one more worker on it. */
function goalRoleMoves(s: GameState): SimMove[] {
  const goal = goalFor(s.phase);
  if (!goal) return [];
  const out: SimMove[] = [];
  for (const c of goal.conditions) {
    if (!isWorkerRole(c.id) || conditionMet(c, s)) continue;
    const role = c.id;
    if (freeWorkers(s) > 0) {
      out.push({ kind: 'stepRole', role, delta: 1 });
      continue;
    }
    const from = DONORS.find((d) => d !== role && roleCount(s, d) > 0);
    if (from) out.push({ kind: 'moveWorkers', from, to: role, count: 1 });
  }
  return out;
}

/**
 * Whether tapping still helps the phase goal (Story 3.11). LAY EGG stays on
 * NEST in every phase and, until automation opens (Story 4.10), it is the only
 * egg source, so a player whose goal lacks workers keeps tapping. In Egg
 * Laying tapping is the whole phase (every extra egg is one more that may
 * hatch early); later the player stops once the brood waiting (eggs and
 * larvae) already covers the workers the goal lacks.
 */
function needsWorkers(s: GameState): boolean {
  const c = goalFor(s.phase)?.conditions.find((x) => x.id === 'workers');
  if (!c || conditionMet(c, s)) return false;
  if (s.phase === Phase.EGG_LAYING) return true;
  // Once the queen lays on her own (Story 4.10), the player stops tapping.
  if (isAutomationActive(s, 'lay')) return false;
  return s.resources.workers + s.resources.eggs + s.resources.larvae < c.target(s);
}

/**
 * The fewest soldiers that make the enemy on the card no longer dangerous,
 * looking no further than what could be trained now; null if none would.
 */
function soldiersNeeded(s: GameState, enemy: EnemyDef, most: number): number | null {
  for (let n = 1; n <= most; n++) {
    if (assessMatchup(s, enemy, n) !== 'dangerous') return n;
  }
  return null;
}

/**
 * One more soldier (Story 4.10): TRAIN by hand until the training row
 * appears, then one more on its target (the colony trains it, and keeps the
 * army there after losses).
 */
function trainOne(s: GameState): SimMove[] {
  if (!isAutomationShown(s, 'train')) return [{ kind: 'trainSoldier' }];
  const row = s.automation.targets.train;
  const army = automationCount(s, 'train');
  // A target the colony is still working toward: wait for it.
  if (row.on && row.target > army) return [];
  return keep(s, 'train', army + 1);
}

/**
 * Combat (FR13): fight the enemy on the card once the army is not outmatched,
 * otherwise train soldiers up to the size that is; with nothing left to train
 * (no free worker, none in training), fight with what there is.
 */
function combatMoves(s: GameState): SimMove[] {
  if (s.phase !== Phase.COMBAT) return [];
  // The enemy on the card (Story 4.1), as the battle scales it.
  const enemy = scaleEnemy(getEnemyDef(s.nextEnemy), s.battlesWon);
  const army = s.combatSoldiers;
  const coming = army + s.soldierPipeline.count;
  const canTrain = freeWorkers(s) > 0 && s.resources.food >= soldierBalance.costFood && !isFoodCritical(s);
  if (army > 0 && assessMatchup(s, enemy) !== 'dangerous') return [{ kind: 'fight', enemyType: enemy.type }];
  const needed = soldiersNeeded(s, enemy, coming + freeWorkers(s));
  if (canTrain && (needed === null || coming < needed)) return trainOne(s);
  if (army > 0 && s.soldierPipeline.count === 0 && !canTrain) return [{ kind: 'fight', enemyType: enemy.type }];
  return [];
}

/**
 * A full nest that WRKR's reallocation cannot help (it takes only free and
 * TEND workers to DIG): move one gatherer to DIG while the food income stays
 * at or above zero without it (Story 4.4). The max-army player's army eats
 * every digger into GATHER; once fed, it digs again, as a player would,
 * instead of waiting on a full nest forever. The default player keeps its
 * Story 3.11 moves (its pacing is tuned on them).
 */
function digWhenFed(s: GameState): SimMove[] {
  if (getReallocation(s) || !isCapacityCritical(s) || roleCount(s, 'gather') < 1) return [];
  const moved = moveWorkers(s, 'gather', 'dig', 1);
  if (moved === s || netFoodPerSec(moved) < 0) return [];
  return [{ kind: 'moveWorkers', from: 'gather', to: 'dig', count: 1 }];
}

/** The effective nest capacity (dug rooms plus the warehouse). */
function nestCapacity(s: GameState): number {
  return s.resources.nestCapacity + (getEffects('warehouse', s.buildings.warehouse.level).nestCapacity ?? 0);
}

/** Set a row to `target` and turn it on: only the moves that change something (an unchanged row is no move). */
function keep(s: GameState, verb: AutomationVerb, target: number): SimMove[] {
  const row = s.automation.targets[verb];
  const out: SimMove[] = [];
  if (row.target !== target) out.push({ kind: 'setAutomationTarget', verb, target });
  if (!row.on) out.push({ kind: 'setAutomation', verb, on: true });
  return out;
}

/**
 * The laying row (Story 4.10): once it appears after Egg Laying, the player
 * hands the laying to the queen with a brood the size of the nest, so an
 * emptied nest can refill, and stops tapping (`needsWorkers`). In Egg Laying
 * tapping is the phase, so the row waits.
 */
function layAutomation(s: GameState): SimMove[] {
  if (s.phase === Phase.EGG_LAYING || !isAutomationShown(s, 'lay')) return [];
  return keep(s, 'lay', Math.min(nestCapacity(s), maxAutomationTarget()));
}

/**
 * Whether the nest needs another room (Story 9.2): from Colony on, when the
 * workers and the brood waiting to hatch (eggs and larvae) would not fit.
 */
function needsRoom(s: GameState): boolean {
  if (s.phase === Phase.EGG_LAYING) return false;
  return s.resources.workers + s.resources.eggs + s.resources.larvae >= nestCapacity(s);
}


/**
 * Sharper mandibles (Story 9.19): bought, a level a look, only on a look where
 * the player is digging by hand (it has taps and the nest is short of room),
 * while auto-dig is neither on nor about to be bought, and only when the next
 * room is more presses away than the look has taps (an early check-in is
 * thousands of presses, more than any Colony room: the spec's "one check-in"
 * would never buy, so the look is the yardstick).
 */
export function wantsMandibles(s: GameState, turn: PolicyTurn): boolean {
  if (turn.taps <= 0 || s.dig.auto || canBuyAutoDig(s) || !needsRoom(s) || !canBuyMandibles(s)) return false;
  return nextRoom(s).presses > turn.taps;
}

/** Crowding that costs at least this share of the work (%) at the start of a look is a crowded look (Story 9.21). */
export const REINFORCE_AT_CROWDED_PERCENT = 10;

/**
 * Reinforced rooms (Story 9.21): bought at the start of a look
 * (it has taps) that finds the nest crowded enough to cost at least
 * `REINFORCE_AT_CROWDED_PERCENT` % of the work, while auto-dig is not waiting
 * to be bought. The policy has no memory, so "crowded for a whole check-in"
 * is read as "crowded this hard when it looks". Like every BUILD item it may
 * also come through the next-action rule's "any affordable item" fallback.
 */
export function wantsReinforcement(s: GameState, turn: PolicyTurn): boolean {
  if (turn.taps <= 0 || canBuyAutoDig(s) || !canBuyReinforcement(s)) return false;
  return (crowdedPercent(s) ?? 0) >= REINFORCE_AT_CROWDED_PERCENT;
}

/**
 * A room-job change paid in stone (Story 9.28): at the start of a look that
 * finds the food store full, a plain room (else a Gallery the nest can spare)
 * becomes a Larder (it raises the limit), when the stone is there and no fresh
 * room could take the job for free. Returns the room to change, or null.
 */
export function wantsLarder(s: GameState, turn: PolicyTurn): RoomSlot | null {
  if (turn.taps <= 0 || s.roomJobs.fresh > 0 || s.resources.food < getFoodLimit(s)) return null;
  // A plain room first; else a Gallery, when the nest can spare its extra room.
  if (roomJobRefusal(s, 'plain', 'larder') === null) return 'plain';
  // Never while crowded: the next room would only take the Gallery back (no churn).
  return !crowdingBites(s) && roomJobRefusal(s, 'gallery', 'larder') === null ? 'gallery' : null;
}

/**
 * A Larder no longer needed (Story 9.28): at the start of a look that finds
 * the nest crowded and the store under half full, a Larder becomes a Gallery,
 * for stone. It only adds room, so it is never refused for capacity.
 */
export function wantsGalleryFromLarder(s: GameState, turn: PolicyTurn): boolean {
  if (turn.taps <= 0 || s.roomJobs.fresh > 0 || !crowdingBites(s)) return false;
  if (s.resources.food * 2 >= getFoodLimit(s)) return false;
  return roomJobRefusal(s, 'larder', 'gallery') === null;
}

/** The terrains worth claiming first (Story 6.2): the ones that will bring something in, then bare ground to reach further. */
const CLAIM_ORDER: readonly TileType[] = [TileType.MEADOW, TileType.FOREST, TileType.MOUNTAIN, TileType.EMPTY];

/** The frontier tile the simulated player claims now (Story 6.2): the best terrain it can afford, or null. */
export function tileToClaim(s: GameState): { readonly x: number; readonly y: number } | null {
  // A reserve: twice the price in hand before claiming land that brings nothing until it is worked;
  // Story 10.5: never more food than the store can hold (then the price and what fits under the limit).
  const cost = getClaimCost(s);
  const foodNeeded = Math.max(cost.food, Math.min(2 * cost.food, getFoodLimit(s)));
  if (s.resources.food < foodNeeded || s.resources.wood < 2 * cost.wood) return null;
  const open = frontier(s).filter((t) => claimRefusal(s, t.x, t.y) === null);
  // Story 6.13: the land grows toward the rival queen's nest (Expansion's goal takes it): nearest it first
  // within each terrain, and straight at it once the rest of the goal's tiles are held.
  const rival = s.rivalNest === null ? null : s.mapTiles[s.rivalNest];
  const toRival = (t: { x: number; y: number }) => (rival ? Math.max(Math.abs(t.x - rival.x), Math.abs(t.y - rival.y)) : 0);
  const byRival = [...open].sort((a, b) => toRival(a) - toRival(b));
  const goal = goalFor(s.phase)?.conditions.find((c) => c.id === 'tiles');
  if (rival && !rival.claimed && goal && goal.current(s) >= goal.target(s) - simBalance.beelineTiles && byRival[0]) {
    return { x: byRival[0].x, y: byRival[0].y };
  }
  for (const type of CLAIM_ORDER) {
    const t = byRival.find((x) => x.type === type);
    if (t) return { x: t.x, y: t.y };
  }
  return null;
}

/**
 * Where the simulated player posts free workers now (Story 6.3): to an
 * outpost under its cap whose resource the colony holds least of, as many as
 * fit, never so many that the colony stops feeding itself (a meadow always
 * may: it brings food). Null when no worker is free or nothing fits.
 */
export function outpostToPost(s: GameState): { readonly x: number; readonly y: number; readonly delta: number } | null {
  const free = freeWorkers(s);
  if (free <= 0) return null;
  const open = s.mapTiles.filter((t) => postRefusal(s, t.x, t.y, 1) === null);
  if (open.length === 0) return null;
  const stock = (t: (typeof open)[number]) => s.resources[territoryBalance.yields[t.type]!.resource];
  const territory = new TerritorySystem();
  for (const t of [...open].sort((a, b) => stock(a) - stock(b))) {
    let n = Math.min(free, outpostCapOf(s, t.type) - postedOn(t));
    const food = territoryBalance.yields[t.type]!.resource === 'food';
    while (n > 0 && !food) {
      const next = post(s, t.x, t.y, n);
      if (netFoodOf(next, territory.getBonuses(next)) >= 0) break;
      n = Math.floor(n / 2);
    }
    if (n > 0) return { x: t.x, y: t.y, delta: n };
  }
  return null;
}

/**
 * The hidden tiles no party is out to yet, nearest the claimed land first,
 * then in map order (Story 6.5). A claim reveals its ring (Story 6.2), so the
 * nearest hidden ground is usually two steps out.
 */
export function tilesToExplore(s: GameState): { readonly x: number; readonly y: number }[] {
  const out = new Set(s.expeditions.map((e) => e.target));
  return s.mapTiles
    .map((t, i) => ({ t, i }))
    .filter(({ t, i }) => !t.discovered && !out.has(i))
    // Story 11.2: among the nearest, finish a survey already started rather than spread points thin.
    .sort((a, b) => distanceToLand(s, a.i) - distanceToLand(s, b.i) || (b.t.surveyed ?? 0) - (a.t.surveyed ?? 0) || a.i - b.i)
    .map(({ t }) => ({ x: t.x, y: t.y }));
}

/**
 * Expeditions (Story 6.5): while a slot is free and a tile is still hidden,
 * send one scout (to the nearest; to the farthest when the parties out would
 * all be home within `simBalance.longTripMs`, #614) and up to `simBalance.expeditionWarriors` warriors
 * there; with no scout at home, recruit one when the barracks, a free worker
 * and twice its food are there.
 */
export function expeditionMoves(s: GameState): SimMove[] {
  if (PHASE_ORDER.indexOf(s.phase as Phase) < PHASE_ORDER.indexOf(Phase.EXPANSION)) return [];
  if (s.expeditions.length >= MAX_ACTIVE_EXPEDITIONS) return [];
  const open = tilesToExplore(s);
  // #614: keep one party on a long trip: once parties are out and none lasts past a night, send this one farthest.
  const longOut = s.expeditions.some((e) => e.remainingMs > simBalance.longTripMs);
  const farthest = () => open.reduce((a, b) => (expeditionDurationMs(s, b.y * 8 + b.x) > expeditionDurationMs(s, a.y * 8 + a.x) ? b : a));
  const to = open.length === 0 ? undefined : s.expeditions.length > 0 && !longOut ? farthest() : open[0];
  if (!to) return [];
  if (s.soldiers.scouts >= 1) {
    const warriors = Math.min(s.soldiers.warriors, simBalance.expeditionWarriors);
    return [{ kind: 'startExpedition', scouts: 1, warriors, x: to.x, y: to.y }];
  }
  if (canRecruitScout(s)) return [{ kind: 'recruitScout' }];
  // #614: every worker has a job, so free one first (jobs that bring no food first); else the slots sit idle.
  const from = DONORS.find((d) => roleCount(s, d) > 0);
  if (from && freeWorkers(s) < 1 && canRecruitScout({ ...s, workersAssigned: { ...s.workersAssigned, [from]: roleCount(s, from) - 1 } })) {
    return [{ kind: 'stepRole', role: from, delta: -1 }, { kind: 'recruitScout' }];
  }
  return [];
}

/** A scout recruit the barracks would take now (Story 6.5): expeditions and probes both send one. */
function canRecruitScout(s: GameState): boolean {
  const cap = getEffects('barracks', s.buildings.barracks.level).scoutsCap ?? 0;
  return s.buildings.barracks.level >= recruitmentBalance.scoutBarracksLevel && cap > 0 && freeWorkers(s) >= 1 && s.resources.food >= 2 * recruitmentBalance.scoutFoodCost;
}

/**
 * The planet whose resource the Space goal lacks most (Story 7.2): the
 * goal's share still missing of each space resource, and the first planet
 * whose loot brings the most-missing one; null once nothing is missing.
 */
export function planetToExplore(s: GameState): string | null {
  const goal = goalFor(s.phase);
  let best: { readonly key: string; readonly missing: number } | null = null;
  for (const c of goal?.conditions ?? []) {
    const target = c.target(s);
    const missing = target > 0 ? Math.max(0, target - c.current(s)) / target : 0;
    if (missing > 0 && (!best || missing > best.missing)) best = { key: c.id, missing };
  }
  if (!best) return null;
  const key = best.key;
  const planet = PLANETS.find((p) => (spaceBalance.loot[p.type] as Readonly<Record<string, number>>)[key] > 0);
  return planet?.name ?? null;
}

/**
 * Space (Stories 7.1–7.2): with the ship built, EXPLORE the planet the goal
 * needs most while an exploration slot is free (`actions.explore`), then
 * probe: send a scout to the first planet no probe is heading for,
 * undiscovered ones first, or recruit one when none is home.
 */
export function spaceMoves(s: GameState): SimMove[] {
  if (s.phase !== Phase.SPACE || s.spaceship.level <= 0) return [];
  const goalPlanet = planetToExplore(s);
  // #614: keep one exploration on a long trip: with some out and none lasting past a night, go where the trip is longest.
  const longOut = s.spaceExplorations.some((e) => e.remainingMs > simBalance.longTripMs);
  const longest = () => PLANETS.reduce((a, b) => (explorationLengthMs(s, b.name) > explorationLengthMs(s, a.name) ? b : a)).name;
  const explore = goalPlanet && s.spaceExplorations.length > 0 && !longOut ? longest() : goalPlanet;
  if (explore && s.spaceExplorations.length < MAX_ACTIVE_EXPLORATIONS_IN_SPACE) return [{ kind: 'explore', destination: explore }];
  if (s.spaceProbes.length >= MAX_PROBES) return [];
  const heading = new Set(s.spaceProbes.map((p) => p.destination));
  const free = PLANETS.filter((p) => !heading.has(p.name));
  const to = free.find((p) => !s.discoveredPlanets.includes(p.name)) ?? free[0];
  if (!to) return [];
  if (s.soldiers.scouts >= 1) return [{ kind: 'launchProbe', destination: to.name }];
  return canRecruitScout(s) ? [{ kind: 'recruitScout' }] : [];
}

/**
 * A foray (Story 10.2): with a charge and none out, from Expansion on, send
 * `simBalance.forayParty` workers (or all there are) from the outpost whose
 * resource the next claim lacks most (food or wood, by the share of its price
 * held; every other resource ties last, in map order). Null when nothing can go.
 */
export function forayToSend(s: GameState): { readonly x: number; readonly y: number; readonly party: number } | null {
  if (!foraysOpen(s) || s.forays.out || s.forays.charges < 1) return null;
  const cost = getClaimCost(s);
  const held = (r: string): number => (r === 'food' ? s.resources.food / Math.max(1, cost.food) : r === 'wood' ? s.resources.wood / Math.max(1, cost.wood) : Number.POSITIVE_INFINITY);
  let best: { readonly i: number; readonly need: number } | null = null;
  s.mapTiles.forEach((t, i) => {
    if (forayRefusal(s, i, 1) !== null) return;
    const need = held(forayResource(s, i) ?? '');
    if (!best || need < best.need) best = { i, need };
  });
  if (!best) return null;
  const i = (best as { readonly i: number }).i;
  const party = Math.min(simBalance.forayParty, postedOn(s.mapTiles[i]));
  return { x: i % 8, y: Math.floor(i / 8), party };
}

/**
 * A foray to near space (Story 10.4): in Space, with the ship, a charge and
 * none out, a crew of `simBalance.forayParty` (or all the busiest outpost has)
 * goes over the planet whose resource the Space goal lacks most. Null otherwise.
 */
export function spaceForayToSend(s: GameState): { readonly planet: string; readonly party: number } | null {
  const planet = planetToExplore(s);
  const from = busiestOutpost(s);
  if (!planet || from === null) return null;
  const party = Math.min(simBalance.forayParty, postedOn(s.mapTiles[from]));
  return spaceForayRefusal(s, planet, party) === null ? { planet, party } : null;
}

/**
 * No outpost worked, so no foray can leave (Story 10.2): with a charge, take
 * `simBalance.forayParty` workers (or as many as there are) off a role, food
 * roles last, and post them to the outpost a foray would favour. Two moves; none otherwise.
 */
export function forayStaffMoves(s: GameState): SimMove[] {
  if (!foraysOpen(s) || s.forays.out || s.forays.charges < 1) return [];
  if (s.mapTiles.some((_, i) => forayRefusal(s, i, 1) === null)) return [];
  // An outpost that could take workers once some are free (postRefusal would refuse for want of a free one).
  const home = territoryBalance.home;
  const tile = s.mapTiles.find((t) => t.claimed && !(t.x === home.x && t.y === home.y) && territoryBalance.yields[t.type] && outpostCapOf(s, t.type) > postedOn(t));
  if (!tile) return [];
  const from = DONORS.find((d) => roleCount(s, d) > 0);
  if (!from) return [];
  const n = Math.min(simBalance.forayParty, roleCount(s, from), outpostCapOf(s, tile.type) - postedOn(tile));
  return n > 0 ? [{ kind: 'stepRole', role: from, delta: -n }, { kind: 'postWorkers', x: tile.x, y: tile.y, delta: n }] : [];
}

/**
 * Raids (Story 6.6): the first nest a raid could take whose matchup favours
 * the army (`assessMatchup`, as Combat reads the enemy card). Never a fight
 * the read calls even or dangerous.
 */
export function raidMoves(s: GameState): SimMove[] {
  if (PHASE_ORDER.indexOf(s.phase as Phase) < PHASE_ORDER.indexOf(Phase.EXPANSION)) return [];
  const nests = raidableNests(s);
  for (const i of nests) {
    const e = nestEnemy(s, i);
    if (assessMatchup(s, scaleEnemy(getEnemyDef(e.type), e.level)) === 'favoured') return [{ kind: 'raidNest', x: i % 8, y: Math.floor(i / 8) }];
  }
  // Story 6.13: a nest to take but no winning army: train toward one (a soldier a look, as Combat does).
  const canTrain = freeWorkers(s) > 0 && s.resources.food >= soldierBalance.costFood && !isFoodCritical(s);
  return nests.length > 0 && canTrain ? trainOne(s) : [];
}

/**
 * A new room's job (Story 9.14): a room never assigned gets the Gallery while
 * crowding bites (its first job is free), and stays plain otherwise.
 */
function roomJobMoves(s: GameState): SimMove[] {
  if (s.roomJobs.fresh <= 0) return [];
  // Story 9.28: a full food store gets the new room as a Larder (its first job is free); else the Gallery while crowded.
  if (s.resources.food >= getFoodLimit(s) && roomJobRefusal(s, 'plain', 'larder') === null) return [{ kind: 'setRoomJob', from: 'plain', to: 'larder' }];
  if (!crowdingBites(s) || roomJobRefusal(s, 'plain', 'gallery') !== null) return [];
  return [{ kind: 'setRoomJob', from: 'plain', to: 'gallery' }];
}

/**
 * Story 11.6: a building paid in a stock the phase goal counts (Space's space
 * resources) waits until the player holds twice its price, so one check-in
 * never sinks the goal it is saving for (as the claim reserve, #98). Player
 * behaviour, not balance: every other suggestion goes through as it is.
 */
export function keepsGoalReserve(s: GameState, intent: ActionIntent): boolean {
  if (intent.action !== 'buyBuilding' || s.phase !== Phase.SPACE) return true;
  const goal = goalFor(s.phase);
  const counted = new Set((goal?.conditions ?? []).map((c) => c.id).filter((id) => id in s.resources));
  if (counted.size === 0) return true;
  const price = itemPrice(s, { kind: 'building', id: intent.id as BuildingType });
  const held = s.resources as unknown as Record<string, number>;
  return Object.entries(price).every(([k, v]) => !counted.has(k) || (held[k] ?? 0) >= simBalance.spaceGoalReserveTimes * (v ?? 0));
}

/** Every move but Combat's: the same for each player below, so they differ only in how they fight. */
function baseMoves(s: GameState, turn: PolicyTurn): SimMove[] {
  const moves: SimMove[] = [...layAutomation(s), ...roomJobMoves(s)];
  // Auto-dig (Story 9.5): bought as soon as it can be; from then on the diggers dig and the player stops pressing DIG.
  if (canBuyAutoDig(s)) moves.push({ kind: 'intent', intent: { action: 'buyAutoDig' } });
  if (wantsMandibles(s, turn)) moves.push({ kind: 'intent', intent: { action: 'buyMandibles' } });
  if (wantsReinforcement(s, turn)) moves.push({ kind: 'intent', intent: { action: 'reinforceRooms' } });
  moves.push(...raidMoves(s));
  moves.push(...expeditionMoves(s));
  moves.push(...spaceMoves(s));
  const claimAt = tileToClaim(s);
  if (claimAt) moves.push({ kind: 'claimTile', x: claimAt.x, y: claimAt.y });
  const larderFrom = wantsLarder(s, turn);
  if (larderFrom) moves.push({ kind: 'setRoomJob', from: larderFrom, to: 'larder' });
  else if (wantsGalleryFromLarder(s, turn)) moves.push({ kind: 'setRoomJob', from: 'larder', to: 'gallery' });
  // The player's presses FEED larvae into free rooms (Story 9.4), else go to DIG while the nest is short of room
  // (Story 9.2), else to LAY EGG while the goal needs workers.
  if (turn.taps > 0 && feedRefusal(s) === null) moves.push({ kind: 'feed', taps: Math.min(turn.taps, freeRooms(s)) });
  else if (turn.taps > 0 && needsRoom(s) && !s.dig.auto) moves.push({ kind: 'dig', presses: turn.taps });
  else if (turn.taps > 0 && needsWorkers(s)) moves.push({ kind: 'layEgg', taps: turn.taps });
  const next = getNextAction(s);
  if (next.kind === 'act' && keepsGoalReserve(s, next.intent)) moves.push({ kind: 'intent', intent: next.intent });
  const realloc = getReallocation(s);
  if (realloc) moves.push({ kind: 'moveWorkers', from: realloc.from, to: realloc.to, count: realloc.count });
  moves.push(...goalRoleMoves(s));
  // Forays (Story 10.2): a charge and none out sends one, to near space when the Space goal wants it (Story 10.4).
  const toSpace = spaceForayToSend(s);
  const foray = toSpace ? null : forayToSend(s);
  if (toSpace) moves.push({ kind: 'sendSpaceForay', ...toSpace });
  else if (foray) moves.push({ kind: 'sendForay', ...foray });
  else moves.push(...forayStaffMoves(s));
  // Outposts last (Story 6.3): the workers no other move wanted go out to the land.
  const postAt = outpostToPost(s);
  if (postAt) moves.push({ kind: 'postWorkers', ...postAt });
  return moves;
}

/**
 * The default player (Story 3.7, architecture N2): follow `getNextAction`
 * (which also taps CONTINUE once the goal has latched), rebalance roles with
 * WRKR's reallocation, and do the goal's verbs that are not purchases: lay
 * eggs while the goal still needs workers (tapping is the only egg source
 * before automation, in every phase: Story 3.11), put
 * a worker on a role a goal condition counts (GUARD), and train and fight in
 * Combat. It never prestiges and never answers a decision event (none fire
 * in the harness).
 */
export const defaultPolicy: PlayerPolicy = (s, turn) => [...baseMoves(s, turn), ...combatMoves(s)];

/** Whether TRAIN SOLDIER would be accepted now: a free worker per soldier, the food to start, and no starving (Story 4.4). */
function canTrainNow(s: GameState): boolean {
  return freeWorkers(s) >= combatBalance.army.workersPerSoldier
    && s.resources.food >= soldierBalance.costFood
    && !isStarving(s, new TerritorySystem().getBonuses(s));
}

/**
 * Combat for the max-army player (Story 4.4): train a soldier from every free
 * worker the colony can pay for, whatever the enemy and whatever the food,
 * training first. It fights too once the trained army is not outmatched, or
 * once nothing more can be trained and the last trainee has joined the army.
 * (Story 9.13: with no worker-count penalty a growing colony always has
 * another free worker, so "train until nothing is left" alone never fought.)
 */
function maxArmyCombatMoves(s: GameState): SimMove[] {
  if (s.phase !== Phase.COMBAT) return [];
  if (canTrainNow(s)) {
    const enemy = scaleEnemy(getEnemyDef(s.nextEnemy), s.battlesWon);
    const strong = s.combatSoldiers > 0 && assessMatchup(s, enemy) !== 'dangerous';
    return [{ kind: 'trainSoldier' }, ...(strong ? [{ kind: 'fight', enemyType: enemy.type } as const] : [])];
  }
  if (s.combatSoldiers > 0 && s.soldierPipeline.count === 0) return [{ kind: 'fight', enemyType: s.nextEnemy }];
  return [];
}

/**
 * The max-army player (Story 4.4, FR12): plays like the default player
 * everywhere but Combat, where it follows "train the maximum, then fight":
 * training comes before any other move, so every free worker it can pay for
 * becomes a soldier before WRKR's reallocation can give it a job.
 * The pacing report sets it against the default player from the same seed:
 * its bigger army eats the colony into food-critical moments the default
 * player never meets.
 */
export const maxArmyPolicy: PlayerPolicy = (s, turn) => [...maxArmyCombatMoves(s), ...baseMoves(s, turn), ...(s.phase === Phase.COMBAT ? digWhenFed(s) : [])];

/**
 * The order the prestige player buys Legacy upgrades in (Story 7.10): the
 * production bonuses first (they speed every phase), then the head start, then
 * the offline ones; the limit nodes (Story 10.5) before all of them. It buys the first it can pay for, one a look.
 */
const LEGACY_ORDER: readonly PrestigeUpgradeId[] = [
  // Story 10.5: the limits that held a second run back come first (production is already far ahead of them).
  'old_tunnels',
  'old_borders',
  'deep_stores',
  'star_charts',
  'food_bonus',
  'worker_efficiency_bonus',
  'hatching_bonus',
  'egg_laying_bonus',
  'soldier_training_bonus',
  'starting_resources',
  'auto_egg_laying',
  'phase_skip',
  'temporal_resonance',
  'chrono_synchronization',
  'long_dormancy',
];

/** The Legacy upgrade the prestige player buys now, or null (Story 7.10). */
export function legacyToBuy(s: GameState): PrestigeUpgradeId | null {
  return LEGACY_ORDER.find((id) => canPurchasePrestigeUpgrade(s, id)) ?? null;
}

/**
 * The prestige player (Story 7.10, FR52): plays like the default player, but
 * once a run reaches Transcendence it prestiges (`runs` runs in all), and it
 * spends its Legacy Points on the tree whenever it can, through the same
 * actions a player uses.
 */
export function prestigePolicy(runs = 2): PlayerPolicy {
  return (s, turn) => {
    const legacy = legacyToBuy(s);
    if (legacy) return [{ kind: 'buyPrestigeUpgrade', id: legacy }];
    if (s.phase === Phase.TRANSCENDENCE && s.prestige.count < runs - 1) return [{ kind: 'prestige' }];
    return defaultPolicy(s, turn);
  };
}
