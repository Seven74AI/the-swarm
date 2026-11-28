import type { GameState } from '../state/GameState';
import { findBalance } from '../data/balance/finds';
import { FIND_KINDS, type Find } from '../data/content/finds';
import { keyedStream, STREAM_KEYS } from '../utils/rng';
import { PERCENT } from '../data/constants';
import { capFood, getFoodLimit } from './FoodLimit';

/**
 * Finds (Story 9.22, FR68): what a room gives when it opens. Pure functions;
 * they never write the state given. `systems/Dig.ts` applies them inside
 * `addDigPoints`, one roll per room opened (never in a listener, AR18).
 */
export type { Find } from '../data/content/finds';

const WEIGHT_TOTAL = FIND_KINDS.reduce((a, k) => a + findBalance.kinds[k].weight, 0);

/** The find room `room` turns up in this run, or null: fixed by the seed, the prestige count and the room. */
export function rollFind(s: GameState, room: number): Find | null {
  const rng = keyedStream(STREAM_KEYS.find, s.seed, s.prestige.count, room);
  if (rng.float() * PERCENT >= findBalance.chancePercent) return null;
  let pick = rng.float() * WEIGHT_TOTAL;
  for (const kind of FIND_KINDS) {
    pick -= findBalance.kinds[kind].weight;
    if (pick < 0) return { kind, amount: findBalance.amount(kind, room), room };
  }
  const kind = FIND_KINDS[FIND_KINDS.length - 1];
  return { kind, amount: findBalance.amount(kind, room), room };
}

/** The finds of the rooms opened between two states of one run (`before.roomsDug` up to `after.roomsDug`). */
export function findsBetween(before: GameState, after: GameState): Find[] {
  const out: Find[] = [];
  // A food find into a store that ended the step full is told as lost (its line says so).
  const full = after.resources.food >= getFoodLimit(after);
  for (let room = before.dig.roomsDug; room < after.dig.roomsDug; room++) {
    const f = rollFind(after, room);
    if (f) out.push(full && findBalance.kinds[f.kind].resource === 'food' ? { ...f, lost: true } : f);
  }
  return out;
}

/** Every find of the run. */
export function totalFinds(s: GameState): number {
  return FIND_KINDS.reduce((a, k) => a + (s.finds?.counts[k] ?? 0), 0);
}

/**
 * Apply the finds of rooms `from` up to `to` (just opened) to `s`: each adds
 * its amount to its resource (food stops at the food limit, the rest counted
 * lost, Story 9.15), and the run counts it. One spread write.
 */
export function applyFinds(s: GameState, from: number, to: number): GameState {
  if (to <= from) return s;
  const counts = { ...s.finds.counts };
  const res = { ...s.resources };
  let lost = 0;
  let last = s.finds.last;
  const limit = getFoodLimit(s);
  for (let room = from; room < to; room++) {
    const f = rollFind(s, room);
    if (!f) continue;
    counts[f.kind] += 1;
    last = { kind: f.kind, room: f.room };
    const r = findBalance.kinds[f.kind].resource;
    if (r === 'food') {
      const capped = capFood(res.food, res.food + f.amount, limit);
      res.food = capped.food;
      lost += capped.lost;
    } else {
      res[r] += f.amount;
    }
  }
  if (last === s.finds.last) return s;
  return { ...s, resources: res, finds: { counts, last }, foodLostAtLimit: s.foodLostAtLimit + lost };
}
