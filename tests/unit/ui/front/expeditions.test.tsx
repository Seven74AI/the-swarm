import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { signal } from '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, selectedTile } from '../../../../src/ui/front/MapView';
import { ExpeditionsSection, MapPrimary } from '../../../../src/ui/front/ExpeditionsSection';
import { ExpeditionResultSheet } from '../../../../src/ui/sheets/ExpeditionResultSheet';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { launchExpedition, MAX_ACTIVE_EXPEDITIONS } from '../../../../src/systems/ExpeditionSystem';
import type { SegmentId } from '../../../../src/data/content/tabs';
import { testActions } from '../../helpers/actions';

/** Story 6.5 (UX-DR45): EXPEDITION in a tile's peek, the parties out, MAP's line and the result sheet. */

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const HIDDEN = at(0, 0);

function colony(scouts = 4, warriors = 2): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t) => ({ ...t, type: TileType.FOREST, discovered: t.x === HOME.x && t.y === HOME.y, claimed: t.x === HOME.x && t.y === HOME.y }));
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, soldiers: { ...s.soldiers, scouts, warriors } };
}

let sheets: SheetController;
const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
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

describe('EXPEDITION in the peek (Story 6.5)', () => {
  it('a hidden tile offers EXPEDITION with how long and how risky; SEND sends the chosen party there', () => {
    render(<SheetHost sheets={sheets} />);
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${HIDDEN}"]`)!.click());
    const action = document.querySelector('[data-tile-action="expedition"]')!;
    expect(action.textContent).toMatch(/BACK IN/);
    expect(action.textContent).toMatch(/RISK \d+%/);
    act(() => press(action.querySelector('[data-party="warriors"] [data-step="add"]')!));
    act(() => press(action.querySelector('[data-action="send-expedition"]')!));
    const s = gameState.value;
    expect(s.expeditions).toHaveLength(1);
    expect(s.expeditions[0].target).toBe(HIDDEN);
    expect(s.expeditions[0].scouts).toBe(1);
    expect(s.expeditions[0].warriors).toBe(1);
  });

  it('each party line is a Row, and at its cap the row says why on its line (Story 12.4)', () => {
    render(<SheetHost sheets={sheets} />);
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${HIDDEN}"]`)!.click());
    const action = document.querySelector('[data-tile-action="expedition"]')!;
    const scoutsRow = action.querySelector('[data-party="scouts"]')!.closest('[data-row]')!;
    expect(scoutsRow.querySelector('[data-row-controls] [data-party="scouts"]')).not.toBeNull();
    // Choose every scout at home: the [+] is at its cap and the row says so.
    for (let i = 0; i < 10; i++) act(() => press(action.querySelector('[data-party="scouts"] [data-step="add"]')!));
    expect(scoutsRow.querySelector('[data-reason]')!.textContent).toMatch(/^no more scouts/);
  });

  it('claimed land offers no EXPEDITION', () => {
    render(<SheetHost sheets={sheets} />);
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${at(HOME.x, HOME.y)}"]`)!.click());
    expect(document.querySelector('[data-tile-action="expedition"]')).toBeNull();
  });

  it('with no soldiers at home SEND says why', () => {
    gameState.value = colony(0, 0);
    render(<SheetHost sheets={sheets} />);
    const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
    act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${HIDDEN}"]`)!.click());
    const send = document.querySelector('[data-action="send-expedition"]')!;
    expect(send.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('[data-tile-action="expedition"]')!.textContent).toMatch(/no soldiers/);
  });
});

describe('the parties out (Story 6.5)', () => {
  const full = () => {
    let s = colony(MAX_ACTIVE_EXPEDITIONS, 0);
    for (let i = 0; i < MAX_ACTIVE_EXPEDITIONS; i++) s = launchExpedition(s, 1, 0, i);
    return s;
  };

  it('EXPEDITIONS lists each party out with its destination and when it is back', () => {
    gameState.value = full();
    const c = render(<ExpeditionsSection />).container;
    expect(c.querySelectorAll('.expedition-row')).toHaveLength(MAX_ACTIVE_EXPEDITIONS);
    expect(c.querySelector('.expedition-row')!.textContent).toMatch(/BACK IN/);
    expect(c.querySelector('[data-expeditions-home]')!.textContent).toContain(`${MAX_ACTIVE_EXPEDITIONS} OF ${MAX_ACTIVE_EXPEDITIONS} OUT`);
  });

  it("MAP's primary reads `<n> of 3 out · back in <t>` while parties are out, only on MAP", () => {
    gameState.value = full();
    const segment = signal<SegmentId | null>('map');
    const c = render(<MapPrimary segment={segment} />).container;
    expect(c.textContent).toMatch(new RegExp(`^${MAX_ACTIVE_EXPEDITIONS} of ${MAX_ACTIVE_EXPEDITIONS} out · back in \\S`));
    act(() => void (segment.value = 'war'));
    expect(c.textContent).toBe('');
    act(() => {
      segment.value = 'map';
      gameState.value = colony();
    });
    expect(c.textContent).toBe('');
  });

  it('the result sheet shows the outcome, the losses, the loot and the tiles seen', () => {
    render(<SheetHost sheets={sheets} />);
    act(() =>
      void sheets.open({
        priority: 'modal',
        render: () => (
          <ExpeditionResultSheet
            r={{ destination: 'FOREST 1,1', result: 'partial', food: 0, stone: 0, nectar: 0, wood: 60, loot: { wood: 60 }, scoutsReturned: 1, warriorsReturned: 0, scoutsLost: 0, warriorsLost: 1, revealed: [0], tilesDiscovered: 1 }}
          />
        ),
      }),
    );
    const sheet = document.querySelector('[data-expedition-result="partial"]')!;
    expect(sheet.querySelector('[data-expedition-fact="losses"]')!.textContent).toMatch(/LOST 0 SCOUTS, 1 WARRIORS/);
    expect(sheet.querySelector('[data-expedition-fact="loot"]')!.textContent).toMatch(/WOOD \+60/);
    expect(sheet.querySelector('[data-expedition-fact="revealed"]')!.textContent).toBe('TILES SEEN 1');
  });
});
