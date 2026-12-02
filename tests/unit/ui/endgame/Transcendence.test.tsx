import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { createInitialState } from '../../../../src/state/GameState';
import { Transcendence } from '../../../../src/ui/endgame/Transcendence';
import { formatFull } from '../../../../src/utils/format';
import { Phase } from '../../../../src/phases/phases';

/**
 * Story 1.36: the Transcendence status on NEST, a Preact view replacing the
 * legacy TranscendencePanel (Epic 7 builds the real ending).
 */
describe('Transcendence', () => {
  beforeEach(() => {
    gameState.value = createInitialState();
  });
  afterEach(() => cleanup());

  const set = (patch: Partial<ReturnType<typeof createInitialState>>) =>
    act(() => {
      gameState.value = { ...gameState.value, ...patch };
    });

  it('names itself and says the stars are still out of reach before Transcendence, victory or not (Story 6.9)', () => {
    const c = render(<Transcendence />).container;
    set({ victoryAchieved: true });
    expect(c.textContent).toContain('TRANSCENDENCE');
    expect(c.textContent).toContain('THE STARS ARE STILL OUT OF REACH');
    expect(c.textContent).not.toContain('THE SWARM TRANSCENDS');
  });

  it('says the swarm transcends once it reaches Transcendence', () => {
    const c = render(<Transcendence />).container;
    set({ phase: Phase.TRANSCENDENCE });
    expect(c.textContent).toContain('THE SWARM TRANSCENDS.');
  });

  it('shows the legacy stats, following the prestige data', () => {
    const c = render(<Transcendence />).container;
    expect(c.textContent).toContain('LEGACY STATS');
    for (const label of ['PRESTIGE COUNT', 'LEGACY POINTS', 'LIFETIME FOOD']) expect(c.textContent).toContain(label);
    const prestige = { ...gameState.value.prestige, count: 3, legacyPoints: 12345, totalFoodProduced: 98765 };
    set({ prestige });
    const value = (label: string) =>
      [...c.querySelectorAll('.stat-row')].find((r) => r.textContent?.includes(label))?.querySelector('.stat-value')?.textContent;
    expect(value('PRESTIGE COUNT')).toBe('3');
    expect(value('LEGACY POINTS')).toBe(formatFull(12345));
    expect(value('LIFETIME FOOD')).toBe(formatFull(98765));
  });
});

describe('Transcendence on NEST is one line until opened (Story 12.8)', () => {
  afterEach(cleanup);

  it('is a heading with a button: closed, its words are hidden; opened, they show', () => {
    const c = render(<Transcendence />).container;
    const heading = c.querySelector('h2')!;
    const toggle = heading.querySelector<HTMLButtonElement>('button[aria-expanded]')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const body = c.querySelector<HTMLElement>(`#${toggle.getAttribute('aria-controls')}`)!;
    expect(body.hidden).toBe(true);
    act(() => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(body.hidden).toBe(false);
    expect(body.textContent).toContain('LEGACY STATS');
  });
});
