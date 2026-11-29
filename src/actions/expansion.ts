import type { ActionDeps } from './context';
import { commit, current, refuse, type ActionResult } from './result';
import { expeditionRefusal, launchExpedition } from '../systems/ExpeditionSystem';
import { forayRefusal, sendForay as send, sendSpaceForay as sendToSpace, spaceForayRefusal } from '../systems/Forays';

const GRID = 8;
import { claim, claimRefusal, post, postRefusal } from '../systems/TerritorySystem';
import { nestEnemy, raidRefusal, takeNest } from '../systems/Raids';
import type { BattleResult } from '../systems/BattleSystem';

/**
 * Send scouts and warriors to the tile at `tile` (Story 6.5, FR48): a hidden
 * or seen tile not yet claimed. Refusals: `locked` (off the map),
 * `already_owned`, `slots_full`, `no_soldiers`, `unavailable` (not whole).
 */
export function startExpedition(deps: ActionDeps, scouts: number, warriors: number, tile: { readonly x: number; readonly y: number }): ActionResult {
  const s = current(deps);
  const inMap = tile.x >= 0 && tile.x < GRID && tile.y >= 0 && tile.y < GRID;
  const index = inMap ? tile.y * GRID + tile.x : -1;
  const why = expeditionRefusal(s, index, scouts, warriors);
  if (why) return refuse(why);
  const next = launchExpedition(s, scouts, warriors, index);
  const r = commit(deps, s, next);
  if (r.ok) deps.bus.emit('expedition_launch', { scouts, warriors, destination: next.expeditions[next.expeditions.length - 1].destination, target: index });
  return r;
}

/** Claim a discovered map tile next to owned territory. */
/**
 * Claim the tile at (x, y) (Story 6.2, FR48): revealed, next to the land,
 * not an enemy nest, for its food and wood. Refusals explain themselves:
 * `hidden`, `already_owned`, `not_adjacent`, `cannot_afford`, `locked` (a nest
 * or off the map).
 */
export function claimTile(deps: ActionDeps, x: number, y: number): ActionResult {
  const s = current(deps);
  const why = claimRefusal(s, x, y);
  if (why) return refuse(why);
  const r = commit(deps, s, claim(s, x, y));
  if (r.ok) deps.bus.emit('tile_claimed', { x, y });
  return r;
}

/**
 * Post `delta` free workers to the outpost on `tile` (Story 6.3, FR48;
 * negative: call them back). Refusals: `locked` (home, unclaimed or off the
 * map), `unavailable` (bare ground, or a step that isn't whole),
 * `no_free_workers`, `at_capacity` (past `outpostCap`), `none_assigned`.
 */
export function postWorkers(deps: ActionDeps, tile: { readonly x: number; readonly y: number }, delta: number): ActionResult {
  const s = current(deps);
  const why = postRefusal(s, tile.x, tile.y, delta);
  if (why) return refuse(why);
  return commit(deps, s, post(s, tile.x, tile.y, delta));
}

/**
 * Raid the enemy nest at `tile` with the combat soldiers (Story 6.6, FR48): a
 * battle through the battle system against the nest's enemy, at its raid
 * level. Losses cost soldiers as in Combat; a won raid claims the tile with
 * its stores. Refusals: `locked` (off the map, or the rival queen's nest
 * while a nest next to it stands), `hidden`, `unavailable` (not a nest),
 * `already_owned`, `not_adjacent`, `no_soldiers`.
 */
export function raidNest(deps: ActionDeps, tile: { readonly x: number; readonly y: number }): ActionResult<BattleResult> {
  const s = current(deps);
  const inMap = tile.x >= 0 && tile.x < GRID && tile.y >= 0 && tile.y < GRID;
  const index = inMap ? tile.y * GRID + tile.x : -1;
  const why = raidRefusal(s, index);
  if (why) return refuse(why);
  const enemy = nestEnemy(s, index);
  deps.bus.emit('battle_engage', { enemyType: enemy.type });
  const { newState, result } = deps.battleSystem.resolveBattle(s, enemy.type, undefined, enemy.level);
  const r = commit(deps, s, result.victory ? takeNest(newState, index) : newState);
  if (r.ok) deps.bus.emit('nest_raided', { x: tile.x, y: tile.y, victory: result.victory });
  return r.ok ? { ok: true, value: result } : r;
}

/**
 * Send a foray of `party` workers from the outpost on `tile` (Story 10.2,
 * ADR 0053): a short trip that spends a charge. Refusals: `locked` (before
 * Expansion, off the map or unclaimed), `already_running` (one is out),
 * `not_ready` (no charge), `none_assigned` (not that many posted there, or
 * bare ground), `unavailable` (not whole).
 */
export function sendForay(deps: ActionDeps, tile: { readonly x: number; readonly y: number }, party: number): ActionResult {
  const s = current(deps);
  const inMap = tile.x >= 0 && tile.x < GRID && tile.y >= 0 && tile.y < GRID;
  const index = inMap ? tile.y * GRID + tile.x : -1;
  const why = forayRefusal(s, index, party);
  if (why) return refuse(why);
  const r = commit(deps, s, send(s, index, party));
  if (r.ok) deps.bus.emit('foray_launch', { target: index, party });
  return r;
}

/**
 * Send a crew of `party` to near space over `planet` (Story 10.4): the same
 * foray pool, the crew from the busiest outpost. Refusals: `locked` (before
 * Space or with no ship), `unknown_id` (no such planet), `already_running`,
 * `not_ready` (no charge), `none_assigned` (the busiest outpost has fewer), `unavailable`.
 */
export function sendSpaceForay(deps: ActionDeps, planet: string, party: number): ActionResult {
  const s = current(deps);
  const why = spaceForayRefusal(s, planet, party);
  if (why) return refuse(why);
  const next = sendToSpace(s, planet, party);
  const r = commit(deps, s, next);
  if (r.ok) deps.bus.emit('foray_launch', { target: next.forays.out!.target, party, planet });
  return r;
}
