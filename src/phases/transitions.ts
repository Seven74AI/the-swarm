import type { GameState } from '../state/GameState';
import type { EventSink } from '../engine/events';
import { Phase } from './phases';
import { colonyLine } from '../data/content/colonyLines';

/**
 * One condition of a phase goal (Story 1.18, AR5, ADR 0003). The goal meter
 * shows one row per condition: `<label> <current>/<target>`. Thresholds live
 * only here: the UI reads conditions through `state/selectors.ts` and never
 * restates a number.
 */
export interface GoalCondition {
  /** Stable id, named after the state field it reads (`data-condition` in the UI). */
  readonly id: string;
  /** Lowercase plural noun for the condition row, e.g. `workers`. Never names a phase. */
  readonly label: string;
  /** Singular form for the `NEXT:` line when the target is 1, e.g. `guard`. */
  readonly one?: string;
  readonly current: (state: GameState) => number;
  readonly target: (state: GameState) => number;
}

export interface Transition {
  from: Phase;
  to: Phase;
  /** Every condition of the goal; the guard is derived as all of them met. */
  readonly conditions: readonly GoalCondition[];
  guard: (state: GameState) => boolean;
  onEnter?: (state: GameState, eventBus: EventSink) => GameState;
}

/** A condition is met once its current value reaches its target. */
export function conditionMet(c: GoalCondition, state: GameState): boolean {
  return c.current(state) >= c.target(state);
}

/** Builds a transition whose guard is "every condition met", so the two can never disagree. */
function transition(def: Omit<Transition, 'guard'>): Transition {
  return { ...def, guard: (state) => def.conditions.every((c) => conditionMet(c, state)) };
}

/** Condition reading `state.resources.workers`. */
function workers(target: number): GoalCondition {
  return { id: 'workers', label: 'workers', one: 'worker', current: (s) => s.resources.workers, target: () => target };
}

/**
 * EGG_LAYING → COLONY transition.
 * Fires when the colony has 10 or more workers.
 * (Pipeline slowdown handles Phase 1 pacing; threshold unchanged.)
 */
export const EGG_TO_COLONY: Transition = transition({
  from: Phase.EGG_LAYING,
  to: Phase.COLONY,
  conditions: [workers(15)],
  onEnter: (state, eventBus) => {
    return state;
  },
});
/**
 * COLONY → COMBAT transition.
 * Fires when the colony has 50+ workers and at least 1 guard assigned.
 * (Pacing nerf: was 15, now 50.)
 * Its story beat is the Combat entry beat (`data/content/narrative.ts`), which the reveal types and
 * the log writes (Story 4.9), so it emits no narrative of its own.
 */
export const COLONY_TO_COMBAT: Transition = transition({
  from: Phase.COLONY,
  to: Phase.COMBAT,
  conditions: [
    workers(200),
    { id: 'guard', label: 'guards', one: 'guard', current: (s) => s.workersAssigned.guard, target: () => 1 },
  ],
});

/**
 * COMBAT → EXPANSION transition.
 * Fires when workers >= 1,500 AND battlesWon >= 40 (Story 9.18: Combat fills
 * the first week, ending on day 6–8 in the pacing harness). Neither waiting
 * nor fighting alone clears it: the colony has to grow and to win.
 * The only way into EXPANSION: every run passes through COMBAT (FR17).
 */
export const COMBAT_TO_EXPANSION: Transition = transition({
  from: Phase.COMBAT,
  to: Phase.EXPANSION,
  conditions: [
    workers(1_500),
    { id: 'battlesWon', label: 'battles won', one: 'battle won', current: (s) => s.battlesWon, target: () => 40 },
  ],
  onEnter: (state, eventBus) => {
    eventBus.emit('narrative', {
      message: colonyLine('enter_expansion'),
    });
    return state;
  },
});

/** Tiles the colony holds: the claimed count (`territory.ownedTiles` is kept equal to it, Story 6.2). */
const tilesHeld = (s: GameState): number => s.mapTiles.filter((t) => t.claimed).length;

/** 1 once the rival queen's nest (Story 6.6) is taken, else 0. */
const rivalTaken = (s: GameState): number => (s.rivalNest !== null && s.mapTiles[s.rivalNest]?.claimed ? 1 : 0);

/**
 * EXPANSION → SPACE transition: winning the surface (Story 6.9, decision #65).
 * Fires when the colony holds 24 of the map's 64 tiles, has 5,000 workers, and
 * has taken the rival queen's nest (Story 6.6). Committing it is the victory:
 * `victoryAchieved` is recorded and `victory` raised here (the ending plays,
 * Story 6.10), and the colony goes on to Space.
 */
export const EXPANSION_TO_SPACE: Transition = transition({
  from: Phase.EXPANSION,
  to: Phase.SPACE,
  conditions: [
    { id: 'tiles', label: 'tiles held', one: 'tile held', current: tilesHeld, target: () => 24 },
    workers(5_000),
    { id: 'rivalNest', label: "rival queen's nest taken", current: rivalTaken, target: () => 1 },
  ],
  onEnter: (state, eventBus) => {
    const newState = { ...state, victoryAchieved: true };
    eventBus.emit('victory', {});
    eventBus.emit('narrative', {
      message: colonyLine('enter_space'),
    });
    return newState;
  },
});

/**
 * SPACE → TRANSCENDENCE transition.
 * Fires when voidCrystals >= 2000, antimatter >= 400, darkMatter >= 200.
 * Thresholds raised above capital ship build/upgrade costs so players
 * can build and upgrade ships before triggering victory.
 * The victory is recorded at Expansion's goal (Story 6.9), not here.
 */
export const SPACE_TO_TRANSCENDENCE: Transition = transition({
  from: Phase.SPACE,
  to: Phase.TRANSCENDENCE,
  conditions: [
    { id: 'voidCrystals', label: 'void crystals', current: (s) => s.resources.voidCrystals, target: () => 5000 },
    { id: 'antimatter', label: 'antimatter', current: (s) => s.resources.antimatter, target: () => 1000 },
    { id: 'darkMatter', label: 'dark matter', current: (s) => s.resources.darkMatter, target: () => 500 },
  ],
  onEnter: (state, eventBus) => {
    eventBus.emit('narrative', {
      message: colonyLine('enter_transcendence'),
    });
    // Story 7.11: the moment's own cue (feedback.ts), beside the phase cue.
    eventBus.emit('transcended', {});
    return state;
  },
});

/** All defined transitions. */
export const TRANSITIONS: Transition[] = [EGG_TO_COLONY, COLONY_TO_COMBAT, COMBAT_TO_EXPANSION, EXPANSION_TO_SPACE, SPACE_TO_TRANSCENDENCE];

/**
 * The goal of a phase: its outgoing transition (each phase has at most one,
 * FR17), or `null` after the last phase.
 */
export function goalFor(phase: Phase | string): Transition | null {
  return TRANSITIONS.find((t) => t.from === phase) ?? null;
}

/**
 * How close a goal is, as a whole percentage: the mean of each condition's
 * progress (clamped to its target), floored. 100 only when every condition is
 * met, so the condensed meter never reads 100% on an unmet goal.
 */
export function goalPercent(t: Transition, state: GameState): number {
  if (t.guard(state)) return 100;
  const ratios = t.conditions.map((c) => {
    const target = c.target(state);
    if (target <= 0) return 1;
    const now = c.current(state);
    return Number.isFinite(now) ? Math.min(1, Math.max(0, now / target)) : 0;
  });
  const mean = ratios.reduce((a, b) => a + b, 0) / Math.max(1, ratios.length);
  return Math.min(99, Math.floor(mean * 100));
}
