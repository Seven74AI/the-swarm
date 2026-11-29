import type { GameState } from '../state/GameState';
import type { EventSink } from '../engine/events';
import { intruderBalance } from '../data/balance/intruders';
import { INTRUDER_KINDS, type IntruderKind } from '../data/content/intruders';
import { MS_PER_SEC, PERCENT } from '../data/constants';
import { Phase } from '../phases/phases';
import type { RefusalReason } from '../actions/result';
import { STREAM_KEYS, keyedStream } from '../utils/rng';
import { getFoodLimit } from './FoodLimit';

/**
 * Intruders (Story 9.23, FR68): one at a time, arriving only while the game is
 * open (`spawnIntruder`, on the session clock like decision events), doing its
 * harm until it leaves (`advanceIntruder`, a formula of the state and the step,
 * so catch-up finishes a stay the same way live play does). Guards shorten the
 * stay and cut the harm. Pure functions; they never write the state given.
 */

/** The share (0–1) of an intruder's stay and rate left by the guards: `1 − perGuard% × guards`, never below the floor. */
export function guardFactor(s: GameState): number {
  const cut = (intruderBalance.perGuardPercent * Math.max(0, s.workersAssigned.guard)) / PERCENT;
  return Math.max(intruderBalance.floorPercent / PERCENT, 1 - cut);
}

/** Real time an intruder still stays, in ms, at the guards now. */
export function intruderStayMs(s: GameState): number {
  return s.intruder ? Math.ceil(s.intruder.msLeft * guardFactor(s)) : 0;
}

/** What it takes a second at the guards now. */
export function intruderRatePerSec(s: GameState): number {
  return s.intruder ? intruderBalance.kinds[s.intruder.kind].ratePerSec * guardFactor(s) : 0;
}

/** How much of its target there is to take (larvae count only those in the pipeline, which every larva is). */
function stock(s: GameState, kind: IntruderKind): number {
  switch (intruderBalance.kinds[kind].target) {
    case 'food':
      return s.resources.food;
    case 'larvae':
      return Math.min(s.resources.larvae, s.larvaPipeline.count);
    case 'dig':
      return s.dig.progress;
  }
}

/** Take `n` whole units of the intruder's target (never more than there is). */
function take(s: GameState, kind: IntruderKind, n: number): GameState {
  if (n <= 0) return s;
  switch (intruderBalance.kinds[kind].target) {
    case 'food':
      return { ...s, resources: { ...s.resources, food: s.resources.food - n } };
    case 'larvae':
      return { ...s, resources: { ...s.resources, larvae: s.resources.larvae - n }, larvaPipeline: { ...s.larvaPipeline, count: s.larvaPipeline.count - n } };
    case 'dig':
      return { ...s, dig: { ...s.dig, progress: s.dig.progress - n } };
  }
}

/**
 * Advance an intruder already in the nest by `dtMs`: it takes its whole harm
 * for the time it is there (the fraction carries), and leaves once its stay
 * runs out. No intruder: unchanged.
 */
export function advanceIntruder(s: GameState, dtMs: number, events: EventSink): GameState {
  const i = s.intruder;
  if (!i || dtMs <= 0) return s;
  const f = guardFactor(s);
  const present = Math.min(dtMs, i.msLeft * f);
  const rate = intruderBalance.kinds[i.kind].ratePerSec * f;
  const exact = i.carry + (rate * present) / MS_PER_SEC;
  const room = Math.floor(stock(s, i.kind));
  const whole = Math.min(Math.floor(exact), Math.max(0, room));
  const carry = whole < Math.floor(exact) ? 0 : exact - whole;
  const taken = i.taken + whole;
  const harmed = take(s, i.kind, whole);
  const msLeft = i.msLeft - dtMs / f;
  const tally = { ...s.intrusions, taken: s.intrusions.taken + whole };
  // Story 11.5: the chase cooldown runs in real time.
  const chaseMs = Math.max(0, (i.chaseMs ?? 0) - dtMs);
  if (msLeft > 0) return { ...harmed, intruder: { ...i, msLeft, carry, taken, chaseMs }, intrusions: tally };
  events.emit('intruder_left', { kind: i.kind, taken });
  return { ...harmed, intruder: null, intrusions: tally };
}

