import { surveyDepth } from './ExpeditionSystem';
import { hasPurchased } from './PrestigeBonusSystem';
import { legacyLimitBalance } from '../data/balance/prestigeBonuses';
import { TileType, type GameState, type Tile } from '../state/GameState';
import { territoryBalance } from '../data/balance/territory';
import type { RefusalReason } from '../actions/result';
import { getEffects } from './BuildingSystem';

const GRID = 8;

/** Territory income a second, for the whole colony (Story 6.3: no longer per worker). */
export interface TerritoryBonuses {
  food: number;
  stone: number;
  nectar: number;
  wood: number;
}

/** No territory income: no worker is posted (Story 6.3). */
const NO_BONUSES: TerritoryBonuses = Object.freeze({ food: 0, stone: 0, nectar: 0, wood: 0 });

/** The tiles claimed: `territory.ownedTiles` is this count, never kept on its own (Story 6.2). */
export function claimedCount(s: GameState): number {
  return s.mapTiles.filter((t) => t.claimed).length;
}

/** The tiles around (x, y), 8-directional, inside the map. */
function neighbours(x: number, y: number): number[] {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < GRID && ny >= 0 && ny < GRID) out.push(ny * GRID + nx);
    }
  }
  return out;
}

/**
 * The map with `index` claimed and its neighbours revealed. With `depthOf`
 * (a tile's survey depth, Story 11.6), a neighbour deeper than
 * `survey.claimRevealsUpTo` gains one survey point instead, and comes out of
 * the fog only once its points reach its depth. Home's first ring (`settleHome`)
 * passes none, so it is all revealed.
 */
export function claimAt(tiles: readonly Tile[], index: number, depthOf?: (i: number) => number): Tile[] {
  const next = [...tiles];
  next[index] = { ...next[index], claimed: true, discovered: true };
  for (const n of neighbours(next[index].x, next[index].y)) {
    if (next[n].discovered) continue;
    const depth = depthOf ? depthOf(n) : 0;
    if (!depthOf || depth <= territoryBalance.survey.claimRevealsUpTo) next[n] = { ...next[n], discovered: true };
    else {
      const points = Math.min(depth, (next[n].surveyed ?? 0) + 1);
      next[n] = points >= depth ? { ...next[n], surveyed: points, discovered: true } : { ...next[n], surveyed: points };
    }
  }
  return next;
}

/**
 * Expansion's starting ground (Story 6.2): once the map is drawn, a colony in
 * Expansion or later with no claimed tile gets its home tile claimed (bare
 * ground if the draw put a nest there) and its neighbours revealed. Runs from
 * the tick, so a save loaded at any point gets it once. Unchanged otherwise.
 */
export function settleHome(s: GameState, inExpansion: boolean): GameState {
  if (!inExpansion || s.mapTiles.length !== GRID * GRID || s.mapTiles.some((t) => t.claimed)) return s;
  if (s.mapTiles.every((t) => t.type === TileType.EMPTY && !t.discovered)) return s;
  const index = territoryBalance.home.y * GRID + territoryBalance.home.x;
  const home = s.mapTiles[index];
  const tiles = claimAt(home.type === TileType.ENEMY_NEST ? s.mapTiles.map((t, i) => (i === index ? { ...t, type: TileType.EMPTY } : t)) : s.mapTiles, index);
  return { ...s, mapTiles: tiles, territory: { ...s.territory, ownedTiles: 1 } };
}

/** What the next claim costs: it rises with the tiles owned (Story 6.2). */
export function getClaimCost(s: GameState): { readonly food: number; readonly wood: number } {
  const owned = Math.max(1, claimedCount(s));
  // Old Borders (Story 10.5): the land gets dearer more slowly (never below no growth at all).
  const growth = hasPurchased(s, 'old_borders') ? Math.max(1, territoryBalance.claim.growth - legacyLimitBalance.claimGrowthCut) : territoryBalance.claim.growth;
  const k = growth ** (owned - 1);
  return { food: Math.floor(territoryBalance.claim.food * k), wood: Math.floor(territoryBalance.claim.wood * k) };
}

