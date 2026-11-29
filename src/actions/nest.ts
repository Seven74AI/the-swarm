import { starveOrderRefusal } from '../systems/Starvation';
import type { StarveOrder } from '../data/content/starveOrders';
import type { ActionDeps } from './context';
import { commit, current, refuse, type ActionResult } from './result';
import { getAssignedWorkers, getUpgradeCost, upgradeRefusal, type WorkerRole } from '../systems/ResourceSystem';
import { freeWorkers, moveWorkers as move, roleCount, stepRole as step, type MoveSource } from '../systems/Workforce';
import type { RoleId } from '../data/content/roles';
import { recordManual } from '../systems/AutomationTargets';
import { buyAutoDig as buyAuto, buyMandibles as buyMandibleLevel, canBuyAutoDig, canBuyMandibles, clampRhythmStep, digPress, isAutoDigOpen, isMandiblesOpen } from '../systems/Dig';
import { mandibleBalance } from '../data/balance/mandibles';
import { reinforceBalance } from '../data/balance/reinforce';
import { buyReinforcement, canBuyReinforcement, isReinforceOpen } from '../systems/Reinforce';
import { feedBrood, feedRefusal } from '../systems/Brood';
import { chaseIntruder as chase, chaseRefusal } from '../systems/Intruders';
import type { SwarmEvents } from '../engine/events';
import { applyRoomJob, roomJobRefusal, type RoomSlot } from '../systems/RoomJobs';
import { Phase } from '../phases/phases';
import { findsBetween } from '../systems/Finds';

/** Lay eggs by hand. Always allowed. */
export function layEgg(deps: ActionDeps): ActionResult {
  const s = current(deps);
  // Each tap counts toward automating the laying (Story 4.10), in the same write.
  const r = commit(deps, s, recordManual(deps.resourceSystem.clickEgg(s), 'lay'));
  if (r.ok) deps.bus.emit('egg_clicked', {});
  return r;
}

/**
 * DIG (Story 9.2, FR55): one press adds a chunk to the current room (more with
 * every digger) and the stone for the dirt dug; a room whose cost is reached
 * opens. From Colony on.
 */
export function dig(deps: ActionDeps, opts: { readonly rhythmStep?: number } = {}): ActionResult {
  const s = current(deps);
  if (s.phase === Phase.EGG_LAYING) return refuse('locked');
  // The rhythm (Story 9.20) comes from the UI's session store; the system clamps it.
  const r = commit(deps, s, digPress(s, opts.rhythmStep ?? 0));
  if (r.ok) {
    deps.bus.emit('dig_pressed', { rhythm: clampRhythmStep(opts.rhythmStep ?? 0) });
    const rooms = current(deps).dig.roomsDug;
    if (rooms > s.dig.roomsDug) deps.bus.emit('room_opened', { roomsDug: rooms, byPress: true, finds: findsBetween(s, current(deps)) });
  }
  return r;
}

/**
 * FEED (Story 9.4, FR57): a tap on the brood from Colony on matures waiting
 * larvae into the free rooms, at no cost. Refused in Egg Laying, with a full
 * nest (`at_capacity`) or with no larvae (`unavailable`).
 */
export function feed(deps: ActionDeps): ActionResult {
  const s = current(deps);
  const why = feedRefusal(s);
  if (why) return refuse(why);
  return commit(deps, s, feedBrood(s));
}

/**
 * Chase the intruder (Story 11.5, #436): one tap cuts its stay; the tap that
 * ends it drives it out for a small seeded reward. Refused with no intruder
 * (`unavailable`) or while the last tap's cooldown runs (`not_ready`). Its
 * events go out after the write, so they arrive after the state they describe.
 */
export function chaseIntruder(deps: ActionDeps): ActionResult {
  const s = current(deps);
  const why = chaseRefusal(s);
  if (why) return refuse(why);
  const sent: { name: keyof SwarmEvents; payload: unknown }[] = [];
  const next = chase(s, { emit: (name, payload) => void sent.push({ name, payload }) }).state;
  const r = commit(deps, s, next);
  if (r.ok) for (const e of sent) deps.bus.emit(e.name, e.payload as never);
  return r;
}

/**
 * Change one room's job (Story 9.14, FR59): `from` a job or plain, `to` a job
 * or plain. A never-assigned room's first job is free; any other change costs
 * stone. Refused in Egg Laying, with no such room, without the stone, or when
 * the room taken away would leave workers over capacity.
 */
export function setRoomJob(deps: ActionDeps, from: RoomSlot, to: RoomSlot): ActionResult {
  const s = current(deps);
  const why = roomJobRefusal(s, from, to);
  if (why) return refuse(why);
  return commit(deps, s, applyRoomJob(s, from, to));
}

/** Buy auto-dig (Story 9.5, FR58): stone only; the diggers then press DIG on their own. */
export function buyAutoDig(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if (!isAutoDigOpen(s)) return refuse(s.dig.auto ? 'already_owned' : 'locked');
  if (!canBuyAutoDig(s)) return refuse('cannot_afford');
  return commit(deps, s, buyAuto(s));
}

