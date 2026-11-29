import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { Ending, ENDING_TIMES, bindEnding } from '../../../../src/ui/overlays/Ending';
import { ENDING_LINES } from '../../../../src/data/content/ending';
import { endingBalance } from '../../../../src/data/balance/ending';
import { createOverlayController } from '../../../../src/ui/shell/OverlayController';
import { migrateSave } from '../../../../src/persistence/migrations';
import { createInitialState, type GameState } from '../../../../src/state/GameState';

/** Story 6.10 (FR51, UX-DR53): the ending. */

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const stage = (c: Element) => c.querySelector('[data-overlay="ending"]')!.getAttribute('data-stage');
const lines = (c: Element) => [...c.querySelectorAll('[data-ending-line]')].map((l) => l.textContent);
const filled = (c: Element) => c.querySelectorAll('[data-ending-tile="filled"]').length;

describe('the ending (Story 6.10)', () => {
  it('plays in at most 5 minutes: the map fills tile by tile, the scene pulls back, the lines close it', () => {
    expect(ENDING_TIMES.end).toBeLessThanOrEqual(endingBalance.maxMs);
    const done = vi.fn();
    const c = render(<Ending reducedMotion={false} done={done} />).container;
    expect(stage(c)).toBe('fill');
    expect(lines(c)).toEqual([ENDING_LINES[0]]);
    act(() => void vi.advanceTimersByTime(ENDING_TIMES.pull / 2));
    expect(filled(c)).toBeGreaterThan(0);
    expect(filled(c)).toBeLessThan(64);
    act(() => void vi.advanceTimersByTime(ENDING_TIMES.pull / 2 + 1));
    expect(filled(c)).toBe(64);
    expect(stage(c)).toBe('pull');
    act(() => void vi.advanceTimersByTime(ENDING_TIMES.lines - ENDING_TIMES.pull));
    expect(stage(c)).toBe('lines');
    act(() => void vi.advanceTimersByTime(ENDING_TIMES.end - ENDING_TIMES.lines));
    expect(stage(c)).toBe('end');
    expect(lines(c)).toEqual([...ENDING_LINES]);
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(c.querySelector('[data-action="end-ending"]')!);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('SKIP, after its first line, jumps to the last frame; a key closes it from there', () => {
    const done = vi.fn();
    const c = render(<Ending reducedMotion={false} done={done} />).container;
    expect(lines(c).length).toBeGreaterThan(0);
    fireEvent.click(c.querySelector('[data-ending-skip]')!);
    expect(stage(c)).toBe('end');
    expect(filled(c)).toBe(64);
    act(() => void fireEvent.keyDown(window, { key: 'Enter' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('under reduced motion it is a still frame of every line', () => {
    const c = render(<Ending reducedMotion={true} done={() => {}} />).container;
    expect(stage(c)).toBe('end');
    expect(lines(c)).toEqual([...ENDING_LINES]);
    expect(filled(c)).toBe(64);
  });
});

describe('bindEnding (Story 6.10)', () => {
  it('plays once per save on the victory, marked as it starts (after the event, AR18)', async () => {
    const overlays = createOverlayController();
    let seen = false;
    let after = 0;
    const listeners: (() => void)[] = [];
    bindEnding({
      afterEnd: () => void after++,
      overlays,
      reducedMotion: signal(false),
      seen: () => seen,
      markSeen: () => void (seen = true),
      onVictory: (run) => {
        listeners.push(run);
        return () => {};
      },
    });
    listeners.forEach((l) => l());
    expect(seen).toBe(false);
    await Promise.resolve();
    expect(overlays.active.value?.kind).toBe('ending');
    expect(overlays.held.value).toBe(true);
    expect(seen).toBe(true);
    overlays.end(overlays.active.value!.id);
    // Story 6.11: once it closes, the choice to prestige or keep playing.
    expect(after).toBe(1);
    listeners.forEach((l) => l());
    await Promise.resolve();
    expect(overlays.active.value).toBeNull();
  });
});

describe('the v53 migration (Story 6.10)', () => {
  const save = (victoryAchieved: boolean): { version: number; timestamp: number; playTimeMs: number; gameState: GameState } => {
    const s = createInitialState();
    const { endingSeen: _e, ...lifetime } = s.lifetime;
    return { version: 52, timestamp: 0, playTimeMs: 0, gameState: { ...s, victoryAchieved, lifetime } as GameState };
  };
  it('marks the ending seen for a save that already won, and not for one that has not', () => {
    expect(migrateSave(save(true), 52, 53).gameState.lifetime.endingSeen).toBe(true);
    expect(migrateSave(save(false), 52, 53).gameState.lifetime.endingSeen).toBe(false);
  });
});
