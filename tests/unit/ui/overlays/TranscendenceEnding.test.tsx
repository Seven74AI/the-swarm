import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { TranscendenceEnding, TRANSCENDENCE_TIMES, bindTranscendence } from '../../../../src/ui/overlays/TranscendenceEnding';
import { TRANSCENDENCE_COPY, TRANSCENDENCE_LINES } from '../../../../src/data/content/finale';
import { transcendenceEndingBalance } from '../../../../src/data/balance/finale';
import { createOverlayController } from '../../../../src/ui/shell/OverlayController';

/** Story 7.8 (FR51, UX-DR46): the Transcendence ending. */

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const root = (c: Element) => c.querySelector('[data-overlay="transcendence"]')!;
const stage = (c: Element) => root(c).getAttribute('data-stage');
const lines = (c: Element) => [...c.querySelectorAll('[data-transcend-line]')].map((l) => l.textContent);

describe('the Transcendence ending (Story 7.8)', () => {
  it('plays in at most 5 minutes: the colony breaks into characters and scatters, then the lines end on THE SWARM IS EVERYWHERE NOW.', () => {
    expect(TRANSCENDENCE_TIMES.end).toBeLessThanOrEqual(transcendenceEndingBalance.maxMs);
    expect(TRANSCENDENCE_LINES[TRANSCENDENCE_LINES.length - 1]).toBe('THE SWARM IS EVERYWHERE NOW.');
    const done = vi.fn();
    const c = render(<TranscendenceEnding reducedMotion={false} done={done} />).container;
    expect(stage(c)).toBe('hold');
    expect(c.querySelectorAll('[data-transcend-char]').length).toBe([...TRANSCENDENCE_COPY.colony].length);
    expect(lines(c)).toEqual([TRANSCENDENCE_LINES[0]]);
    act(() => void vi.advanceTimersByTime(TRANSCENDENCE_TIMES.scatter));
    expect(stage(c)).toBe('scatter');
    act(() => void vi.advanceTimersByTime(TRANSCENDENCE_TIMES.lines - TRANSCENDENCE_TIMES.scatter));
    expect(stage(c)).toBe('lines');
    act(() => void vi.advanceTimersByTime(TRANSCENDENCE_TIMES.end - TRANSCENDENCE_TIMES.lines));
    expect(stage(c)).toBe('end');
    expect(lines(c)).toEqual([...TRANSCENDENCE_LINES]);
    expect(done).not.toHaveBeenCalled();
    fireEvent.click(c.querySelector('[data-action="end-transcendence"]')!);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('each character flies its own way, the same every time', () => {
    const a = render(<TranscendenceEnding reducedMotion={false} done={() => {}} />).container;
    const flights = (c: Element) => [...c.querySelectorAll<HTMLElement>('[data-transcend-char]')].map((e) => `${e.style.getPropertyValue('--dx')},${e.style.getPropertyValue('--dy')}`);
    const first = flights(a);
    expect(new Set(first).size).toBe(first.length);
    cleanup();
    expect(flights(render(<TranscendenceEnding reducedMotion={false} done={() => {}} />).container)).toEqual(first);
  });

  it('SKIP, after its first line, jumps to the last frame; a key closes it from there', () => {
    const done = vi.fn();
    const c = render(<TranscendenceEnding reducedMotion={false} done={done} />).container;
    expect(lines(c).length).toBeGreaterThan(0);
    fireEvent.click(c.querySelector('[data-transcend-skip]')!);
    expect(stage(c)).toBe('end');
    act(() => void fireEvent.keyDown(window, { key: 'Enter' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('under reduced motion it is a still frame of every line', () => {
    const c = render(<TranscendenceEnding reducedMotion={true} done={() => {}} />).container;
    expect(stage(c)).toBe('end');
    expect(root(c).hasAttribute('data-reduced')).toBe(true);
    expect(lines(c)).toEqual([...TRANSCENDENCE_LINES]);
  });

  it('is a named modal dialog in the Transcendence palette, its scene hidden from assistive tech', () => {
    const c = render(<TranscendenceEnding reducedMotion={false} done={() => {}} />).container;
    expect(root(c).getAttribute('role')).toBe('dialog');
    expect(root(c).getAttribute('aria-modal')).toBe('true');
    expect(root(c).getAttribute('aria-label')).toBe(TRANSCENDENCE_COPY.title);
    expect(root(c).getAttribute('data-palette')).toBe('transcendence');
    expect(c.querySelector('.transcend__scene')!.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('bindTranscendence (Story 7.8)', () => {
  it('plays on each commit into Transcendence, after the event (AR18), holds the overlay layer, then opens LEGACY', async () => {
    const overlays = createOverlayController();
    let after = 0;
    const listeners: (() => void)[] = [];
    bindTranscendence({
      overlays,
      reducedMotion: signal(false),
      afterEnd: () => void after++,
      onTranscend: (run) => {
        listeners.push(run);
        return () => {};
      },
    });
    listeners.forEach((l) => l());
    expect(overlays.active.value).toBeNull();
    await Promise.resolve();
    expect(overlays.active.value?.kind).toBe('transcendence');
    expect(overlays.held.value).toBe(true);
    overlays.end(overlays.active.value!.id);
    expect(after).toBe(1);
    // A loop: the next Transcendence earns its ending too.
    listeners.forEach((l) => l());
    await Promise.resolve();
    expect(overlays.active.value?.kind).toBe('transcendence');
  });
});
