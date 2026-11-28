import { effect, untracked, type ReadonlySignal } from '@preact/signals';
import type { Chronicle } from '../../state/chronicle';
import { selectAnts } from '../../state/selectors';
import { milestoneBalance } from '../../data/balance/milestones';
import { milestoneId, milestoneLine } from '../../data/content/milestones';
import { pullBack } from '../nest/milestonePull';

export interface MilestoneWatcherDeps {
  readonly chronicle: Chronicle;
  /** An overlay or the return summary is up: the moment waits for it to close. */
  readonly held: ReadonlySignal<boolean>;
  /** The milestone's sound (optional). */
  readonly play?: () => void;
  /** Runs `fn` once the current write has settled (default: a microtask). */
  readonly defer?: (fn: () => void) => void;
  /** Timers and clock, injectable for tests. */
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly now?: () => number;
}

/** A moment's whole length: no second one starts before it ends. */
const MOMENT_MS = milestoneBalance.pullMs + milestoneBalance.holdMs + milestoneBalance.returnMs;

/**
 * The milestones (Story 9.26, FR70): the first time in a run the ants reach
 * 1,000 or 10,000 — live, or in catch-up — a line marks it and the nest pulls
 * back. The check runs after the write that crossed it has settled (a return
 * opens its summary right after its write), and only while nothing holds the
 * screen: the reveal, the cinematic or the return summary. One moment at a
 * time: a second waits until the first has played. Each is a chronicle
 * milestone (once per run; prestige starts the chronicle again), so falling
 * back and passing again replays nothing. Never blocks input. Returns a stop.
 */
export function startMilestoneWatcher(deps: MilestoneWatcherDeps): () => void {
  const defer = deps.defer ?? ((fn) => queueMicrotask(fn));
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const now = deps.now ?? (() => Date.now());
  let busyUntil = -Infinity;
  let stopped = false;
  let waiting = false;

  const check = (): void => {
    if (stopped || deps.held.peek()) return;
    const wait = busyUntil - now();
    if (wait > 0) {
      if (!waiting) {
        waiting = true;
        setTimer(() => {
          waiting = false;
          check();
        }, wait);
      }
      return;
    }
    const ants = selectAnts.peek();
    for (const m of milestoneBalance.ants) {
      const id = milestoneId(m);
      if (ants < m || deps.chronicle.hasMilestone(id)) continue;
      deps.chronicle.markMilestone(id);
      deps.chronicle.add(milestoneLine(m));
      pullBack();
      deps.play?.();
      busyUntil = now() + MOMENT_MS;
      // Another milestone already passed plays once this one has.
      check();
      return;
    }
  };

  const stopEffect = effect(() => {
    void selectAnts.value;
    void deps.held.value;
    untracked(() => defer(check));
  });
  return () => {
    stopped = true;
    stopEffect();
  };
}
