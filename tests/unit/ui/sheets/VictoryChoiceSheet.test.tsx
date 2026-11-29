import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { createInitialState } from '../../../../src/state/GameState';
import { openVictoryChoice } from '../../../../src/ui/sheets/VictoryChoiceSheet';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { testActions } from '../../helpers/actions';

/** Story 6.11 (FR51, FR28): after the ending, PRESTIGE NOW or KEEP PLAYING. */

let sheets: SheetController;
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  gameState.value = { ...createInitialState(), phase: Phase.SPACE, victoryAchieved: true, prestige: { ...createInitialState().prestige, totalFoodProduced: 5e6 } };
  render(<SheetHost sheets={sheets} />);
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

const sheet = () => document.querySelector('[data-victory-choice]');

describe('the victory choice (Story 6.11)', () => {
  it('offers PRESTIGE NOW with the legacy points this run earned, and KEEP PLAYING', () => {
    act(() => void openVictoryChoice(sheets, testActions()));
    expect(sheet()).not.toBeNull();
    expect(sheet()!.querySelector('[data-action="prestige-now"]')!.textContent).toMatch(/\+\d/);
    expect(sheet()!.querySelector('[data-action="keep-playing"]')).not.toBeNull();
  });

  it('KEEP PLAYING closes it and leaves the colony in Space', () => {
    act(() => void openVictoryChoice(sheets, testActions()));
    act(() => press(sheet()!.querySelector('[data-action="keep-playing"]')!));
    expect(sheet()).toBeNull();
    expect(gameState.value.phase).toBe(Phase.SPACE);
  });

  it('PRESTIGE NOW starts a new queen, the victory kept as a record', () => {
    const before = gameState.value.prestige.count;
    act(() => void openVictoryChoice(sheets, testActions()));
    act(() => press(sheet()!.querySelector('[data-action="prestige-now"]')!));
    expect(gameState.value.prestige.count).toBe(before + 1);
    expect(gameState.value.victoryAchieved).toBe(true);
    expect(gameState.value.phase).not.toBe(Phase.SPACE);
    expect(sheet()).toBeNull();
  });
});
