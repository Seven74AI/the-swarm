import type { GameState } from '../state/GameState';
import { TIP_IDS, type TipId } from '../data/content/tips';
import { Phase } from '../phases/phases';
import { totalFinds } from './Finds';
import { freeRooms } from './Brood';
import { crowdingBites } from './Crowding';
import { getFoodLimit } from './FoodLimit';
import { netFoodPerSec } from './Workforce';
import { isAutoDigOpen } from './Dig';
import { ROOM_JOB_IDS } from './RoomJobs';

/**
 * First-time lines (Story 9.25, FR70): each tip's condition is a condition of
 * the state, so a reload finds the same tips due. Pure.
 */
const fromColony = (s: GameState): boolean => s.phase !== Phase.EGG_LAYING;

export const TIP_CONDITIONS: Readonly<Record<TipId, (s: GameState) => boolean>> = {
  first_room: (s) => s.dig.roomsDug >= 1,
  first_find: (s) => totalFinds(s) > 0,
  nest_full: (s) => fromColony(s) && freeRooms(s) <= 0 && s.resources.larvae > 0,
  // Latched where the run already remembers it (crowded once, food lost at the limit), so a flicker can't lose the tip.
  crowded: (s) => fromColony(s) && (s.dig.crowdedThisRun === true || crowdingBites(s)),
  // As the sheet's verdict reads it (territory included): food in stock and falling.
  food_falling: (s) => fromColony(s) && s.resources.food > 0 && netFoodPerSec(s) < 0,
  food_at_limit: (s) => fromColony(s) && (s.foodLostAtLimit > 0 || (s.resources.food >= getFoodLimit(s) && netFoodPerSec(s) > 0)),
  first_starvation: (s) => s.starvation.starvedWorkers + s.starvation.starvedSoldiers > 0,
  first_intruder: (s) => s.intrusions.arrived > 0,
  first_room_job: (s) => ROOM_JOB_IDS.some((j) => (s.roomJobs.jobs[j] ?? 0) > 0),
  autodig_offered: (s) => isAutoDigOpen(s),
  first_battle_won: (s) => s.battlesWon > 0,
  first_battle_lost: (s) => s.battlesLost > 0,
};

/** The tips whose condition holds now and that this save has not been told yet, in table order. */
export function dueTips(s: GameState): TipId[] {
  const seen = s.lifetime?.tipsSeen ?? [];
  return TIP_IDS.filter((id) => !seen.includes(id) && TIP_CONDITIONS[id](s));
}
