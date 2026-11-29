/**
 * Story 11.3: a hidden tile's peek and an expedition's result show how far its
 * survey got (Story 11.2), with the same copy (`MAP_COPY.surveyed`). The `m`
 * is the depth of the tile's ring, never the rival nest's shallower trail, so
 * the line never gives the nest away (#621).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { TileType, createInitialState, type GameState } from '../../../../src/state/GameState';
import { MapView, selectedTile } from '../../../../src/ui/front/MapView';
import { ExpeditionResultSheet } from '../../../../src/ui/sheets/ExpeditionResultSheet';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { territoryBalance } from '../../../../src/data/balance/territory';
import { MAP_COPY, TERRAIN_NAMES } from '../../../../src/data/content/territory';
import { applyOutcome, expeditionOutcome, launchExpedition, returnNote, shownDepth, surveyDepth } from '../../../../src/systems/ExpeditionSystem';
import { testActions } from '../../helpers/actions';
import { fixedRng } from '../../helpers/rng';

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;
const FAR = at(7, 7);
const OTHER_FAR = at(7, 0);

function colony(over: (i: number) => Partial<GameState['mapTiles'][number]> = () => ({}), rival: number | null = null): GameState {
  const s = createInitialState();
  const tiles = s.mapTiles.map((t, i) => ({
    ...t,
    type: i === rival ? TileType.ENEMY_NEST : TileType.FOREST,
    discovered: t.x === HOME.x && t.y === HOME.y,
    claimed: t.x === HOME.x && t.y === HOME.y,
    surveyed: 0,
    ...over(i),
  }));
  return { ...s, phase: Phase.EXPANSION, mapTiles: tiles, rivalNest: rival, soldiers: { ...s.soldiers, scouts: 5, warriors: 5 } };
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
  vi.useRealTimers();
});

function peekLine(s: GameState, index: number): Element | null {
  gameState.value = s;
  render(<SheetHost sheets={sheets} />);
  const c = render(<MapView actions={testActions()} sheets={sheets} />).container;
  act(() => c.querySelector<HTMLButtonElement>(`[data-tile="${index}"]`)!.click());
  expect(document.querySelector(`[data-tile-peek="${index}"]`)).not.toBeNull();
  const line = document.querySelector(`[data-tile-peek="${index}"] [data-tile-fact="survey"]`);
  const text = line?.textContent ?? null;
  cleanup();
  document.body.replaceChildren();
  selectedTile.value = null;
  sheets = createSheetController();
  return text === null ? null : ({ textContent: text } as Element);
}

describe('the tile peek shows the survey (Story 11.3)', () => {
  it('a hidden tile with points shows SURVEYED n OF m', () => {
    const s = colony((i) => (i === FAR ? { surveyed: 1 } : {}));
    expect(peekLine(s, FAR)!.textContent).toBe(MAP_COPY.surveyed(1, shownDepth(s, FAR)));
  });

  it('a hidden tile with no points shows no survey line', () => {
    expect(peekLine(colony(), FAR)).toBeNull();
  });

  it('never shows more points than the depth it is shown against', () => {
    const s = colony((i) => (i === FAR ? { surveyed: 99 } : {}));
    expect(peekLine(s, FAR)!.textContent).toBe(MAP_COPY.surveyed(shownDepth(s, FAR), shownDepth(s, FAR)));
  });

  it("shows the ring's depth on the rival nest, so the line never gives it away", () => {
    const s = colony((i) => (i === FAR || i === OTHER_FAR ? { surveyed: 1 } : {}), FAR);
    expect(shownDepth(s, FAR)).toBe(shownDepth(s, OTHER_FAR));
    expect(shownDepth(s, FAR)).toBeGreaterThanOrEqual(surveyDepth(s, FAR));
    expect(peekLine(s, FAR)!.textContent).toBe(peekLine(s, OTHER_FAR)!.textContent);
  });
});

describe('the return says how far the survey got (Story 11.3)', () => {
  const back = (s: GameState, roll: number) => {
    const launched = launchExpedition(s, 1, 1, FAR);
    const exp = launched.expeditions[0];
    const o = expeditionOutcome(launched, exp, fixedRng(roll));
    return returnNote(launched, applyOutcome(launched, exp, o), exp, o);
  };
  const partialRoll = (s: GameState) => launchExpedition(s, 1, 1, FAR).expeditions[0].risk + territoryBalance.expedition.partialBand / 2;

  it('a trip that added a point without revealing says SURVEYED n OF m; one that revealed names the terrain; a lost party says nothing', () => {
    const s = colony();
    const depth = surveyDepth(s, FAR);
    expect(depth).toBeGreaterThan(1);
    expect(back(s, 0.999)).toEqual({ survey: { points: 1, of: shownDepth(s, FAR) } });
    const oneShort = colony((i) => (i === FAR ? { surveyed: depth - 1 } : {}));
    expect(back(oneShort, 0.999)).toEqual({ found: TileType.FOREST });
    expect(back(s, 0)).toEqual({});
    // A partial return adds its point too, and says so.
    expect(back(s, partialRoll(s))).toEqual({ survey: { points: 1, of: shownDepth(s, FAR) } });
    expect(back(oneShort, partialRoll(oneShort))).toEqual({ found: TileType.FOREST });
  });

  it('the rival nest: the line shows its ring, and the trip that reveals it names it', () => {
    const s = colony(() => ({}), FAR);
    expect(back(s, 0.999)).toEqual(surveyDepth(s, FAR) === 1 ? { found: TileType.ENEMY_NEST } : { survey: { points: 1, of: shownDepth(s, FAR) } });
  });

  it('the result sheet shows the survey line, or the terrain found, and nothing for a lost party', () => {
    render(<SheetHost sheets={sheets} />);
    const base = { destination: 'UNKNOWN 8,8', food: 0, stone: 0, nectar: 0, wood: 0, loot: {}, scoutsReturned: 1, warriorsReturned: 1, scoutsLost: 0, warriorsLost: 0, revealed: [], tilesDiscovered: 0 };
    act(() => void sheets.open({ priority: 'modal', render: () => <ExpeditionResultSheet r={{ ...base, result: 'success', survey: { points: 2, of: 3 } }} /> }));
    expect(document.querySelector('[data-expedition-fact="survey"]')!.textContent).toBe(MAP_COPY.surveyed(2, 3));
    cleanup();
    document.body.replaceChildren();
    sheets = createSheetController();
    render(<SheetHost sheets={sheets} />);
    act(() => void sheets.open({ priority: 'modal', render: () => <ExpeditionResultSheet r={{ ...base, result: 'success', revealed: [FAR], tilesDiscovered: 1, found: TileType.FOREST }} /> }));
    expect(document.querySelector('[data-expedition-fact="found"]')!.textContent).toBe(MAP_COPY.found(TERRAIN_NAMES[TileType.FOREST]));
    expect(document.querySelector('[data-expedition-fact="survey"]')).toBeNull();
    cleanup();
    document.body.replaceChildren();
    sheets = createSheetController();
    render(<SheetHost sheets={sheets} />);
    act(() => void sheets.open({ priority: 'modal', render: () => <ExpeditionResultSheet r={{ ...base, result: 'failure', scoutsReturned: 0, warriorsReturned: 0 }} /> }));
    expect(document.querySelector('[data-expedition-fact="survey"]')).toBeNull();
    expect(document.querySelector('[data-expedition-fact="found"]')).toBeNull();
  });

  it('applying the outcome and the note agree on the points', () => {
    const s = colony();
    const launched = launchExpedition(s, 1, 1, FAR);
    const exp = launched.expeditions[0];
    const o = expeditionOutcome(launched, exp, fixedRng(0.999));
    const after = applyOutcome(launched, exp, o);
    expect(returnNote(launched, after, exp, o).survey!.points).toBe(after.mapTiles[FAR].surveyed);
  });
});
