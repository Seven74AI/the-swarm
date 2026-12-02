/**
 * Hold-to-confirm timing and meter steps for `HoldToConfirm` (Story 1.13, UX-DR21).
 *
 * UI feel, not game balance. The hold duration itself is a player setting
 * (`confirmHoldMs`, Story 1.10) passed in from main; only its shape lives here.
 */

/**
 * Steps of the meter that fills over a hold (Story 12.9: a meter read as
 * `HOLD · n %`, replacing Story 1.13's 8-cell ring): one step a tenth.
 */
export const HOLD_STEPS = 10;

/** How long a first tap stays armed in two-tap mode. */
export const ARM_MS = 5000;

/** A draining meter empties at this many times the fill speed. */
export const DRAIN_SPEED = 2;

/** Whole steps filled after holding for `heldMs` of a `holdMs` hold. */
export function cellsFilled(heldMs: number, holdMs: number): number {
  if (holdMs <= 0) return HOLD_STEPS;
  return Math.min(HOLD_STEPS, Math.max(0, Math.floor((heldMs * HOLD_STEPS) / holdMs)));
}

/** Whole ms into a `holdMs` hold at which step `n` (1-based) fills; step HOLD_STEPS fills at `holdMs`. */
export function cellTimeMs(n: number, holdMs: number): number {
  return Math.ceil((n * holdMs) / HOLD_STEPS);
}

/** Delay between two steps of a draining meter. */
export function drainStepMs(holdMs: number): number {
  return Math.max(1, Math.floor(holdMs / HOLD_STEPS / DRAIN_SPEED));
}
