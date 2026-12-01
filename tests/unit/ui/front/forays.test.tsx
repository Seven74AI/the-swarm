import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, selectedTile } from '../../../../src/ui/front/MapView';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { forayBalance } from '../../../../src/data/balance/forays';
import { sendForay } from '../../../../src/systems/Forays';
import { EventBus } from '../../../../src/engine/EventBus';
import { EventLog } from '../../../../src/ui/log/EventLog';
import { testActions } from '../../helpers/actions';
import { REFUSAL_COPY } from '../../../../src/data/content/refusals';

/** Story 10.3 (UX-DR45): FORAY in a claimed tile's peek, its trip on the map, the pool on MAP, the return line. */

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const MEADOW = at(HOME.x + 1, HOME.y);

function colony(posted = 12, charges: number = forayBalance.maxCharges): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, type: TileType.FOREST, discovered: true, claimed: false }));
  tiles[at(HOME.x, HOME.y)] = { ...tiles[at(HOME.x, HOME.y)], claimed: true };
  tiles[MEADOW] = { ...tiles[MEADOW], type: TileType.MEADOW, claimed: true, posted };
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, resources: { ...s.resources, workers: 100 }, forays: { charges, refillMs: 0, out: null } };
}

let sheets: SheetController;
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};
const open = (index: number) => {
  render(<SheetHost sheets={sheets} />);
  const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
  act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${index}"]`)!.click());
  return c;
};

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

describe('FORAY in the peek (Story 10.3)', () => {
  it('a worked outpost offers FORAY with its loot, risk and charges; SEND spends a charge', () => {
    open(MEADOW);
    const action = document.querySelector('[data-tile-action="foray"]')!;
    expect(action).not.toBeNull();
    expect(action.textContent).toMatch(/FOOD/);
    expect(action.textContent).toMatch(/RISK \d+%/);
    expect(action.textContent).toMatch(/CHARGES?/);
    act(() => press(action.querySelector('[data-party="foray"] [data-step="add"]')!));
    act(() => press(action.querySelector('[data-action="send-foray"]')!));
    const s = gameState.value;
    expect(s.forays.charges).toBe(forayBalance.maxCharges - 1);
    expect(s.forays.out).toMatchObject({ target: MEADOW, party: 2 });
  });

  it('says why it can’t go: no charge, or one already out', () => {
    gameState.value = colony(12, 0);
    open(MEADOW);
    const send = document.querySelector('[data-action="send-foray"]')!;
    expect(send.getAttribute('aria-disabled')).toBe('true');
    const text = document.querySelector('[data-tile-action="foray"]')!.textContent!;
    expect(text.toLowerCase()).toMatch(/no charge/);
    // The plan stays in view while SEND says why.
    expect(text).toMatch(/RISK \d+%/);
    cleanup();
    document.body.replaceChildren();
    gameState.value = sendForay(colony(), MEADOW, 1);
    open(MEADOW);
    expect(document.querySelector('[data-tile-action="foray"]')!.textContent).toContain(REFUSAL_COPY.already_running({}));
  });

  it('home and unclaimed land offer no FORAY', () => {
    open(at(HOME.x, HOME.y));
    expect(document.querySelector('[data-tile-action="foray"]')).toBeNull();
  });
});

describe('the pool and the trip on MAP (Story 10.3)', () => {
  it('MAP shows the charges and when the next one comes', () => {
    gameState.value = { ...colony(12, 2), forays: { charges: 2, refillMs: Math.floor(forayBalance.refillMs / 2), out: null } };
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    const pool = c.querySelector('[data-foray-pool]')!;
    expect(pool.textContent).toMatch(new RegExp(`FORAYS 2 OF ${forayBalance.maxCharges}`));
    expect(pool.textContent).toMatch(/NEXT IN/);
  });

  it('the tile a foray left shows its trip', () => {
    gameState.value = sendForay(colony(), MEADOW, 3);
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    const tile = c.querySelector(`[data-tile="${MEADOW}"]`)!;
    expect(tile.getAttribute('data-foray-out')).not.toBeNull();
    expect(tile.querySelector('[data-foray-progress]')).not.toBeNull();
    expect(tile.getAttribute('aria-label')).toMatch(/FORAY OUT/);
    // Only the tile it left shows it.
    expect(c.querySelectorAll('[data-foray-out]')).toHaveLength(1);
  });
});

describe('the return line (Story 10.3)', () => {
  it('writes one terse line with the loot and any losses', () => {
    const bus = new EventBus();
    const log = new EventLog(bus);
    bus.emit('foray_return', { target: MEADOW, destination: 'MEADOW 5,4', party: 5, lost: 2, result: 'partial', loot: { food: 300 } });
    const text = log.entries().map((e) => e.message).join('\n');
    expect(text).toMatch(/THE FORAY COMES HOME TO MEADOW 5,4/);
    expect(text).toMatch(/300 FOOD/);
    expect(text).toMatch(/SHORT 2 WORKERS/);
    log.destroy();
  });
});
