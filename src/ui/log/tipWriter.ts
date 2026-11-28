import { effect, type ReadonlySignal } from '@preact/signals';
import type { Chronicle } from '../../state/chronicle';
import { TIPS, TIP_PREFIX, type TipId } from '../../data/content/tips';
import { tipBalance } from '../../data/balance/tips';
import { MS_PER_SEC } from '../../data/constants';
import { selectDueTips } from '../../state/selectors';

const MINUTE_MS = 60 * MS_PER_SEC;
/** A write in progress (or a stopped writer): no timer may be booked meanwhile. */
const PENDING = Symbol('pending');

export interface TipWriterDeps {
  readonly chronicle: Chronicle;
  /** Records a tip as told (`actions.markTipSeen`). */
  readonly markSeen: (id: TipId) => unknown;
  /** The TIPS setting (Story 9.25). */
  readonly enabled: ReadonlySignal<boolean>;
  /** An overlay is up (the phase reveal, the title cinematic): no tip is written meanwhile. */
  readonly held: ReadonlySignal<boolean>;
  /** Timers, injectable for tests. */
  readonly setTimer?: (fn: () => void, ms: number) => unknown;
  readonly clearTimer?: (handle: unknown) => void;
  readonly now?: () => number;
}

/**
 * The first-time lines (Story 9.25, FR70): tips come due as conditions of the
 * state (`selectDueTips`); they wait in the order they came due (a session
 * queue: a reload finds them due again from the state) and are written to the
 * chronicle at most `tipBalance.perMinute` a minute, never while an overlay is
 * up and never while TIPS is off. Each is marked seen only once written,
 * through the action. Never a sheet or a modal. Returns a stop.
 */
export function startTipWriter(deps: TipWriterDeps): () => void {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const now = deps.now ?? (() => Date.now());
  const gap = Math.ceil(MINUTE_MS / Math.max(1, tipBalance.perMinute));
  const queue: TipId[] = [];
  let lastAt = -Infinity;
  let timer: unknown = null;

  const due = selectDueTips;
  const schedule = (ms: number): void => {
    if (timer !== null && timer !== PENDING) clearTimer(timer);
    timer = setTimer(release, ms);
  };

  const release = (): void => {
    timer = null;
    if (!deps.enabled.peek() || deps.held.peek()) return;
    const current = due.peek();
    // Drop tips no longer due (told elsewhere, or seen): the state is the truth.
    while (queue.length > 0 && !current.includes(queue[0])) queue.shift();
    const id = queue.shift();
    if (!id) return;
    const wait = lastAt + gap - now();
    if (wait > 0) {
      queue.unshift(id);
      schedule(wait);
      return;
    }
    lastAt = now();
    // The next release is booked before the write, so the effect that marking it seen re-runs books no second timer.
    if (queue.length > 0) schedule(gap);
    else timer = PENDING;
    const tip = TIPS[id];
    deps.chronicle.add(`${TIP_PREFIX}${tip.text}`, tip.target ? { target: tip.target } : {});
    deps.markSeen(id);
    if (timer === PENDING) timer = null;
  };

  const stop = effect(() => {
    const ids = due.value;
    const on = deps.enabled.value;
    const held = deps.held.value;
    for (const id of ids) if (!queue.includes(id)) queue.push(id);
    if (on && !held && queue.length > 0 && timer === null) schedule(0);
  });

  return () => {
    stop();
    if (timer !== null && timer !== PENDING) clearTimer(timer);
    timer = PENDING;
  };
}
