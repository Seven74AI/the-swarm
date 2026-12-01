import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { StarsView, selectedPlanet } from '../../../../src/ui/front/StarsView';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { forayBalance } from '../../../../src/data/balance/forays';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { testActions } from '../../helpers/actions';
import { REFUSAL_COPY } from '../../../../src/data/content/refusals';

/** Story 10.4: FORAY in a planet's peek on STARS sends a crew to near space from the same pool. */

const HOME = territoryBalance.home;
const MEADOW = (HOME.y) * 8 + HOME.x + 1;

function inSpace(level = 1): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  tiles[HOME.y * 8 + HOME.x] = { ...tiles[HOME.y * 8 + HOME.x], claimed: true, discovered: true };
  tiles[MEADOW] = { ...tiles[MEADOW], type: TileType.MEADOW, claimed: true, discovered: true, posted: 12 };
  return { ...s, phase: Phase.SPACE, mapTiles: tiles, spaceship: { ...s.spaceship, level }, resources: { ...s.resources, workers: 100 } };
}

let sheets: SheetController;
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};
beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  gameState.value = inSpace();
  selectedPlanet.value = null;
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});
const openPeek = (name: string) => {
  render(<SheetHost sheets={sheets} />);
  const c = render(<StarsView actions={testActions()} sheets={sheets} />).container;
  act(() => c.querySelector<HTMLButtonElement>(`[data-planet="${name}"]`)!.click());
};

describe('FORAY to near space in a planet’s peek (Story 10.4)', () => {
  it('shows what it brings and its risk; SEND spends a charge from the shared pool', () => {
    openPeek('MARS');
    const action = document.querySelector('[data-planet-action="foray"]')!;
    expect(action.textContent).toMatch(/ANTIMATTER/);
    expect(action.textContent).toMatch(/RISK \d+%/);
    act(() => press(action.querySelector('[data-action="send-space-foray"]')!));
    expect(gameState.value.forays.charges).toBe(forayBalance.maxCharges - 1);
    expect(gameState.value.forays.out).toMatchObject({ planet: 'MARS' });
  });

  it('without the ship it says why', () => {
    gameState.value = inSpace(0);
    openPeek('MARS');
    const send = document.querySelector('[data-action="send-space-foray"]')!;
    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('[data-planet-action="foray"]')!.textContent).toContain(REFUSAL_COPY.locked({ what: 'a ship' }));
  });
});
