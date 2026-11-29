import { hasPurchased } from './PrestigeBonusSystem';
import { legacyLimitBalance } from '../data/balance/prestigeBonuses';
import type { Foray, GameState } from '../state/GameState';
import { forayBalance as F } from '../data/balance/forays';
import { territoryBalance } from '../data/balance/territory';
import { MS_PER_SEC } from '../data/constants';
import { PHASE_ORDER, Phase } from '../phases/phases';
import type { RefusalReason } from '../actions/result';
import { STREAM_KEYS, hashString, keyedStream, type RngStream } from '../utils/rng';
import { clamp } from '../utils/math';
import { busiestOutpost, outpostCapOf, postedOn } from './TerritorySystem';
import { PLANETS } from '../data/planets';
import { spaceBalance } from '../data/balance/space';
import { getAssignedWorkers } from './ResourceSystem';
import { capFood, getFoodLimit } from './FoodLimit';
import type { LootResource } from './ExpeditionSystem';

/**
 * Forays (Story 10.2, decisions #95–#97, ADR 0053): short trips from the
 * land. The pool refills on its own clock in state, so any step length gives
 * the same charges; one foray is out at a time; its return draws from a stream
 * keyed by its id, so it comes back the same whatever the step length. Pure.
 */

/** Whether the pool runs: from Expansion on. */
export function foraysOpen(s: GameState): boolean {
  return PHASE_ORDER.indexOf(s.phase as Phase) >= PHASE_ORDER.indexOf(Phase.EXPANSION);
}

/**
 * Refill the pool for `ms` of elapsed time: a charge per `refillMs`, up to the
 * cap. A full pool keeps its clock at zero, so the first charge after a spend
 * takes a whole interval. One spread write; unchanged when nothing moves.
 */
export function refillForays(s: GameState, ms: number): GameState {
  if (!foraysOpen(s) || ms <= 0) return s;
  const pool = s.forays;
  if (pool.charges >= F.maxCharges) return pool.refillMs === 0 ? s : { ...s, forays: { ...pool, refillMs: 0 } };
  const total = pool.refillMs + Math.floor(ms);
  const gained = Math.floor(total / F.refillMs);
  const charges = Math.min(F.maxCharges, pool.charges + gained);
  const refillMs = charges >= F.maxCharges ? 0 : total - gained * F.refillMs;
  return { ...s, forays: { ...pool, charges, refillMs } };
}

/** The chance a party of `party` comes back short: grows with the party, within the ceiling. */
export function forayRisk(party: number): number {
  return clamp(F.riskBase + F.riskPerMember * Math.max(0, party), 0, F.riskCeiling);
}

/** What a full return of `party` from the tile at `index` brings: whole units of the tile's resource (0 for bare ground). */
export function forayLoot(s: GameState, index: number, party: number): number {
  const tile = s.mapTiles[index];
  const y = tile ? territoryBalance.yields[tile.type] : undefined;
  return y ? Math.floor(F.lootSecondsOfYield * y.perWorkerPerSec * Math.max(0, party)) : 0;
}

/** The resource the tile at `index` brings, or null (bare ground). */
export function forayResource(s: GameState, index: number): LootResource | null {
  const tile = s.mapTiles[index];
  return tile ? (territoryBalance.yields[tile.type]?.resource ?? null) : null;
}

export type ForayRefusal = Extract<RefusalReason, 'not_ready' | 'already_running' | 'locked' | 'none_assigned' | 'unavailable'>;

/** Why a party of `party` can't leave the tile at `index` now, or null. */
export function forayRefusal(s: GameState, index: number, party: number): ForayRefusal | null {
  if (!foraysOpen(s)) return 'locked';
  if (!Number.isInteger(index) || index < 0 || index >= s.mapTiles.length || !s.mapTiles[index].claimed) return 'locked';
  if (!Number.isInteger(party)) return 'unavailable';
  if (s.forays.out) return 'already_running';
  if (s.forays.charges < 1) return 'not_ready';
  if (party < 1 || party > postedOn(s.mapTiles[index]) || forayResource(s, index) === null) return 'none_assigned';
  return null;
}