/**
 * Buy a level of sharper mandibles (Story 9.19, FR67): stone only; each of the
 * player's own DIG presses then digs more. Refused before it is offered, at the
 * last level (`max_level`) or without the stone.
 */
export function buyMandibles(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if ((s.dig.mandibles ?? 0) >= mandibleBalance.maxLevel) return refuse('max_level');
  if (!isMandiblesOpen(s)) return refuse('locked');
  if (!canBuyMandibles(s)) return refuse('cannot_afford');
  return commit(deps, s, buyMandibleLevel(s));
}

/**
 * Reinforce the rooms a level (Story 9.21, FR67): stone only; the dug rooms
 * then hold more before they crowd (capacity unchanged). Refused before the
 * nest has been crowded this run (`locked`), at the last level (`max_level`)
 * or without the stone.
 */
export function reinforceRooms(deps: ActionDeps): ActionResult {
  const s = current(deps);
  if ((s.dig.reinforced ?? 0) >= reinforceBalance.maxLevel) return refuse('max_level');
  if (!isReinforceOpen(s)) return refuse('locked');
  if (!canBuyReinforcement(s)) return refuse('cannot_afford');
  return commit(deps, s, buyReinforcement(s));
}

/**
 * Set who starves first (Story 9.24, FR69): from the mess hall, one of
 * `STARVE_ORDERS`. Refused before the mess hall is built (`locked`) or for the
 * order already set (`unavailable`).
 */
export function setStarveOrder(deps: ActionDeps, order: StarveOrder): ActionResult {
  const s = current(deps);
  const why = starveOrderRefusal(s, order);
  if (why) return refuse(why);
  return commit(deps, s, { ...s, starvation: { ...s.starvation, order } });
}

/**
 * The resource sheet closed (Story 9.10): its rows no longer read `NEW` this
 * run. One write, only when something new was seen; `null` (an older save)
 * becomes the list.
 */
export function markResourcesSeen(deps: ActionDeps, ids: readonly string[]): ActionResult {
  const s = current(deps);
  const seen = s.seenResources ?? [];
  const added = [...new Set(ids)].filter((id) => !seen.includes(id));
  if (added.length === 0 && s.seenResources !== null) return refuse('unavailable');
  return commit(deps, s, { ...s, seenResources: [...seen, ...added] });
}

/** Put one free worker on a job. */
export function assignWorker(deps: ActionDeps, role: WorkerRole): ActionResult {
  const s = current(deps);
  if (getAssignedWorkers(s) >= s.resources.workers) return refuse('no_free_workers');
  return commit(deps, s, deps.resourceSystem.assignWorker(s, role));
}

/** Take one worker off a job. */
export function unassignWorker(deps: ActionDeps, role: WorkerRole): ActionResult {
  const s = current(deps);
  if (s.workersAssigned[role] <= 0) return refuse('none_assigned');
  return commit(deps, s, deps.resourceSystem.unassignWorker(s, role));
}

/**
 * Put `delta` free workers on a role, or take them off (negative), in one
 * write (Story 1.23: a WRKR stepper press of ×1, ×10 or ×MAX). Research is
 * the researcher pool.
 */
export function stepRole(deps: ActionDeps, role: RoleId, delta: number): ActionResult {
  const s = current(deps);
  if (delta > 0 && freeWorkers(s) < delta) return refuse('no_free_workers');
  if (delta < 0 && roleCount(s, role) < -delta) return refuse('none_assigned');
  const r = commit(deps, s, step(s, role, delta));
  if (r.ok && role !== 'research') deps.bus.emit('workers_assigned', { role, assigned: current(deps).workersAssigned });
  return r;
}

/** Move whole workers from a role (or the free pool) to another role in one write (WRKR's `> MOVE 4 TO GATHER`). */
export function moveWorkers(deps: ActionDeps, from: MoveSource, to: RoleId, count: number): ActionResult {
  const s = current(deps);
  if (from === 'free' && freeWorkers(s) < count) return refuse('no_free_workers');
  if (from !== 'free' && roleCount(s, from) < count) return refuse('none_assigned');
  const r = commit(deps, s, move(s, from, to, count));
  if (r.ok && to !== 'research') deps.bus.emit('workers_assigned', { role: to, assigned: current(deps).workersAssigned });
  return r;
}

/** Buy one level of a food upgrade (Click Power, or an egg-chamber upgrade in Phase 1: Story 4.6). */
export function buyUpgrade(deps: ActionDeps, upgradeId: string): ActionResult {
  const s = current(deps);
  const closed = upgradeRefusal(s, upgradeId);
  if (closed) return refuse(closed);
  const cost = getUpgradeCost(upgradeId, s.upgrades[upgradeId] ?? 0);
  if (cost === null) return refuse('unknown_id');
  if (s.resources.food < cost) return refuse('cannot_afford');
  return commit(deps, s, deps.resourceSystem.buyUpgrade(s, upgradeId));
}