export type ClaimRefusal = Extract<RefusalReason, 'locked' | 'hidden' | 'already_owned' | 'not_adjacent' | 'cannot_afford'>;

/** Why (x, y) can't be claimed now, or null. */
export function claimRefusal(s: GameState, x: number, y: number): ClaimRefusal | null {
  if (x < 0 || x >= GRID || y < 0 || y >= GRID) return 'locked';
  const tile = s.mapTiles[y * GRID + x];
  if (!tile) return 'locked';
  if (!tile.discovered) return 'hidden';
  if (tile.claimed) return 'already_owned';
  // An enemy nest is taken by a raid (Story 6.6), never claimed.
  if (tile.type === TileType.ENEMY_NEST) return 'locked';
  if (!neighbours(x, y).some((n) => s.mapTiles[n].claimed)) return 'not_adjacent';
  const cost = getClaimCost(s);
  if (s.resources.food < cost.food || s.resources.wood < cost.wood) return 'cannot_afford';
  return null;
}

/** Claim (x, y): the price paid, the tile claimed, its neighbours revealed. One spread write; unchanged when refused. */
export function claim(s: GameState, x: number, y: number): GameState {
  if (claimRefusal(s, x, y) !== null) return s;
  const cost = getClaimCost(s);
  const tiles = claimAt(s.mapTiles, y * GRID + x, (i) => surveyDepth(s, i));
  return {
    ...s,
    mapTiles: tiles,
    resources: { ...s.resources, food: s.resources.food - cost.food, wood: s.resources.wood - cost.wood },
    territory: { ...s.territory, ownedTiles: tiles.filter((t) => t.claimed).length },
  };
}

/** The tiles a claim could take now: revealed, unclaimed, not a nest, next to the land (whatever the price). */
export function frontier(s: GameState): Tile[] {
  return s.mapTiles.filter((t) => t.discovered && !t.claimed && t.type !== TileType.ENEMY_NEST && neighbours(t.x, t.y).some((n) => s.mapTiles[n].claimed));
}

/**
 * The most workers a tile's outpost holds: a taken enemy nest holds more than
 * any plain tile (Story 6.6), and each Waystation level adds to every one
 * (Story 6.7).
 */
export function outpostCapOf(s: GameState, type: TileType): number {
  const base = type === TileType.ENEMY_NEST ? territoryBalance.nestOutpostCap : territoryBalance.outpostCap;
  return base + (getEffects('waystation', s.buildings.waystation?.level ?? 0).outpostCapBonus ?? 0);
}

/** Workers posted to a tile (Story 6.3). */
export const postedOn = (t: Tile): number => t.posted ?? 0;

/** Every worker posted to an outpost (Story 6.3): out of the free pool, out of the nest. */
export function postedWorkers(s: GameState): number {
  let n = 0;
  for (const t of s.mapTiles) n += postedOn(t);
  // Story 10.2: a foray's party is off its outpost but still spoken for until it is home.
  return n + (s.forays?.out?.party ?? 0);
}

/** The outposts: workers posted, and the tiles that have any (WRKR's `OUTPOSTS <n> WORKERS ON <n> TILES`). */
export function outposts(s: GameState): { readonly workers: number; readonly tiles: number } {
  let workers = 0;
  let tiles = 0;
  for (const t of s.mapTiles) {
    const n = postedOn(t);
    if (n > 0) {
      workers += n;
      tiles += 1;
    }
  }
  return { workers, tiles };
}

/** Workers posted to meadows: they bring in food (the food block names them, starvation spares them). */
export function meadowWorkers(s: GameState): number {
  let n = 0;
  for (const t of s.mapTiles) if (territoryBalance.yields[t.type]?.resource === 'food') n += postedOn(t);
  return n;
}

export type PostRefusal = Extract<RefusalReason, 'locked' | 'unavailable' | 'no_free_workers' | 'at_capacity' | 'none_assigned'>;

/**
 * Why `delta` workers can't be posted to (x, y) now (negative: called back),
 * or null. Only a claimed tile other than home with something to bring in
 * takes an outpost; steps are whole; never past `outpostCap`.
 */