/** Send `party` workers from the tile at `index`: a charge spent, the party off its outpost, the trip started. Unchanged when refused. */
export function sendForay(s: GameState, index: number, party: number): GameState {
  if (forayRefusal(s, index, party) !== null) return s;
  const tiles = [...s.mapTiles];
  tiles[index] = { ...tiles[index], posted: postedOn(tiles[index]) - party };
  const out: Foray = { id: `foray_${s.nextIds.foray}`, target: index, party, remainingMs: F.tripMs, durationMs: F.tripMs };
  return {
    ...s,
    mapTiles: tiles,
    forays: { ...s.forays, charges: s.forays.charges - 1, out },
    nextIds: { ...s.nextIds, foray: s.nextIds.foray + 1 },
  };
}

/** Story 10.4: near space opens with the ship, from Space on. */
export function spaceForaysOpen(s: GameState): boolean {
  return PHASE_ORDER.indexOf(s.phase as Phase) >= PHASE_ORDER.indexOf(Phase.SPACE) && s.spaceship.level > 0;
}

const SPACE_RESOURCES: readonly LootResource[] = ['voidCrystals', 'antimatter', 'darkMatter'];

/** The space resource a foray to `planet` brings (its loot's first space resource), or null for an unknown planet. */
export function spaceForayResource(planet: string): LootResource | null {
  const def = PLANETS.find((p) => p.name === planet);
  if (!def) return null;
  const loot = spaceBalance.loot[def.type] as Readonly<Record<string, number>>;
  return SPACE_RESOURCES.find((r) => (loot[r] ?? 0) > 0) ?? null;
}

/**
 * What a full return of a crew of `party` from `planet` brings on a ship of
 * `shipLevel`: whole units of its space resource, at least one for any crew
 * (a better ship brings more, as explorations do).
 */
export function spaceForayLoot(planet: string, party: number, shipLevel = 1, multiplier = 1): number {
  if (!spaceForayResource(planet) || party < 1) return 0;
  return Math.max(1, Math.floor(F.spaceLootPerMember * party * Math.max(1, shipLevel) * Math.max(1, multiplier)));
}

/** Star Charts (Story 10.5): the Legacy multiplier on space loot, 1 without it. */
export function spaceLootMultiplier(s: GameState): number {
  return hasPurchased(s, 'star_charts') ? 1 + legacyLimitBalance.spaceLootShare : 1;
}

export type SpaceForayRefusal = Extract<RefusalReason, 'not_ready' | 'already_running' | 'locked' | 'none_assigned' | 'unavailable' | 'unknown_id'>;

/** Why a crew of `party` can't go to `planet` now, or null: the ship, the pool, and the busiest outpost's workers. */
export function spaceForayRefusal(s: GameState, planet: string, party: number): SpaceForayRefusal | null {
  if (!spaceForaysOpen(s)) return 'locked';
  if (spaceForayResource(planet) === null) return 'unknown_id';
  if (!Number.isInteger(party)) return 'unavailable';
  if (s.forays.out) return 'already_running';
  if (s.forays.charges < 1) return 'not_ready';
  const from = busiestOutpost(s);
  if (party < 1 || from === null || party > postedOn(s.mapTiles[from])) return 'none_assigned';
  return null;
}

/** Send a crew of `party` from the busiest outpost to `planet` (Story 10.4): the same pool, one foray out. Unchanged when refused. */
export function sendSpaceForay(s: GameState, planet: string, party: number): GameState {
  if (spaceForayRefusal(s, planet, party) !== null) return s;
  const index = busiestOutpost(s)!;
  const tiles = [...s.mapTiles];
  tiles[index] = { ...tiles[index], posted: postedOn(tiles[index]) - party };
  const out: Foray = { id: `foray_${s.nextIds.foray}`, target: index, party, planet, remainingMs: F.spaceTripMs, durationMs: F.spaceTripMs };
  return {
    ...s,
    mapTiles: tiles,
    forays: { ...s.forays, charges: s.forays.charges - 1, out },
    nextIds: { ...s.nextIds, foray: s.nextIds.foray + 1 },
  };
}

/** What a foray brings back. Whole amounts only. */
export interface ForayOutcome {
  readonly result: 'success' | 'partial';
  /** Members lost on the trip. */
  readonly lost: number;
  readonly loot: Readonly<Partial<Record<LootResource, number>>>;
}

