/**
 * Story 9.20 (FR67, Pillar 3): digging in rhythm digs a little faster.
 * Invariants only; values come from `data/balance/rhythm.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { digPoints, digPress, ownPressPoints, rhythmBonus } from '../../../src/systems/Dig';
import { nextRhythmStep } from '../../../src/ui/nest/rhythm';
import { rhythmBalance } from '../../../src/data/balance/rhythm';
import { digBalance } from '../../../src/data/balance/dig';
import { mandibleBalance } from '../../../src/data/balance/mandibles';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { testActions } from '../helpers/actions';
import { gameState } from '../../../src/state/gameSignal';
import type { GameState } from '../../../src/state/GameState';

const R = rhythmBalance;
const initial = gameState.value;
afterEach(() => {
  gameState.value = initial;
});

const colony = (mandibles = 0, diggers = 0): GameState =>
  makeState({
    phase: Phase.COLONY,
    resources: { workers: Math.max(diggers, 1) },
    workersAssigned: { dig: diggers },
    dig: { roomsDug: 0, progress: 0, carry: 0, roomsByHand: 0, auto: false, mandibles },
  });

describe('the rhythm step', () => {
  const inWindow = Math.floor((R.windowMs.min + R.windowMs.max) / 2);

  it('rises one step per press inside the window, up to the cap', () => {
    let step = 0;
    let at = 1_000;
    for (let i = 0; i < R.maxSteps + 5; i++) {
      at += inWindow;
      const next = nextRhythmStep(step, at - inWindow, at);
      expect(next).toBe(Math.min(step + 1, R.maxSteps));
      step = next;
    }
  });

  it('mashing (too fast) or a pause (too slow) drops it to zero; the first press starts none', () => {
    expect(nextRhythmStep(3, 1_000, 1_000 + R.windowMs.min - 1)).toBe(0);
    expect(nextRhythmStep(3, 1_000, 1_000 + R.windowMs.max + 1)).toBe(0);
    expect(nextRhythmStep(0, null, 5_000)).toBe(0);
  });

  it('property: always a whole step between 0 and the cap, for any press timing', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: 10_000 }), fc.integer({ min: 0, max: 10_000 }), (step, last, gap) => {
        const next = nextRhythmStep(step, last, last + gap);
        expect(Number.isInteger(next)).toBe(true);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(R.maxSteps);
      }),
    );
  });
});

describe('the rhythm bonus', () => {
  it('property: whole points, never above the cap share of the press\'s own points, never on the diggers\' share', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -3, max: 50 }), fc.integer({ min: 0, max: mandibleBalance.maxLevel }), fc.integer({ min: 0, max: 300 }), (step, level, diggers) => {
        const s = colony(level, diggers);
        const own = digBalance.pressPoints + mandibleBalance.perLevel * level;
        const bonus = rhythmBonus(s, step);
        expect(Number.isInteger(bonus)).toBe(true);
        expect(bonus).toBeGreaterThanOrEqual(0);
        expect(bonus).toBeLessThanOrEqual(Math.floor((own * R.maxSteps * R.percentPerStep) / 100));
        // The diggers' share doesn't grow the bonus.
        expect(rhythmBonus(colony(level, 0), step)).toBe(bonus);
      }),
    );
  });

  it('a press in rhythm digs more than one without, and never less', () => {
    const s = colony(2, 10);
    expect(ownPressPoints(s, R.maxSteps)).toBeGreaterThan(ownPressPoints(s, 0));
    const dug = (step: number) => digPoints(digPress(s, step)) - digPoints(s);
    expect(dug(R.maxSteps)).toBeGreaterThan(dug(0));
    for (let step = 0; step < R.maxSteps; step++) expect(dug(step + 1)).toBeGreaterThanOrEqual(dug(step));
  });

  it('the dig action takes the step and clamps it to the cap', () => {
    const actions = testActions();
    gameState.value = colony();
    actions.dig({ rhythmStep: R.maxSteps + 100 });
    const capped = digPoints(gameState.value);
    gameState.value = colony();
    actions.dig({ rhythmStep: R.maxSteps });
    expect(digPoints(gameState.value)).toBe(capped);
    gameState.value = colony();
    actions.dig();
    expect(digPoints(gameState.value)).toBeLessThan(capped);
  });
});
