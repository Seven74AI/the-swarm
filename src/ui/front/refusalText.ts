import type { RefusalReason } from '../../actions';

/** What the player reads when an action is refused (AR16: the UI shows the reason). Moved from `ui/panels/refusal.ts` (Story 7.3); FRONT copy, shown from Colony on. */
export const REFUSAL_TEXT: Record<RefusalReason, string> = {
  cannot_afford: "CAN'T AFFORD",
  no_free_workers: 'NO FREE WORKERS',
  none_assigned: 'NONE ASSIGNED',
  at_capacity: 'AT CAPACITY',
  slots_full: 'ALL SLOTS IN USE',
  locked: 'LOCKED',
  max_level: 'MAX LEVEL',
  already_owned: 'ALREADY OWNED',
  already_running: 'ALREADY RUNNING',
  not_running: 'NOT RUNNING',
  too_few_researchers: 'TOO FEW RESEARCHERS',
  no_soldiers: 'NO SOLDIERS',
  not_ready: 'NOT READY YET',
  not_adjacent: 'NOT NEXT TO YOUR TERRITORY',
  hidden: 'NOT REVEALED YET',
  unknown_id: 'UNKNOWN',
  unavailable: 'NOT AVAILABLE',
  starving: 'THE COLONY IS STARVING',
};

/** A refusal as a button's reason (lower case, like every other `disabled` reason), or false when there is none. */
export const refusalReason = (r: string | null): string | false => (r ? (REFUSAL_TEXT[r as RefusalReason] ?? r).toLowerCase() : false);