export function postRefusal(s: GameState, x: number, y: number, delta: number): PostRefusal | null {
  if (x < 0 || x >= GRID || y < 0 || y >= GRID) return 'locked';
  const tile = s.mapTiles[y * GRID + x];
  if (!tile || !tile.claimed) return 'locked';
  if (x === territoryBalance.home.x && y === territoryBalance.home.y) return 'locked';
  if (!territoryBalance.yields[tile.type]) return 'unavailable';
  if (!Number.isInteger(delta) || delta === 0) return 'unavailable';
  const on = postedOn(tile);
  if (delta < 0) return on < -delta ? 'none_assigned' : null;
  if (on + delta > outpostCapOf(s, tile.type)) return 'at_capacity';
  const free = s.resources.workers - rolesAndPosts(s);
  if (free < delta) return 'no_free_workers';
  return null;
}

/** Workers on a job role or at an outpost (ResourceSystem's assigned count; read here so this file needs no import of it). */
function rolesAndPosts(s: GameState): number {
  const a = s.workersAssigned;
  return a.gather + a.forage + a.tend + a.dig + a.guard + postedWorkers(s);
}

/** Post `delta` free workers to (x, y) (negative: back to the free pool). One spread write; unchanged when refused. */
export function post(s: GameState, x: number, y: number, delta: number): GameState {
  if (postRefusal(s, x, y, delta) !== null) return s;
  const index = y * GRID + x;
  const tiles = [...s.mapTiles];
  tiles[index] = { ...tiles[index], posted: postedOn(tiles[index]) + delta };
  return { ...s, mapTiles: tiles };
}

/** The outpost with the most workers, by map index (the first on a tie), or null when none has any. */
export function busiestOutpost(s: GameState): number | null {
  let best: number | null = null;
  s.mapTiles.forEach((t, i) => {
    if (postedOn(t) > 0 && (best === null || postedOn(t) > postedOn(s.mapTiles[best]))) best = i;
  });
  return best;
}

/** Story 6.8 (BORDER RAID.): the busiest outpost's workers come home free; unchanged when no outpost has any. */
export function recallBusiestOutpost(s: GameState): GameState {
  const i = busiestOutpost(s);
  if (i === null) return s;
  const tiles = [...s.mapTiles];
  tiles[i] = { ...tiles[i], posted: 0 };
  return { ...s, mapTiles: tiles };
}

/** Take `n` posted workers off the outposts, busiest first (they leave the colony with the caller's worker count). */
export function unpost(s: GameState, n: number): GameState {
  let left = Math.floor(n);
  let cur = s;
  while (left > 0) {
    const i = busiestOutpost(cur);
    if (i === null) break;
    const off = Math.min(left, postedOn(cur.mapTiles[i]));
    const tiles = [...cur.mapTiles];
    tiles[i] = { ...tiles[i], posted: postedOn(tiles[i]) - off };
    cur = { ...cur, mapTiles: tiles };
    left -= off;
  }
  return cur;
}

/**
 * TerritorySystem: territory income. Pure logic, no DOM. Claimed land brings
 * in nothing by itself (Story 6.2); each worker posted to an outpost brings in
 * its terrain's yield a second (Story 6.3).
 */
export class TerritorySystem {
  /** Check if two tiles are adjacent (8-directional: orthogonal + diagonal). */
  isAdjacent(x1: number, y1: number, x2: number, y2: number): boolean {
    if (x1 === x2 && y1 === y2) return false;
    return Math.abs(x1 - x2) <= 1 && Math.abs(y1 - y2) <= 1;
  }

  /** Territory income a second, for the whole colony (the shape `computeResourceRates` reads): the outposts' yields. */
  getBonuses(state: GameState): TerritoryBonuses {
    let food = 0;
    let wood = 0;
    let stone = 0;
    for (const t of state.mapTiles) {
      const n = postedOn(t);
      const y = n > 0 && t.claimed ? territoryBalance.yields[t.type] : undefined;
      if (!y) continue;
      const v = n * y.perWorkerPerSec;
      if (y.resource === 'food') food += v;
      else if (y.resource === 'wood') wood += v;
      else stone += v;
    }
    return food === 0 && wood === 0 && stone === 0 ? NO_BONUSES : { food, wood, stone, nectar: 0 };
  }
}
