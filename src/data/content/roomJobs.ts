import type { RoomJobId, RoomSlot } from '../../systems/RoomJobs';
import { needsMore } from './refusals';

export type { RoomJobId, RoomSlot };

/** A room job's copy (Story 9.14): its name, and what it does in a few words. */
export interface RoomJobCopy {
  readonly id: RoomJobId;
  readonly label: string;
  readonly hint: string;
}

/** The room jobs in the order the choice lists them. */
export const ROOM_JOBS: readonly RoomJobCopy[] = [
  { id: 'gallery', label: 'GALLERY', hint: 'HOLDS TWICE AS MANY ANTS' },
  { id: 'pantry', label: 'PANTRY', hint: 'HUNGER BITES SLOWER' },
  { id: 'larder', label: 'LARDER', hint: 'STORES MORE FOOD' },
];

/** A room with no job. */
export const PLAIN_ROOM = { label: 'PLAIN', hint: 'NO JOB' } as const;

/** Why a room's job can't change (Story 9.14): the refusals `setRoomJob` gives, in words. */
/** Story 12.3: by the reason rule (sentence case, starting with needs, no or at). */
export const ROOM_JOB_REFUSALS = {
  locked: 'needs the colony first',
  unavailable: 'no such room',
  cannot_afford: 'needs more stone',
  at_capacity: 'no room left for the workers',
} as const;
export type RoomJobRefusal = keyof typeof ROOM_JOB_REFUSALS;

/**
 * A room-job change's reason (Story 12.3): a stone shortfall names how much is
 * missing (`needs 40 more stone`); the other refusals read from the table.
 */
export function roomJobReason(c: { readonly stone: number; readonly refused: RoomJobRefusal | null }, stoneHeld: number): string | false {
  if (!c.refused) return false;
  if (c.refused === 'cannot_afford' && c.stone > stoneHeld) return needsMore([{ resource: 'stone', amount: c.stone - stoneHeld }]);
  return ROOM_JOB_REFUSALS[c.refused];
}
