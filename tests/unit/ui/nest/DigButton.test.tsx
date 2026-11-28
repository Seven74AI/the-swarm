import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { DigButton } from '../../../../src/ui/nest/DigButton';
import { resetRhythm, rhythm } from '../../../../src/ui/nest/rhythm';
import { rhythmBalance } from '../../../../src/data/balance/rhythm';
import { makeState } from '../../helpers/makeState';

/** Story 9.20: the DIG button keeps the rhythm and shows it. */
const initial = gameState.value;
const beat = Math.floor((rhythmBalance.windowMs.min + rhythmBalance.windowMs.max) / 2);

describe('DigButton rhythm', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    resetRhythm();
    gameState.value = initial;
  });

  function setup(ok = true) {
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 2 } });
    let clock = 10_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const steps: number[] = [];
    const { container } = render(
      <DigButton
        dig={(opts) => {
          steps.push(opts?.rhythmStep ?? 0);
          return { ok };
        }}
      />,
    );
    const press = (gap: number) => {
      clock += gap;
      act(() => container.querySelector<HTMLButtonElement>('button[data-action="dig"]')!.click());
    };
    return { container, press, steps };
  }

  it('presses on the beat pass a rising step to the action and the hint shows RHYTHM ×n', () => {
    const { container, press, steps } = setup();
    press(0);
    press(beat);
    press(beat);
    expect(steps).toEqual([0, 1, 2]);
    expect(container.querySelector('[data-rhythm]')!.textContent).toContain('RHYTHM ×2');
  });

  it('a pause drops it to zero and the hint no longer shows it', () => {
    const { container, press, steps } = setup();
    press(0);
    press(beat);
    press(rhythmBalance.windowMs.max + 1);
    expect(steps.at(-1)).toBe(0);
    expect(container.querySelector('[data-rhythm]')).toBeNull();
  });

  it('a refused press drops the rhythm', () => {
    const { press } = setup(false);
    press(0);
    press(beat);
    expect(rhythm.value).toBe(0);
  });
});

describe('the rhythm lapses on its own', () => {
  afterEach(() => {
    vi.useRealTimers();
    resetRhythm();
  });

  it('once the window passes with no press, the rhythm (and so the hint) drops to zero', async () => {
    vi.useFakeTimers();
    const { pressRhythm } = await import('../../../../src/ui/nest/rhythm');
    pressRhythm(1_000);
    pressRhythm(1_000 + beat);
    expect(rhythm.value).toBe(1);
    vi.advanceTimersByTime(rhythmBalance.windowMs.max + 2);
    expect(rhythm.value).toBe(0);
  });
});
