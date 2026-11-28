import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { BuildingCards } from '../../../../src/ui/build/BuildingCards';
import { makeState } from '../../helpers/makeState';
import { testActions } from '../../helpers/actions';

/** Story 9.24 (FR69): the mess hall's card offers who starves first once it is built. */
const initial = gameState.value;
const combat = (level: number) => makeState({ phase: Phase.COMBAT, buildings: { mess_hall: { level } } });

describe('the starve-order choice', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('is absent before the mess hall is built', () => {
    gameState.value = combat(0);
    const { container } = render(<BuildingCards buy={() => ({ ok: true })} setStarveOrder={() => ({ ok: true })} />);
    expect(container.querySelector('[data-building="mess_hall"]')).not.toBeNull();
    expect(container.querySelector('[data-starve-orders]')).toBeNull();
  });

  it('once built, shows three options with the one in force pressed; a press goes through the action', () => {
    gameState.value = combat(1);
    const actions = testActions();
    const { container } = render(<BuildingCards buy={() => ({ ok: true })} setStarveOrder={(o) => actions.setStarveOrder(o)} />);
    const opts = [...container.querySelectorAll<HTMLButtonElement>('button[data-starve-order]')];
    expect(opts.length).toBe(3);
    expect(opts.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.starveOrder)).toEqual(['as_they_come']);
    act(() => container.querySelector<HTMLButtonElement>('button[data-starve-order="soldiers_first"]')!.click());
    expect(gameState.value.starvation.order).toBe('soldiers_first');
    expect(container.querySelector('button[data-starve-order="soldiers_first"]')!.getAttribute('aria-pressed')).toBe('true');
  });
});
