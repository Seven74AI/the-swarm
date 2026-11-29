import type { IntruderKind, IntruderTarget } from '../content/intruders';

/**
 * Intruders (Story 9.23, FR68). One arrives at a time, only while the game is
 * open, at a foreground time drawn between `spawnMinMs` and `spawnMaxMs` after
 * the last one left (or the session began). It takes `ratePerSec` of its
 * target a second for at most `maxStayMs`. Every worker on Guard cuts its
 * stay and its rate by `perGuardPercent` %, down to `floorPercent` % (Pillar 4:
 * a setback that costs time, never the run). Read by `systems/Intruders.ts`;
 * tests import these.
 */
export const intruderBalance = {
  spawnMinMs: 300_000,
  spawnMaxMs: 600_000,
  maxStayMs: 60_000,
  perGuardPercent: 4,
  floorPercent: 20,
  /**
   * Story 11.5 (#436): a tap on the intruder cuts its stay by `chaseCutMs`
   * over the guard factor (more guards, a stronger chase), then waits
   * `chaseCooldownMs` for the next. Driving it out before its stay ends brings
   * between `chaseReward.min` and `chaseReward.max` food, from a keyed roll.
   */
  chaseCutMs: 15_000,
  chaseCooldownMs: 600,
  /** A fresh intruder always takes at least this many taps, however many guards (a cut never passes `maxStayMs / chaseMinTaps`). */
  chaseMinTaps: 2,
  chaseReward: { min: 40, max: 120 },
  kinds: {
    beetle: { target: 'food', ratePerSec: 2 },
    centipede: { target: 'larvae', ratePerSec: 0.1 },
    rival_scout: { target: 'dig', ratePerSec: 4 },
  } as Readonly<Record<IntruderKind, { readonly target: IntruderTarget; readonly ratePerSec: number }>>,
} as const;
