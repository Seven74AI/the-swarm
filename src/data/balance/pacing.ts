import { Phase } from '../../phases/phases';
import { HOUR_MS } from '../constants';

const MIN_MS = 60_000;

/**
 * When a phase should be done in real time: within the first `within`
 * check-ins, or on a day from `fromDay` to `toDay` (day 1 = the first), and
 * then not in the first `afterCheckIns` check-ins (ending earlier is fast).
 */
export type FinishTarget =
  | { readonly kind: 'checkIns'; readonly within: number; readonly label: string }
  | { readonly kind: 'days'; readonly fromDay: number; readonly toDay: number; readonly afterCheckIns?: number; readonly label: string };

/**
 * The three first-week gates (Story 9.1, FR65, GDD *Success Metrics*). The
 * report marks each pass or fail; CI never asserts one on a real run.
 */
export interface FirstWeekGates {
  /** Gate 1: no stretch of play longer than `maxMs` without a payoff in the first `windowMs` of session 1. */
  readonly idleGap: { readonly windowMs: number; readonly maxMs: number };
  /** Gate 2: `phase` (Combat) ends on a day from `fromDay` to `toDay`. */
  readonly phaseEnd: { readonly phase: Phase; readonly fromDay: number; readonly toDay: number };
  /** Gate 3: check-ins starting after day `afterDay`: their median length in `medianMs`, and at least `decisionSharePercent` % offering a decision. */
  readonly postWeek: { readonly afterDay: number; readonly medianMs: { readonly min: number; readonly max: number }; readonly decisionSharePercent: number };
}

export interface PhaseTarget {
  readonly phase: Phase;
  readonly label: string;
  /** Active play the phase should take; null where the GDD has no target yet. */
  readonly activeMs: { readonly min: number; readonly max: number } | null;
  readonly finish: FinishTarget;
  /**
   * The phase's own check-ins after the first week (Story 6.1): their median
   * length, the share offering a decision, and none idle (no move landed).
   */
  readonly checkIns?: {
    readonly medianMs: { readonly min: number; readonly max: number };
    readonly decisionSharePercent: number;
    /** Story 10.1: the slowest tenth (p90) may last at most this long, so a check-in stops and a wall can't pass as a long one. */
    readonly p90MaxMs: number;
  };
}

