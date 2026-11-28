import type { ActionDeps } from './context';
import { commit, current, refuse, type ActionResult } from './result';
import { expeditionRefusal, launchExpedition } from '../systems/ExpeditionSystem';

const GRID = 8;
import { claim, claimRefusal, post, postRefusal } from '../systems/TerritorySystem';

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
  return commit(deps, s, claim(s, x, y));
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