/** Why a chase tap can't count now (Story 11.5): no intruder, or the last tap's cooldown still runs. */
export function chaseRefusal(s: GameState): Extract<RefusalReason, 'locked' | 'unavailable' | 'not_ready'> | null {
  if (s.phase === Phase.EGG_LAYING) return 'locked';
  if (!s.intruder) return 'unavailable';
  if ((s.intruder.chaseMs ?? 0) > 0) return 'not_ready';
  return null;
}

/**
 * One chase tap (Story 11.5, #436): cuts the stay by `chaseCutMs` over the
 * guard factor, then starts the cooldown. A tap that ends the stay drives it
 * out: the colony gets a whole food reward from a keyed roll on the arrival
 * count (the same save, the same reward), never past the food limit. One
 * spread write; the state is unchanged when refused.
 */
export function chaseIntruder(s: GameState, events: EventSink): { readonly state: GameState } {
  const i = s.intruder;
  if (!i || chaseRefusal(s) !== null) return { state: s };
  const B = intruderBalance;
  // More guards, a stronger chase, but never so strong that one tap ends a fresh stay.
  const cut = Math.min(Math.floor(B.chaseCutMs / guardFactor(s)), Math.floor(B.maxStayMs / B.chaseMinTaps));
  const msLeft = i.msLeft - cut;
  if (msLeft > 0) {
    events.emit('intruder_chased', { kind: i.kind, driven: false, reward: 0, taken: i.taken });
    return { state: { ...s, intruder: { ...i, msLeft, chaseMs: intruderBalance.chaseCooldownMs } } };
  }
  const R = intruderBalance.chaseReward;
  const roll = keyedStream(s.seed, s.prestige.count, STREAM_KEYS.chase, s.intrusions.arrived).float();
  const reward = R.min + Math.floor(roll * (R.max - R.min + 1));
  const food = Math.max(s.resources.food, Math.min(s.resources.food + reward, getFoodLimit(s)));
  const got = Math.floor(food - s.resources.food);
  events.emit('intruder_chased', { kind: i.kind, driven: true, reward: got, taken: i.taken });
  return { state: { ...s, intruder: null, resources: { ...s.resources, food: s.resources.food + got } } };
}

/** The input a spawn needs, as decision events take it. */
export interface IntruderSpawnInput {
  /** Foreground ms since this launch. */
  readonly sessionMs: number;
  /** No overlay or summary is up (as decision events). */
  readonly canSpawn: boolean;
  /** Uniform in [0, 1). */
  readonly rand: () => number;
  readonly events: EventSink;
}

const spawnDelay = (rand: () => number): number =>
  Math.floor(intruderBalance.spawnMinMs + rand() * (intruderBalance.spawnMaxMs - intruderBalance.spawnMinMs));

/**
 * One foreground look at the intruder clock: from Colony on, with none in the
 * nest, draws the next arrival time if there is none, and lets an intruder in
 * once it is due. Never offline: only live play (and the sim's active play)
 * calls it.
 */
export function spawnIntruder(s: GameState, input: IntruderSpawnInput): GameState {
  if (s.phase === Phase.EGG_LAYING || s.intruder) return s;
  if (s.nextIntruderSessionMs === null) return { ...s, nextIntruderSessionMs: input.sessionMs + spawnDelay(input.rand) };
  if (input.sessionMs < s.nextIntruderSessionMs || !input.canSpawn) return s;
  const kind = INTRUDER_KINDS[Math.min(INTRUDER_KINDS.length - 1, Math.floor(input.rand() * INTRUDER_KINDS.length))];
  input.events.emit('intruder_arrived', { kind });
  return {
    ...s,
    intruder: { kind, msLeft: intruderBalance.maxStayMs, carry: 0, taken: 0, chaseMs: 0 },
    nextIntruderSessionMs: null,
    intrusions: { ...s.intrusions, arrived: s.intrusions.arrived + 1 },
  };
}

/** A new session (a launch): the next arrival is drawn again on the session clock; an intruder in the nest stays. */
export function startIntruderSession(s: GameState): GameState {
  return s.nextIntruderSessionMs === null ? s : { ...s, nextIntruderSessionMs: null };
}
