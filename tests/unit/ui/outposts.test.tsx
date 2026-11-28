import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../src/state/gameSignal';
import { Phase } from '../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../src/state/GameState';
import { WorkersTab } from '../../../src/ui/wrkr/WorkersTab';
import { territoryBalance } from '../../../src/data/balance/territory';
import { testActions } from '../helpers/actions';
import { visibleText } from '../helpers/a11y';

/** Story 6.3: WRKR's outposts line (the outpost stepper is in the tile's peek, Story 6.4: MapView.test.tsx). */

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const FOREST = { x: HOME.x + 1, y: HOME.y };

function colony(phase: Phase = Phase.EXPANSION, workers = 10): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  tiles[at(HOME.x, HOME.y)] = { ...tiles[at(HOME.x, HOME.y)], type: TileType.MEADOW, discovered: true, claimed: true };
  tiles[at(FOREST.x, FOREST.y)] = { ...tiles[at(FOREST.x, FOREST.y)], type: TileType.FOREST, discovered: true, claimed: true };
  return { ...s, phase, mapTiles: tiles, resources: { ...s.resources, workers, food: 1e6, nestCapacity: 1e6 } };
}

const tap = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

beforeEach(() => {
  vi.useFakeTimers();
  gameState.value = colony();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WRKR's outposts line (Story 6.3)", () => {
  it('reads OUTPOSTS <n> WORKERS ON <n> TILES from Expansion on, and opens MAP', () => {
    const s = colony();
    const tiles = s.mapTiles.map((t, i) => (i === at(FOREST.x, FOREST.y) ? { ...t, posted: 3 } : t));
    gameState.value = { ...s, mapTiles: tiles };
    const onOpenMap = vi.fn();
    const c = render(<WorkersTab actions={testActions()} onOpenMap={onOpenMap} />).container;
    const line = c.querySelector('[data-outposts]')!;
    expect(line.textContent).toBe('OUTPOSTS 3 WORKERS ON 1 TILES');
    (line.querySelector('[data-action="open-map"]') as HTMLButtonElement).click();
    expect(onOpenMap).toHaveBeenCalledTimes(1);
  });

  it('is absent before Expansion', () => {
    gameState.value = colony(Phase.COMBAT);
    const c = render(<WorkersTab actions={testActions()} />).container;
    expect(c.querySelector('[data-outposts]')).toBeNull();
  });
});
