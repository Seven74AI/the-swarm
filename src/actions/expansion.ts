import type { ActionDeps } from './context';
import { commit, current, refuse, type ActionResult } from './result';
import { MAX_ACTIVE_EXPEDITIONS, launchExpedition } from '../systems/ExpeditionSystem';
import { claim, claimRefusal, post, postRefusal } from '../systems/TerritorySystem';

/** Send scouts and warriors on an expedition: a running lifecycle in game-time ms. */
export function startExpedition(deps: ActionDeps, scouts: number, warriors: number, destination: string): ActionResult {
  const s = current(deps);
  if (s.expeditions.length >= MAX_ACTIVE_EXPEDITIONS) return refuse('slots_full');
  if (scouts < 0 || warriors < 0 || scouts + warriors === 0) return refuse('no_soldiers');
  if (s.soldiers.scouts < scouts || s.soldiers.warriors < warriors) return refuse('no_soldiers');
  const r = commit(deps, s, launchExpedition(s, scouts, warriors, destination));
  if (r.ok) deps.bus.emit('expedition_launch', { scouts, warriors, destination });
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
