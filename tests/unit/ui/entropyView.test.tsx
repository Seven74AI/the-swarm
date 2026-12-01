import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { gameState } from '../../../src/state/gameSignal';
import { Phase } from '../../../src/phases/phases';
import { createInitialState, type GameState } from '../../../src/state/GameState';
import { EntropyLine, EntropyMeter } from '../../../src/ui/shell/EntropyMeter';
import { DampenerCard } from '../../../src/ui/build/DampenerCard';
import { entropyBalance } from '../../../src/data/balance/entropy';
import { testActions } from '../helpers/actions';

/** Story 7.4 (UX-DR45): the entropy meter on NEST and the strip, its line on the resource sheet, the dampener's BUILD card. */

const at = (entropy: number, phase: Phase = Phase.SPACE, over: Partial<GameState> = {}): GameState => ({ ...createInitialState(), phase, entropy, ...over });
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
  gameState.value = createInitialState();
});

describe('the entropy meter', () => {
  it('is hidden at 0 and before Space', () => {
    gameState.value = at(0);
    expect(render(<EntropyMeter where="nest" />).container.querySelector('[data-entropy-meter]')).toBeNull();
    cleanup();
    gameState.value = at(50, Phase.EXPANSION);
    expect(render(<EntropyMeter where="nest" />).container.querySelector('[data-entropy-meter]')).toBeNull();
  });

  it('shows the percent as a named progressbar, warns only above 75 % and names the cut', () => {
    gameState.value = at(entropyBalance.warnAbove);
    let c = render(<EntropyMeter where="nest" />).container;
    const bar = c.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-label')).toBe('Entropy');
    expect(bar.getAttribute('aria-valuenow')).toBe(String(entropyBalance.warnAbove));
    expect(c.querySelector('[data-entropy-meter]')!.hasAttribute('data-warn')).toBe(false);
    expect(c.querySelector('[data-entropy-cut]')!.textContent).toMatch(/PRODUCTION −\d+%/);
    cleanup();
    gameState.value = at(entropyBalance.warnAbove + 1);
    c = render(<EntropyMeter where="nest" />).container;
    expect(c.querySelector('[data-entropy-meter]')!.hasAttribute('data-warn')).toBe(true);
  });

  it('under the strip it is one short line with the percent and the warn', () => {
    gameState.value = at(entropyBalance.warnAbove + 1);
    const c = render(<EntropyMeter where="strip" />).container;
    const line = c.querySelector('[data-entropy-meter="strip"]')!;
    expect(line.textContent).toBe(`ENTROPY ${entropyBalance.warnAbove + 1}%`);
    expect(line.hasAttribute('data-warn')).toBe(true);
    expect(line.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('the resource sheet line says what it does to every production rate', () => {
    gameState.value = at(60);
    expect(render(<EntropyLine />).container.querySelector('[data-entropy-line]')!.textContent).toMatch(/EVERY PRODUCTION RATE −\d+%/);
  });
});

describe('the dampener card', () => {
  it('shows its price, builds through the action, and says why when it cannot', () => {
    const rich = at(10, Phase.SPACE);
    gameState.value = { ...rich, resources: { ...rich.resources, voidCrystals: 1e6, stone: 1e6 } };
    const c = render(<DampenerCard build={() => testActions().buildDampener()} />).container;
    act(() => press(c.querySelector('[data-action="build-dampener"]')!));
    expect(gameState.value.entropyDampener.level).toBe(1);
    act(() => void (gameState.value = { ...gameState.value, resources: { ...gameState.value.resources, voidCrystals: 0 } }));
    const btn = c.querySelector('[data-action="build-dampener"]')!;
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    // Story 12.3: the reason names what is missing.
    expect(btn.textContent!.toLowerCase()).toMatch(/needs [\d\s\u00a0\u202f]+ more/);
  });
});