/** A foray's rolls (Story 3.1): fixed by the seed, the run and the foray's id. */
export function forayRolls(s: GameState, foray: Foray): RngStream {
  return keyedStream(s.seed, s.prestige.count, STREAM_KEYS.foray, hashString(foray.id));
}

/** The outcome from its rolls: under its risk, part of the party is lost and part of the loot comes back. */
export function forayOutcome(s: GameState, foray: Foray, rng: RngStream = forayRolls(s, foray)): ForayOutcome {
  const short = rng.float() < forayRisk(foray.party);
  const lost = short ? Math.min(foray.party, Math.max(1, Math.ceil(foray.party * F.lossShare))) : 0;
  // Story 10.4: a foray to near space brings its planet's space resource; else the tile's own.
  const full = foray.planet ? spaceForayLoot(foray.planet, foray.party, s.spaceship.level, spaceLootMultiplier(s)) : forayLoot(s, foray.target, foray.party);
  const amount = Math.floor(short ? full * F.partialLoot : full);
  const resource = foray.planet ? spaceForayResource(foray.planet) : forayResource(s, foray.target);
  return { result: short ? 'partial' : 'success', lost, loot: resource && amount > 0 ? { [resource]: amount } : {} };
}

/** Apply a foray's outcome: the survivors back on their outpost, the lost ones gone, the loot added, the pool's trip cleared. */
export function applyForay(s: GameState, foray: Foray, o: ForayOutcome): GameState {
  if (s.forays.out?.id !== foray.id) return s;
  const r = { ...s.resources };
  let lostAtLimit = 0;
  for (const [k, v] of Object.entries(o.loot) as [LootResource, number][]) {
    if (k === 'food') {
      // Food goes through the store's limit like every other income (Story 9.15).
      const capped = capFood(r.food, r.food + v, getFoodLimit(s));
      r.food = capped.food;
      lostAtLimit += capped.lost;
    } else r[k] = r[k] + v;
  }
  r.workers = Math.max(0, r.workers - o.lost);
  const tiles = [...s.mapTiles];
  const t = tiles[foray.target];
  // Survivors go back to their outpost while the colony still holds it, never past its cap or past the workers
  // there are (losses elsewhere during the trip); the rest come home free.
  const cleared = { ...s, resources: r, forays: { ...s.forays, out: null } };
  if (t && t.claimed) {
    const room = Math.max(0, outpostCapOf(s, t.type) - postedOn(t));
    const spare = Math.max(0, r.workers - getAssignedWorkers(cleared));
    tiles[foray.target] = { ...t, posted: postedOn(t) + Math.min(foray.party - o.lost, room, spare) };
  }
  return { ...cleared, mapTiles: tiles, foodLostAtLimit: s.foodLostAtLimit + lostAtLimit };
}

/** Resolve the foray out: its outcome, applied. */
export function resolveForay(s: GameState, foray: Foray, rng: RngStream = forayRolls(s, foray)): GameState {
  return applyForay(s, foray, forayOutcome(s, foray, rng));
}

/** A foray that came home in a step: where from, the party, and its outcome. */
export interface ForayReturn {
  readonly target: number;
  /** Story 10.4: the planet, for a foray to near space. */
  readonly planet?: string;
  readonly party: number;
  readonly outcome: ForayOutcome;
}

/**
 * One step of `dtSec`: refill the pool, count the trip down, and resolve it
 * once it is back. The same result for one long step as for many short ones.
 */
export function tickForays(s: GameState, dtSec: number): { readonly state: GameState; readonly returned: ForayReturn | null } {
  const dtMs = Math.round(dtSec * MS_PER_SEC);
  let next = refillForays(s, dtMs);
  const out = next.forays.out;
  if (!out) return { state: next, returned: null };
  const remainingMs = out.remainingMs - dtMs;
  if (remainingMs > 0) return { state: { ...next, forays: { ...next.forays, out: { ...out, remainingMs } } }, returned: null };
  const outcome = forayOutcome(next, out);
  next = applyForay(next, out, outcome);
  return { state: next, returned: { target: out.target, ...(out.planet ? { planet: out.planet } : {}), party: out.party, outcome } };
}
