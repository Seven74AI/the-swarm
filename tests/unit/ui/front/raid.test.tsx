import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, selectedTile } from '../../../../src/ui/front/MapView';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { enemyCardTitle } from '../../../../src/data/content/enemies';
import { nestEnemy } from '../../../../src/systems/Raids';
import { testActions } from '../../helpers/actions';

/** Story 6.6: RAID in an enemy nest's peek, with its enemy shown first; after it, the battle summary. */

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const NEST = at(HOME.x + 1, HOME.y);

function colony(soldiers: number): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, type: TileType.MEADOW, discovered: true, claimed: t.x === HOME.x && t.y === HOME.y }));
  tiles[NEST] = { ...tiles[NEST], type: TileType.ENEMY_NEST };
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, combatSoldiers: soldiers, resources: { ...s.resources, food: 1e6, wood: 1e6 } };
}

let sheets: SheetController;
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  selectedTile.value = null;
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

function openNest(onRaid = vi.fn()) {
  render(<SheetHost sheets={sheets} />);
  const c = render(<MapView actions={testActions()} sheets={sheets} onRaid={onRaid} />).container;
  act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${NEST}"]`)!.click());
  return onRaid;
}

describe('RAID in a nest’s peek (Story 6.6)', () => {
  it('shows the nest’s enemy and trait and the read of the fight, and offers no CLAIM', () => {
    gameState.value = colony(10);
    openNest();
    const raid = document.querySelector('[data-tile-action="raid"]')!;
    expect(raid.querySelector('[data-raid-enemy]')!.textContent).toContain(enemyCardTitle(nestEnemy(gameState.value, NEST).type));
    expect(raid.querySelector('[data-raid-matchup]')).not.toBeNull();
    expect(document.querySelector('[data-tile-action="claim"]')).toBeNull();
  });

  it('RAID fights, hands the result to the map’s host, and a won raid claims the tile', () => {
    gameState.value = colony(5_000);
    const onRaid = openNest();
    act(() => press(document.querySelector('[data-action="raid-nest"]')!));
    expect(onRaid).toHaveBeenCalledTimes(1);
    const [result] = onRaid.mock.calls[0];
    expect(['victory', 'defeat', 'draw']).toContain(result.outcome);
    expect(gameState.value.mapTiles[NEST].claimed).toBe(result.victory);
  });

  it('with no soldiers RAID says why', () => {
    gameState.value = colony(0);
    openNest();
    expect(document.querySelector('[data-action="raid-nest"]')!.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('[data-tile-action="raid"]')!.textContent).toMatch(/no soldiers/);
  });
});
