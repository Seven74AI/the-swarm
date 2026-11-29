import { HOUR_MS } from '../constants';

const MIN_MS = 60_000;

/**
 * The simulated player (Story 3.7, AR15, D12): how often it checks in, how
 * long it plays and how fast it taps. These describe a player, not the game,
 * and feed only `src/sim/`; the pacing pass (Story 3.9) tunes them. Tests
 * import these; they never restate the numbers.
 */
export const simBalance = {
  /** Check-ins a day (the GDD's "about 6 times a day"). */
  checkInsPerDay: 6,
  /** Story 6.13: with this few tiles left to the goal, the land grows straight toward the rival queen's nest. */
  beelineTiles: 4,
  /** Warriors the simulated player sends with each expedition's scout, at most (Story 6.5). */
  expeditionWarriors: 2,
  /** The waking day the check-ins are spread over; the rest is the overnight gap. */
  wakingMs: 16 * HOUR_MS,
  /** How long each check-in is played. */
  checkInActiveMs: 300_000,
  /** While playing, the player looks and acts this often; the time between goes through resume. */
  activeStepMs: 5_000,
  /**
   * #614: with parties out but none still due back after this long (about a
   * night), the next party goes to the farthest hidden tile, so a slot stays
   * busy across the overnight gap instead of every party being home at once.
   */
  longTripMs: 9 * HOUR_MS,
  /**
   * Story 11.6 (decision #109): in Space, a building paid in a goal stock waits
   * until the player holds this many times its price (as the claim reserve, #98).
   */
  spaceGoalReserveTimes: 2,
  /** Workers the simulated player sends on each foray, at most (Story 10.2). */
  forayParty: 10,
  /**
   * Story 10.2 (decision #97): a measured check-in does not end on a look that
   * lands nothing while a foray the player sent this check-in is due back
   * within this long. Hours-long trips (expeditions, explorations) are never waited for.
   */
  waitForReturnMs: 30_000,
  /** Sustained LAY EGG taps a second while playing (hold-to-repeat counts as taps). */
  tapsPerSec: 4,
  /** At most this many moves (taps excluded) in one look, so a policy can never spin. */
  maxMovesPerTurn: 25,
  /**
   * The first week (Story 9.1, FR54; GDD *Session Shape*), `firstWeekSchedule`'s
   * shape: session 1 is one continuous session, then `checkInsPerDay` check-ins a
   * day spread over the waking day (session 1 is day 1's first). Through
   * `earlyDays` each lasts `earlySessionMs`; to the end of `weekDays` they shrink
   * linearly toward `steadySessionMs`; after it each is played until the player
   * has no useful move left, at most `checkInCeilingMs` (its length is measured).
   */
  firstWeek: {
    session1Ms: 50 * MIN_MS,
    earlyDays: 3,
    earlySessionMs: 10 * MIN_MS,
    weekDays: 7,
    steadySessionMs: 2 * MIN_MS,
    checkInCeilingMs: 5 * MIN_MS,
  },
} as const;
