import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { gameState } from '../../../../src/state/gameSignal';
import { Phase } from '../../../../src/phases/phases';
import { createInitialState, type GameState } from '../../../../src/state/GameState';
import { StarsView, selectedPlanet } from '../../../../src/ui/front/StarsView';
import { PLANET_ACTIONS } from '../../../../src/ui/front/planetActions';
import { createSheetController, type SheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';
import { PLANETS } from '../../../../src/data/planets';
import { STARS_COPY } from '../../../../src/data/content/stars';
import { MAX_SHIP_LEVEL, shipName } from '../../../../src/systems/SpaceshipSystem';
import { testActions } from '../../helpers/actions';
import { REFUSAL_COPY } from '../../../../src/data/content/refusals';

/** Story 7.3 (UX-DR45, ADR 0004): FRONT → STARS is planets tapped to look at, with the actions in a peek. */

function inSpace(level = 1, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return { ...s, phase: Phase.SPACE, spaceship: { ...s.spaceship, level }, soldiers: { ...s.soldiers, scouts: 3 }, ...over };
}

const rich = (s: GameState): GameState => ({
  ...s,
  resources: { ...s.resources, food: 1e7, wood: 1e7, stone: 1e7, nectar: 1e7, voidCrystals: 1e7, antimatter: 1e7, darkMatter: 1e7 },
});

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

function mount() {
  render(<SheetHost sheets={sheets} />);
  return render(<StarsView actions={testActions()} sheets={sheets} />).container;
}

describe('the star map', () => {
  it('every planet is a button named by its name, type and state', () => {
    gameState.value = inSpace(1, { discoveredPlanets: ['MARS', 'SATURN'], exploredPlanets: ['SATURN'] });
    const c = mount();
    const buttons = [...c.querySelectorAll<HTMLButtonElement>('[data-planet]')];
    expect(buttons.map((b) => b.dataset.planet)).toEqual(PLANETS.map((p) => p.name));
    const byName = (n: string) => buttons.find((b) => b.dataset.planet === n)!;
    expect(byName('MARS').getAttribute('aria-label')).toBe(`MARS, ${STARS_COPY.types.rocky}, ${STARS_COPY.states.discovered}`);
    expect(byName('SATURN').dataset.state).toBe('explored');
    expect(byName('EUROPA').dataset.state).toBe('unknown');
    for (const b of buttons) expect(b.tagName).toBe('BUTTON');
  });

  it('a tap selects the planet and opens its peek; it never commits', () => {
    const c = mount();
    const before = gameState.value;
    act(() => c.querySelector<HTMLButtonElement>('[data-planet="EUROPA"]')!.click());
    expect(gameState.value).toBe(before);
    expect(selectedPlanet.value).toBe('EUROPA');
    expect(c.querySelector('[data-planet="EUROPA"]')!.getAttribute('aria-pressed')).toBe('true');
    const peek = document.querySelector('[data-planet-peek="EUROPA"]')!;
    expect(peek.querySelector('[data-planet-fact="risk"]')!.textContent).toMatch(/RISK \d+%/);
    // Tapping another planet retargets the peek.
    act(() => c.querySelector<HTMLButtonElement>('[data-planet="MARS"]')!.click());
    expect(document.querySelector('[data-planet-peek="MARS"]')).not.toBeNull();
    expect(document.querySelector('[data-planet-peek="EUROPA"]')).toBeNull();
  });

  it('the peek lists its actions from PLANET_ACTIONS: EXPLORE sends the ship, PROBE sends a scout', () => {
    const c = mount();
    act(() => c.querySelector<HTMLButtonElement>('[data-planet="EUROPA"]')!.click());
    const ids = [...document.querySelectorAll<HTMLElement>('[data-planet-action]')].map((e) => e.dataset.planetAction);
    expect(ids).toEqual(PLANET_ACTIONS.map((a) => a.id));
    act(() => press(document.querySelector('[data-action="probe"]')!));
    expect(gameState.value.spaceProbes.map((p) => p.destination)).toEqual(['EUROPA']);
    act(() => press(document.querySelector('[data-action="explore"]')!));
    expect(gameState.value.spaceExplorations.map((e) => e.destination)).toEqual(['EUROPA']);
    // Once a ship has gone there the planet is known: PROBE is no longer offered.
    expect(document.querySelector('[data-planet-action="probe"]')).toBeNull();
    expect(c.querySelector('[data-stars-out]')!.textContent).toMatch(/TO EUROPA/);
    // Story 12.10: the destination is one unbreakable name (KEPLER-442B never splits at its hyphen).
    expect(c.querySelector('[data-stars-out] [data-out-destination]')?.textContent).toBe('EUROPA');
  });

  it('a refused action shows why, and pressing it does nothing', () => {
    gameState.value = inSpace(0);
    const c = mount();
    act(() => c.querySelector<HTMLButtonElement>('[data-planet="MARS"]')!.click());
    const before = gameState.value;
    const explore = document.querySelector('[data-action="explore"]')!;
    expect(explore.textContent).toContain(REFUSAL_COPY.locked({ what: 'a ship' }));
    act(() => press(explore));
    expect(gameState.value).toBe(before);
  });
});

describe('the ship card', () => {
  it('builds the first ship, then upgrades through the named levels to the top', () => {
    gameState.value = rich(inSpace(0));
    const c = mount();
    const card = () => c.querySelector<HTMLElement>('[data-ship-card]')!;
    expect(card().textContent).toContain(STARS_COPY.noShip);
    for (let level = 1; level <= MAX_SHIP_LEVEL; level++) {
      act(() => press(card().querySelector('[data-action="ship"]')!));
      expect(gameState.value.spaceship.level).toBe(level);
      expect(card().textContent).toContain(shipName(level));
    }
    expect(card().textContent).toContain(STARS_COPY.topLevel);
    expect(card().querySelector('[data-action="ship"]')).toBeNull();
  });
});
