import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { ReinforceCard } from '../../../../src/ui/build/ReinforceCard';
import { reinforceBalance } from '../../../../src/data/balance/reinforce';
import { getReinforceCost } from '../../../../src/systems/Reinforce';
import { makeState } from '../../helpers/makeState';
import { testActions } from '../../helpers/actions';
import { selectAffordableKeys } from '../../../../src/state/selectors';

/** Story 9.21 (FR67): the reinforced rooms card on BUILD, beside the mandibles. */
const initial = gameState.value;
const M = reinforceBalance;
const crowded = true;
const colony = (crowded: boolean, stone: number, reinforced = 0) =>
  makeState({
    phase: Phase.COLONY,
    resources: { stone, workers: 3 },
    dig: { roomsDug: 10, progress: 0, carry: 0, roomsByHand: 10, auto: false, mandibles: 0, reinforced, crowdedThisRun: crowded },
  });

describe('ReinforceCard', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });
  const card = (root: ParentNode) => root.querySelector<HTMLElement>('[data-reinforce]');
  const buy = (root: ParentNode) => card(root)!.querySelector<HTMLButtonElement>('[data-action="reinforce-rooms"]')!;

  it('is absent until the nest has been crowded this run', () => {
    gameState.value = colony(false, 1_000_000);
    expect(card(render(<ReinforceCard buy={() => ({ ok: true })} />).container)).toBeNull();
  });

  it('states its room-space effect and its stone price, disabled while unaffordable', () => {
    gameState.value = colony(crowded, 0);
    const { container } = render(<ReinforceCard buy={() => ({ ok: true })} />);
    expect(card(container)!.textContent).toContain(`+${M.perLevel}% ROOM SPACE`);
    expect(card(container)!.querySelector('.card__cost')!.textContent).not.toBe('');
    expect(buy(container).getAttribute('aria-disabled')).toBe('true');
  });

  it('BUY goes through the action and the next level is offered; the last level reads MAX', () => {
    gameState.value = colony(crowded, getReinforceCost(0).stone);
    const actions = testActions();
    const { container } = render(<ReinforceCard buy={() => actions.reinforceRooms()} />);
    act(() => buy(container).click());
    expect(gameState.value.dig.reinforced).toBe(1);
    act(() => {
      gameState.value = colony(crowded, 1_000_000, M.maxLevel);
    });
    expect(card(container)!.querySelector('.card__cost')!.textContent).toBe('MAX');
    expect(buy(container).getAttribute('aria-disabled')).toBe('true');
  });

  it('marks BUILD when affordable (tab dot)', () => {
    gameState.value = colony(crowded, getReinforceCost(0).stone);
    expect(selectAffordableKeys.value.split('|')).toContain('building_panel:reinforce');
  });
});
