import type { RefusalReason } from '../../actions/result';
import { formatFull } from '../../utils/format';

/**
 * What the player reads when an action is refused (Story 12.3, UX-DR55; AR16:
 * the UI shows the reason). One rule for every reason: sentence case, starting
 * with `needs`, `no` or `at`, and a shortfall names the resource and how much is
 * missing (`needs 60 more food`), never a bare "not enough". Replaces
 * `ui/front/refusalText.ts`. `ActionResult` is unchanged: the UI works out what
 * is missing from the price and the current stock, and passes it in.
 */
export interface RefusalContext {
  /** What is short, in whole units, by resource name (`food`, `void crystals`). */
  readonly missing?: readonly { readonly resource: string; readonly amount: number }[];
  /** What the refusal waits for, when the UI knows it (a research, a building). */
  readonly what?: string;
}

/** `needs 60 more food · 3 more wood`; `needs more resources` when nothing is named. */
export function needsMore(missing: RefusalContext['missing']): string {
  const parts = (missing ?? []).filter((m) => m.amount > 0).map((m) => `${formatFull(Math.ceil(m.amount))} more ${m.resource}`);
  return parts.length ? `needs ${parts.join(' · ')}` : 'needs more resources';
}

export const REFUSAL_COPY: Record<RefusalReason, (c: RefusalContext) => string> = {
  cannot_afford: (c) => needsMore(c.missing),
  no_free_workers: () => 'no free workers',
  none_assigned: () => 'no one assigned',
  at_capacity: () => 'at capacity',
  slots_full: () => 'no free slots',
  locked: (c) => (c.what ? `needs ${c.what} first` : 'needs an earlier step first'),
  max_level: () => 'at the top level',
  already_owned: () => 'no more to buy',
  already_running: () => 'at work already',
  not_running: () => 'no run to stop',
  too_few_researchers: (c) => (c.missing?.length ? needsMore(c.missing) : 'needs more researchers'),
  no_soldiers: () => 'no soldiers',
  not_ready: () => 'needs more time',
  not_adjacent: () => 'needs a tile next to yours',
  hidden: () => 'needs scouting first',
  unknown_id: () => 'no such thing',
  unavailable: () => 'no use right now',
  starving: () => 'no food: the colony is starving',
};

/** A refusal as a control's reason, or false when there is none. An unknown code reads as itself. */
export function refusalReason(r: string | null | undefined, c: RefusalContext = {}): string | false {
  if (!r) return false;
  const copy = REFUSAL_COPY[r as RefusalReason];
  return copy ? copy(c) : r;
}

/** Reasons the UI shows that no `ActionResult` carries (Story 12.3), by the same rule. */
export const UI_REASONS = {
  /** A building, upgrade or card at its last level (was `BUILT`, `MAX LEVEL`, `ALL LEVELS BUILT`). */
  atTopLevel: 'at the top level',
  /** Waiting for something earlier (was `NOT YET`). */
  needsFirst: (what: string) => `needs ${what} first`,
  /** Story 12.9: a prestige unlock bought only at the start of a run (after a prestige). */
  needsNewRun: 'needs a new run',
  /** FIGHT with no soldiers (was `train soldiers first`). */
  needsSoldiers: 'needs soldiers',
  /** FIGHT while a battle runs. */
  battleRunning: 'at a battle already',
  /** The converter before any step is researched (was `RESEARCH A STEP FIRST`). */
  needsStepResearched: 'needs a step researched first',
  /** Prestige before its requirements (was `requirements not met`). */
  needsRequirements: 'needs every requirement met',
  /** No readable backup (was `NO BACKUP CAN BE READ`). */
  noBackup: 'no backup can be read',
  /** Settings before the screen is wired (was `Settings are not available yet`). */
  noSettingsYet: 'no settings yet',
} as const;
