/**
 * Story 12.9 (#645): the tile peek reads its yield as `+0.5/S WOOD · PER WORKER`
 * (a separator, no bare `A WORKER`), and its header names the tile exactly as
 * the map's tile button does.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, selectedTile } from '../../../../src/ui/front/MapView';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { testActions } from '../../helpers/actions';

const HOME = territoryBalance.home;

function expansion(): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, type: TileType.FOREST, discovered: true, claimed: t.x === HOME.x && t.y === HOME.y }));
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles };
}

let sheets: SheetController;
beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  selectedTile.value = null;
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  selectedTile.value = null;
  vi.useRealTimers();
});

function openPeek(index: number): { tile: HTMLButtonElement; peek: HTMLElement } {
  gameState.value = expansion();
  render(<SheetHost sheets={sheets} />);
  const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
  const tile = c.querySelector<HTMLButtonElement>(`[data-tile="${index}"]`)!;
  act(() => tile.click());
  const peek = document.querySelector<HTMLElement>(`[data-tile-peek="${index}"]`);
  expect(peek).not.toBeNull();
  return { tile, peek: peek! };
}

/** A discovered forest next to home: it has a yield. */
const NEXT_TO_HOME = HOME.y * 8 + HOME.x + 1;

describe('the tile peek in the shell register (Story 12.9)', () => {
  it('reads its yield as +N/S RESOURCE · PER WORKER', () => {
    const { peek } = openPeek(NEXT_TO_HOME);
    const yieldText = peek.querySelector('[data-tile-fact="yield"]')!.textContent ?? '';
    expect(yieldText).toMatch(/^\+[\d.]+\/S [A-Z]+ · PER WORKER$/);
    expect(yieldText).not.toMatch(/ A WORKER/);
  });

  it('names the tile in its header the way the map names its button', () => {
    const { tile, peek } = openPeek(NEXT_TO_HOME);
    const header = peek.querySelector('.sheet__header, [data-sheet-header]')?.textContent?.trim() ?? '';
    const mapName = (tile.getAttribute('aria-label') ?? '').split(',').slice(0, 2).join(',');
    expect(mapName).toMatch(/^[A-Z]+ \d+,\d+$/);
    expect(header.startsWith(mapName)).toBe(true);
  });
});
