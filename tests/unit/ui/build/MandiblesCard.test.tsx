import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { MandiblesCard } from '../../../../src/ui/build/MandiblesCard';
import { mandibleBalance } from '../../../../src/data/balance/mandibles';
import { getMandibleCost } from '../../../../src/systems/Dig';
import { makeState } from '../../helpers/makeState';
import { testActions } from '../../helpers/actions';
import { selectAffordableKeys } from '../../../../src/state/selectors';

/** Story 9.19 (FR67): the sharper mandibles card on BUILD, beside auto-dig. */
const initial = gameState.value;
const M = mandibleBalance;
const colony = (roomsByHand: number, stone: number, mandibles = 0) =>
  makeState({
    phase: Phase.COLONY,
    resources: { stone, workers: 3 },
    dig: { roomsDug: roomsByHand, progress: 0, carry: 0, roomsByHand, auto: false, mandibles },
  });

describe('MandiblesCard', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });
  const card = (root: ParentNode) => root.querySelector<HTMLElement>('[data-mandibles]');
  const buy = (root: ParentNode) => card(root)!.querySelector<HTMLButtonElement>('[data-action="buy-mandibles"]')!;

  it('is absent until enough rooms were opened by hand', () => {
    gameState.value = colony(M.offerAfterRooms - 1, 1_000_000);
    expect(card(render(<MandiblesCard buy={() => ({ ok: true })} />).container)).toBeNull();
  });

  it('states its effect per press and its stone price, disabled while unaffordable', () => {
    gameState.value = colony(M.offerAfterRooms, 0);
    const { container } = render(<MandiblesCard buy={() => ({ ok: true })} />);
    expect(card(container)!.textContent).toContain(`+${M.perLevel} PER PRESS`);
    expect(card(container)!.querySelector('.card__cost')!.textContent).not.toBe('');
    expect(buy(container).getAttribute('aria-disabled')).toBe('true');
  });

  it('BUY goes through the action and the next level is offered; the last level reads MAX', () => {
    gameState.value = colony(M.offerAfterRooms, getMandibleCost(0).stone);
    const actions = testActions();
    const { container } = render(<MandiblesCard buy={() => actions.buyMandibles()} />);
    act(() => buy(container).click());
    expect(gameState.value.dig.mandibles).toBe(1);
    act(() => {
      gameState.value = colony(M.offerAfterRooms, 1_000_000, M.maxLevel);
    });
    expect(card(container)!.querySelector('.card__cost')!.textContent).toBe('MAX');
    expect(buy(container).getAttribute('aria-disabled')).toBe('true');
  });

  it('marks BUILD when affordable (tab dot)', () => {
    gameState.value = colony(M.offerAfterRooms, getMandibleCost(0).stone);
    expect(selectAffordableKeys.value.split('|')).toContain('building_panel:mandibles');
  });
});
