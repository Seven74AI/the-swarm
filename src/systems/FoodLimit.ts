import type { GameState } from '../state/GameState';
import { foodLimitBalance } from '../data/balance/foodLimit';
import { roomJobBalance } from '../data/balance/roomJobs';
import { ROOM_JOB_IDS } from './RoomJobs';
import { getEffects } from './BuildingSystem';
import { claimedCount } from './TerritorySystem';
import { hasPurchased } from './PrestigeBonusSystem';
import { legacyLimitBalance } from '../data/balance/prestigeBonuses';

/**
 * The food store's limit (Story 9.15, FR62): the base, plus a share for every
 * room dug, plus each job's `foodLimit` (the Larder's) per room with it, plus the
 * Granary's share per tile owned (Story 6.7). It
 * never falls as rooms are dug; it falls only when a Larder takes another job
 * (the food above it is kept). Pure; whole food.
 */
export function getFoodLimit(s: GameState): number {
  let limit = foodLimitBalance.base + foodLimitBalance.perRoom * Math.max(0, s.dig.roomsDug);
  for (const id of ROOM_JOB_IDS) limit += roomJobBalance.jobs[id].foodLimit * Math.max(0, s.roomJobs.jobs[id] ?? 0);
  // The Granary (Story 6.7): more for every tile owned.
  limit += (getEffects('granary', s.buildings.granary?.level ?? 0).foodLimitPerTile ?? 0) * claimedCount(s);
  // Deep Stores (Story 10.5): a Legacy share on top.
  if (hasPurchased(s, 'deep_stores')) limit *= 1 + legacyLimitBalance.foodLimitShare;
  return Math.floor(limit);
}

/**
 * Food after a step that would take it from `before` to `after`, at `limit`:
 * income stops at the limit and the rest is lost; a store already over the
 * limit keeps its food (only new income is lost), and a falling store falls.
 */
export function capFood(before: number, after: number, limit: number): { readonly food: number; readonly lost: number } {
  if (after <= before || after <= limit) return { food: after, lost: 0 };
  const kept = Math.max(before, limit);
  return { food: kept, lost: after - kept };
}
