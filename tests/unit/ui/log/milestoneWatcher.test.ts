/**
 * Story 9.26 (FR70): the nest pulls back at 1,000 and 10,000 ants. Invariants;
 * the counts come from `data/balance/milestones.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { signal } from '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { createChronicle } from '../../../../src/state/chronicle';
import { startMilestoneWatcher } from '../../../../src/ui/log/milestoneWatcher';
import { milestonePull } from '../../../../src/ui/nest/milestonePull';
import { milestoneBalance } from '../../../../src/data/balance/milestones';
import { milestoneLine } from '../../../../src/data/content/milestones';
import { makeState } from '../../helpers/makeState';
import { Phase } from '../../../../src/phases/phases';

const initial = gameState.value;
afterEach(() => {
  gameState.value = initial;
});

const [FIRST, SECOND] = milestoneBalance.ants;
const colony = (workers: number, soldiers = 0) => makeState({ phase: Phase.COMBAT, resources: { workers }, combatSoldiers: soldiers });

function watch(held = false) {
  const chronicle = createChronicle();
  const h = signal(held);
  let sounds = 0;
  let t = 0;
  const deferred: (() => void)[] = [];
  const timers: { at: number; fn: () => void }[] = [];
  const stop = startMilestoneWatcher({
    chronicle,
    held: h,
    play: () => (sounds += 1),
    defer: (fn) => deferred.push(fn),
    now: () => t,
    setTimer: (fn, ms) => timers.push({ at: t + ms, fn }),
  });
  /** Let the current write settle (the deferred checks run). */
  const settle = () => {
    while (deferred.length > 0) deferred.shift()!();
  };
  const advance = (ms: number) => {
    t += ms;
    for (const due of timers.filter((x) => x.at <= t)) {
      timers.splice(timers.indexOf(due), 1);
      due.fn();
    }
    settle();
  };
  const lines = () => chronicle.entries.value.map((e) => e.message).filter((m) => m.endsWith(' ANTS.'));
  return { chronicle, h, stop, lines, settle, advance, sounds: () => sounds };
}

const MOMENT = milestoneBalance.pullMs + milestoneBalance.holdMs + milestoneBalance.returnMs;

describe('the milestones', () => {
  it('passing one, counting workers and soldiers, writes its line, pulls back once and plays its sound', () => {
    gameState.value = colony(10);
    const w = watch();
    const before = milestonePull.value;
    gameState.value = colony(FIRST - 10, 10);
    w.settle();
    expect(w.lines()).toEqual([milestoneLine(FIRST)]);
    expect(milestonePull.value).toBe(before + 1);
    expect(w.sounds()).toBe(1);
    w.stop();
  });

  it('never plays twice in a run, even after falling back and passing again', () => {
    gameState.value = colony(FIRST);
    const w = watch();
    w.settle();
    const pulls = milestonePull.value;
    gameState.value = colony(FIRST - 100);
    w.advance(MOMENT + 1);
    gameState.value = colony(FIRST + 5);
    w.advance(MOMENT + 1);
    expect(w.lines()).toEqual([milestoneLine(FIRST)]);
    expect(milestonePull.value).toBe(pulls);
    expect(w.sounds()).toBe(1);
    w.stop();
  });

  it('a return: the summary opens right after the write that crossed it, and the moment waits for it to close', () => {
    gameState.value = colony(10);
    const w = watch();
    const before = milestonePull.value;
    // The catch-up write lands, then (before anything settles) the summary opens.
    gameState.value = colony(FIRST + 1);
    w.h.value = true;
    w.settle();
    expect(w.lines()).toEqual([]);
    w.h.value = false;
    w.settle();
    expect(w.lines()).toEqual([milestoneLine(FIRST)]);
    expect(milestonePull.value).toBe(before + 1);
    w.stop();
  });

  it('two passed at once play one after the other, never stacked', () => {
    gameState.value = colony(10);
    const w = watch();
    const before = milestonePull.value;
    gameState.value = colony(SECOND + 1);
    w.settle();
    expect(w.lines()).toEqual([milestoneLine(FIRST)]);
    gameState.value = colony(SECOND + 2);
    w.advance(MOMENT - 1);
    expect(w.lines()).toEqual([milestoneLine(FIRST)]);
    w.advance(2);
    expect(w.lines()).toEqual([milestoneLine(SECOND), milestoneLine(FIRST)]);
    expect(milestonePull.value).toBe(before + 2);
    expect(w.sounds()).toBe(2);
    w.stop();
  });

  it('a new run (a fresh chronicle) gets its moments again', () => {
    gameState.value = colony(FIRST);
    const a = watch();
    a.stop();
    const b = watch();
    b.settle();
    expect(b.lines()).toEqual([milestoneLine(FIRST)]);
    b.stop();
  });
});