export interface PacingTargets {
  readonly phases: readonly PhaseTarget[];
  readonly tapWindowMs: number;
  readonly tapShareFirstMinPercent: number;
  readonly tapShareAfterColonyMaxPercent: number;
  readonly idleCheckInMaxMs: number;
  readonly criticalMoments: { readonly phase: Phase; readonly min: number };
  /**
   * Combat's critical moments (Story 9.18), each with a lower and an upper
   * bound, so neither a missing moment nor a wall passes: at least
   * `foodCritical.min` food-critical check-ins and at most
   * `foodCritical.maxSharePercent` % of them; at least `crowded.min` crowded
   * check-ins, and no stretch longer than `crowded.maxFloorStretchCheckIns`
   * check-ins that start with crowding holding the work at its floor.
   */
  readonly combatMoments: {
    readonly phase: Phase;
    readonly foodCritical: { readonly min: number; readonly maxSharePercent: number };
    readonly crowded: { readonly min: number; readonly maxFloorStretchCheckIns: number };
  };
  /**
   * Expansion's critical moments (Story 6.13): food-critical check-ins (at
   * least `min`, at most a share, so a wall can't pass as one), and no
   * stretch longer than `maxIdleSlotStretchCheckIns` of check-ins that start
   * with every expedition slot idle while a tile is still hidden.
   */
  readonly expansionMoments: {
    readonly phase: Phase;
    readonly foodCritical: { readonly min: number; readonly maxSharePercent: number };
    readonly maxIdleSlotStretchCheckIns: number;
  };
  /**
   * The second run (Story 7.10, FR52): a run after a prestige reaches the
   * first run's furthest phase in at most `maxSharePercent` of the first run's
   * real time; the prestige player is given `maxDays` of the schedule in all.
   */
  readonly secondRun: { readonly maxSharePercent: number; readonly maxDays: number };
  /**
   * When the fog lifts (Story 11.1, #561): the day the first run's last hidden
   * tile was revealed, from `minDay` to `maxDay` and no later than the day
   * Expansion ended, so scouting lasts into Expansion's later weeks.
   */
  readonly lastReveal: { readonly phase: Phase; readonly minDay: number; readonly maxDay: number };
  /**
   * The endgame's critical moments (Story 7.12): Space check-ins that start
   * with entropy above the warn mark (at least `min`, at most a share, so a
   * wall can't pass as one), and no stretch longer than
   * `maxIdleExplorationStretchCheckIns` of Space check-ins that start with no
   * exploration out.
   */
  readonly endgameMoments: {
    readonly phase: Phase;
    readonly entropyWarn: { readonly min: number; readonly maxSharePercent: number };
    readonly maxIdleExplorationStretchCheckIns: number;
  };
  /**
   * The foray pool (Story 10.2): the share of post-week check-ins that start
   * with it full, between `min` and `max` %, so a pool never refilled (0 %)
   * shows as a fail. The report also prints the median forays a check-in.
   */
  readonly forayPool: { readonly fullAtStartPercent: { readonly min: number; readonly max: number } };
  readonly gates: FirstWeekGates;
  /**
   * Starvation's bounds (Story 9.16): at most `session1MaxDeaths` deaths in
   * session 1, and no starving stretch (consecutive check-ins that starved)
   * in days `fromDay`–`toDay` longer than `maxStretchCheckIns`.
   */
  readonly starvation: { readonly session1MaxDeaths: number; readonly fromDay: number; readonly toDay: number; readonly maxStretchCheckIns: number };
  /**
   * Batch 3's flavour (Story 9.28): finds and intruders in each of days
   * `fromDay`–`toDay`, each with a lower and an upper bound a day, and every
   * stone sink bought (a paid purchase) by `sinksByDay`.
   */
  readonly flavour: {
    readonly fromDay: number;
    readonly toDay: number;
    readonly findsPerDay: { readonly min: number; readonly max: number };
    readonly intrudersPerDay: { readonly min: number; readonly max: number };
    readonly sinksByDay: number;
  };
}

/** A check-in after the first week (GDD *Session Shape*, gate 3): 90–120 s, every one with a decision, and its p90 at most 3 min (Story 10.1: then it stops). */
const CHECK_IN_TARGET = { medianMs: { min: 90_000, max: 120_000 }, decisionSharePercent: 100, p90MaxMs: 3 * MIN_MS } as const;

/**
 * The GDD's pacing targets (Difficulty Curve, Session Shape, Success Metrics
 * and Pillar 3), for the first-week player (Story 9.1). Only the pacing report (`pnpm sim`, Story
 * 3.9) reads them: tests never assert them, and Story 3.11 tunes the game
 * towards them, not these numbers.
 */
