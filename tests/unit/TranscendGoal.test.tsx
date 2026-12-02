/**
 * Story 7.7 (FR51, UX-DR46): Transcendence's goal is on NEST. The guard is
 * the space resources; it is unmet with any one of them short, records no
 * victory, and once met NEST's primary reads `> TRANSCEND`.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { signal } from '@preact/signals-core';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { SPACE_TO_TRANSCENDENCE, conditionMet, goalFor } from '../../src/phases/transitions';
import { EventBus } from '../../src/engine/EventBus';
import { createTabShell } from '../../src/ui/shell/tabShell';
import { Shell } from '../../src/ui/shell/Shell';
import { GoalMeter } from '../../src/ui/shell/GoalMeter';
import { gameState } from '../../src/state/gameSignal';
import { createSheetController } from '../../src/ui/shell/SheetController';
import { SheetHost } from '../../src/ui/shell/SheetHost';

/** The full meter with its sheets, its peek opened (Story 12.8: the conditions live in the peek). */
function openMeter(): { container: HTMLElement } {
  const sheets = createSheetController();
  render(
    <>
      <GoalMeter sheets={sheets} />
      <SheetHost sheets={sheets} />
    </>,
  );
  const open = document.querySelector<HTMLElement>('[data-goal-open]');
  // The meter always has its button while there is a goal: no button is a failure, not a skip.
  expect(open, 'the meter opens its conditions').not.toBeNull();
  act(() => open!.click());
  return { container: document.body };
}


const SPACE_KEYS = ['voidCrystals', 'antimatter', 'darkMatter'] as const;

function withStocks(fill: (k: (typeof SPACE_KEYS)[number], target: number) => number): GameState {
  const s = { ...createInitialState(), phase: Phase.SPACE };
  const resources = { ...s.resources };
  for (const c of SPACE_TO_TRANSCENDENCE.conditions) resources[c.id as (typeof SPACE_KEYS)[number]] = fill(c.id as (typeof SPACE_KEYS)[number], c.target(s));
  return { ...s, resources };
}

const met = (s: GameState) => SPACE_TO_TRANSCENDENCE.conditions.every((c) => conditionMet(c, s));

afterEach(() => {
  cleanup();
  gameState.value = createInitialState();
});

describe('the Transcendence guard (Story 7.7)', () => {
  it('is Space’s goal and counts exactly the three space resources', () => {
    expect(goalFor(Phase.SPACE)).toBe(SPACE_TO_TRANSCENDENCE);
    expect(SPACE_TO_TRANSCENDENCE.to).toBe(Phase.TRANSCENDENCE);
    expect(SPACE_TO_TRANSCENDENCE.conditions.map((c) => c.id).sort()).toEqual([...SPACE_KEYS].sort());
  });

  it('is met with every one at its target, and unmet with any one short', () => {
    expect(met(withStocks((_, t) => t))).toBe(true);
    for (const short of SPACE_KEYS) expect(met(withStocks((k, t) => (k === short ? t - 1 : t))), short).toBe(false);
  });

  it('entering Transcendence records no victory (Story 6.9: the victory is Expansion’s)', () => {
    const s = withStocks((_, t) => t);
    expect(SPACE_TO_TRANSCENDENCE.onEnter!(s, new EventBus()).victoryAchieved).toBe(s.victoryAchieved);
  });
});

describe('NEST shows the final goal (Story 7.7, UX-DR46)', () => {
  it('one row per condition, marked as the final goal', () => {
    gameState.value = withStocks((_, t) => Math.floor(t / 2));
    const c = openMeter().container;
    expect(c.querySelector('[data-goal-meter="full"]')!.hasAttribute('data-goal-final')).toBe(true);
    expect([...c.querySelectorAll<HTMLElement>('[data-condition]')].map((r) => r.dataset.condition).sort()).toEqual([...SPACE_KEYS].sort());
  });

  it('an earlier goal is not marked final', () => {
    gameState.value = { ...createInitialState(), phase: Phase.COLONY };
    const c = openMeter().container;
    expect(c.querySelector('[data-goal-meter="full"]')!.hasAttribute('data-goal-final')).toBe(false);
  });

  it('once met, NEST’s primary reads TRANSCEND in Space and CONTINUE before it', () => {
    for (const [phase, verb] of [[Phase.SPACE, 'TRANSCEND'], [Phase.EXPANSION, 'CONTINUE']] as const) {
      const shell = createTabShell({ phase: signal(phase), affordable: signal(''), goalMet: signal(true) });
      const view = render(<Shell shell={shell} onContinue={vi.fn(() => ({ ok: true as const }))} />);
      expect(view.container.querySelector('[data-action="continue"]')!.textContent).toContain(verb);
      cleanup();
    }
  });
});
