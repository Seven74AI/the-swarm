import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, fits, selectedTile } from '../../../../src/ui/front/MapView';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { MAP_COPY } from '../../../../src/data/content/territory';
import { testActions } from '../../helpers/actions';
import { REFUSAL_COPY } from '../../../../src/data/content/refusals';

/**
 * Story 6.4 (UX-DR44): FRONT → MAP is a grid of tile buttons. A tap selects a
 * tile and opens its peek, and never commits; the peek lists the actions open
 * for the tile with their price or reason.
 */

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const FOREST = { x: HOME.x + 1, y: HOME.y };
const MEADOW = { x: HOME.x - 1, y: HOME.y };
const FAR = { x: 0, y: 7 };

/** Home and the forest beside it claimed, a meadow next to the land, a rock far away seen. */
function colony(): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t }));
  const set = (p: { x: number; y: number }, type: TileType, claimed: boolean) => (tiles[at(p.x, p.y)] = { ...tiles[at(p.x, p.y)], type, discovered: true, claimed });
  set(HOME, TileType.EMPTY, true);
  set(FOREST, TileType.FOREST, true);
  set(MEADOW, TileType.MEADOW, false);
  set(FAR, TileType.MOUNTAIN, false);
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, resources: { ...s.resources, workers: 20, food: 1e9, wood: 1e9, nestCapacity: 1e6 } };
}

let sheets: SheetController;
const tile = (c: ParentNode, p: { x: number; y: number }) => c.querySelector<HTMLButtonElement>(`[data-tile="${at(p.x, p.y)}"]`)!;
const peek = () => document.querySelector<HTMLElement>('[data-tile-peek]');
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

function mount() {
  render(<SheetHost sheets={sheets} />);
  return render(<MapView actions={testActions()} sheets={sheets} />).container;
}

beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  gameState.value = colony();
  selectedTile.value = null;
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('MAP grid (Story 6.4)', () => {
  it('draws 64 tile buttons, each named by terrain and state, with data-x and data-y', () => {
    const c = mount();
    const tiles = c.querySelectorAll<HTMLButtonElement>('button[data-tile]');
    expect(tiles).toHaveLength(64);
    for (const t of tiles) {
      expect(t.dataset.x).toMatch(/^[0-7]$/);
      expect(t.dataset.y).toMatch(/^[0-7]$/);
      expect(t.getAttribute('aria-label')).toBeTruthy();
    }
    expect(tile(c, FOREST).getAttribute('aria-label')).toMatch(/FOREST.*CLAIMED/);
    expect(tile(c, HOME).getAttribute('aria-label')).toMatch(/HOME/);
    expect(tile(c, MEADOW).getAttribute('aria-label')).toMatch(new RegExp(MAP_COPY.states.frontier));
    const hidden = tile(c, { x: 7, y: 0 });
    expect(hidden.getAttribute('aria-label')).toMatch(new RegExp(MAP_COPY.hiddenName));
    expect(hidden.textContent).toBe('?');
    // Seen tiles draw their terrain glyph; a hidden one never names its terrain.
    expect(tile(c, FOREST).querySelector('svg')).not.toBeNull();
    expect(hidden.dataset.terrain).toBe('hidden');
  });

  it('a tap selects the tile and opens its peek, and commits nothing', () => {
    const c = mount();
    const before = gameState.value;
    act(() => tile(c, MEADOW).click());
    expect(gameState.value).toBe(before);
    expect(tile(c, MEADOW).getAttribute('aria-pressed')).toBe('true');
    expect(peek()?.dataset.tilePeek).toBe(String(at(MEADOW.x, MEADOW.y)));
  });

  it('tapping another tile retargets the peek and the selection', () => {
    const c = mount();
    act(() => tile(c, MEADOW).click());
    act(() => tile(c, FOREST).click());
    expect(peek()?.dataset.tilePeek).toBe(String(at(FOREST.x, FOREST.y)));
    expect(tile(c, MEADOW).getAttribute('aria-pressed')).toBe('false');
    expect(tile(c, FOREST).getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('[data-tile-peek]')).toHaveLength(1);
  });

  it('CLAIM sits in the peek with its price, and claims from there', () => {
    const c = mount();
    act(() => tile(c, MEADOW).click());
    const claim = peek()!.querySelector('[data-action="claim-tile"]')!;
    expect(peek()!.querySelector('[data-tile-action="claim"]')!.textContent).toMatch(/FOOD/);
    act(() => press(claim));
    expect(gameState.value.mapTiles[at(MEADOW.x, MEADOW.y)].claimed).toBe(true);
  });

  it('CLAIM says why a tile far from the land cannot be claimed', () => {
    const c = mount();
    act(() => tile(c, FAR).click());
    const claim = peek()!.querySelector('[data-action="claim-tile"]')!;
    expect(claim.getAttribute('aria-disabled')).toBe('true');
    expect(peek()!.textContent).toContain(REFUSAL_COPY.not_adjacent({}));
  });

  it("a claimed tile's peek holds its outpost stepper, which posts workers", () => {
    const c = mount();
    act(() => tile(c, FOREST).click());
    expect(peek()!.querySelector('[data-tile-action="claim"]')).toBeNull();
    const add = peek()!.querySelector('[data-tile-action="outpost"] [data-step="add"]')!;
    act(() => press(add));
    expect(gameState.value.mapTiles[at(FOREST.x, FOREST.y)].posted ?? 0).toBeGreaterThan(0);
  });

  it('closing the peek clears the selection', () => {
    const c = mount();
    act(() => tile(c, MEADOW).click());
    act(() => void sheets.dismiss());
    expect(peek()).toBeNull();
    expect(tile(c, MEADOW).getAttribute('aria-pressed')).toBe('false');
  });

  it('says SEND SCOUTS TO SEE. while only the ring round home is seen', () => {
    const s = colony();
    const ringOnly = s.mapTiles.map((t, i) => (i === at(FAR.x, FAR.y) ? { ...t, discovered: false } : t));
    gameState.value = { ...s, mapTiles: ringOnly };
    expect(mount().querySelector('[data-map-hint]')?.textContent).toBe(MAP_COPY.onlyHomeRing);
    cleanup();
    gameState.value = colony();
    expect(mount().querySelector('[data-map-hint]')).toBeNull();
  });
});

describe('the map window (Story 6.4)', () => {
  it('fits whole 44 px tiles into the space, all eight while unmeasured, at least one', async () => {
    expect(fits(0, 0)).toEqual({ cols: 8, rows: 8 });
    expect(fits(8 * 46, 8 * 46)).toEqual({ cols: 8, rows: 8 });
    expect(fits(320, 300).cols).toBeLessThan(8);
    expect(fits(10, 10)).toEqual({ cols: 1, rows: 1 });
    await fc.assert(fc.property(fc.integer({ min: 1, max: 2000 }), (w) => {
      const { cols } = fits(w, 0);
      expect(cols * 44 + (cols - 1) * 2 <= w || cols === 1).toBe(true);
    }));
  });
});