export const pacingTargets: PacingTargets = {
  /** Every phase with a finish target, in phase order: the MVP's 1–3, the main game (4) and Space (5, Story 6.1). */
  phases: [
    // The first minutes of session 1.
    { phase: Phase.EGG_LAYING, label: '1 Egg Laying', activeMs: { min: 3 * MIN_MS, max: 5 * MIN_MS }, finish: { kind: 'checkIns', within: 1, label: 'Session 1' } },
    // The rest of session 1 plus a short later session; ends later on day 1, after session 1 (GDD [ASSUMPTION: derived]).
    { phase: Phase.COLONY, label: '2 Colony', activeMs: { min: 45 * MIN_MS, max: 70 * MIN_MS }, finish: { kind: 'days', fromDay: 1, toDay: 1, afterCheckIns: 1, label: 'Day 1, after session 1' } },
    // Days 2–7 of sessions; no active-play target (it shrinks with the sessions).
    { phase: Phase.COMBAT, label: '3 Combat', activeMs: null, finish: { kind: 'days', fromDay: 2, toDay: 7, label: 'Days 2–7' } },
    // The main game (decisions #64–#65): weeks 2–6, ending in weeks 5–7 (target week 6, day 42), with the ending and the victory.
    { phase: Phase.EXPANSION, label: '4 Expansion', activeMs: null, finish: { kind: 'days', fromDay: 29, toDay: 49, label: 'Days 29–49 (week 6)' }, checkIns: CHECK_IN_TARGET },
    // The endgame (decision #66): Space ends when Transcendence is reached, in weeks 9–11 (target week 10, day 70). Transcendence is a loop: no row.
    { phase: Phase.SPACE, label: '5 Space', activeMs: null, finish: { kind: 'days', fromDay: 57, toDay: 77, label: 'Days 57–77 (week 10)' }, checkIns: CHECK_IN_TARGET },
  ],
  /** Pillar 3: tapping supplies at least this share (%) of the eggs in the first `tapWindowMs` of play … */
  tapWindowMs: 2 * MIN_MS,
  tapShareFirstMinPercent: 80,
  /** … and under this share (%) once the player reaches Colony. */
  tapShareAfterColonyMaxPercent: 10,
  /** A check-in where nothing can be done for longer than this (one check-in interval) is a pacing defect. */
  idleCheckInMaxMs: 4 * HOUR_MS,
  /** Story 3.11: upkeep and capacity still bite. At least `min` check-ins of `phase` where food, and where capacity, is critical. */
  criticalMoments: { phase: Phase.COLONY, min: 1 },
  // Food bites in Combat (soldiers eat) but is not a wall: at most 80% of check-ins. Crowding bites, but holds work at its floor for one check-in at most.
  combatMoments: { phase: Phase.COMBAT, foodCritical: { min: 1, maxSharePercent: 80 }, crowded: { min: 1, maxFloorStretchCheckIns: 1 } },
  expansionMoments: { phase: Phase.EXPANSION, foodCritical: { min: 1, maxSharePercent: 80 }, maxIdleSlotStretchCheckIns: 1 },
  // Story 7.10 (FR52): a second run in at most half the first one's time; two runs fit in 200 days.
  secondRun: { maxSharePercent: 50, maxDays: 200 },
  // Story 11.1 (decision #105): the last tile falls in weeks 4–6 (from day 22 to day 42), within Expansion.
  lastReveal: { phase: Phase.EXPANSION, minDay: 22, maxDay: 42 },
  // Story 7.12: entropy bites in Space at least once and in at most a third of its check-ins; the ships keep flying.
  endgameMoments: { phase: Phase.SPACE, entropyWarn: { min: 1, maxSharePercent: 33 }, maxIdleExplorationStretchCheckIns: 1 },
  starvation: { session1MaxDeaths: 0, fromDay: 2, toDay: 7, maxStretchCheckIns: 1 },
  // Something turns up and something gets in every early day, but neither floods the lines.
  flavour: { fromDay: 1, toDay: 3, findsPerDay: { min: 1, max: 40 }, intrudersPerDay: { min: 1, max: 15 }, sinksByDay: 7 },
  // Story 10.2: some post-week check-ins start with the pool full (it refills), not necessarily all.
  forayPool: { fullAtStartPercent: { min: 1, max: 100 } },
  gates: {
    idleGap: { windowMs: 30 * MIN_MS, maxMs: 2 * MIN_MS },
    // "Phase 3 lasts to about day 7".
    phaseEnd: { phase: Phase.COMBAT, fromDay: 6, toDay: 8 },
    postWeek: { afterDay: 7, medianMs: { min: 90_000, max: 120_000 }, decisionSharePercent: 100 },
  },
};

/** How `pnpm sim` plays by default: a fresh game, one seed, the first-week schedule over 77 days, to the end of Transcendence's window (Stories 9.1, 6.1). */
export const pacingReportDefaults = {
  seed: 1,
  days: 77,
} as const;
