import { describe, it, expect, beforeEach, vi } from 'vitest';
import { gameState } from '../../src/state/gameSignal';
import { StarmapPanel } from '../../src/ui/panels/StarmapPanel';
import { EventBus } from '../../src/engine/EventBus';
import { createInitialState, type GameState } from '../../src/state/GameState';
import type { PlanetDef } from '../../src/data/planets';

describe('StarmapPanel', () => {
  let bus: EventBus;
  let panel: StarmapPanel;
  let currentState: GameState;

  beforeEach(() => {
    bus = new EventBus();
    currentState = createInitialState();
    panel = new StarmapPanel(
      bus,
      () => currentState,
    );
  });

  it('creates a panel element', () => {
    const el = panel.getElement();
    expect(el.tagName).toBe('DIV');
    expect(el.className).toContain('panel');
    expect(el.className).toContain('starmap-panel');
  });

  it('shows star map title', () => {
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).toContain('Star Map');
  });

  it('shows all four planets as celestial bodies', () => {
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).toContain('MARS');
    expect(text).toContain('SATURN');
    expect(text).toContain('EUROPA');
    expect(text).toContain('KEPLER');
  });

  it('shows undiscovered badge for undiscovered planets', () => {
    // All planets undiscovered by default
    const el = panel.getElement();
    const badges = el.querySelectorAll('.starmap-undiscovered');
    expect(badges.length).toBe(4);
  });

  it('shows discovered planet yields', () => {
    currentState = {
      ...currentState,
      discoveredPlanets: ['MARS', 'SATURN'],
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
    };
    panel.refresh();
    const el = panel.getElement();
    const text = el.textContent || '';
    // Discovered planets show yields
    expect(text).toContain('Antimatter');
    expect(text).toContain('Dark Matter');
    // Undiscovered show '???'
    const badges = el.querySelectorAll('.starmap-undiscovered');
    expect(badges.length).toBe(2); // Only 2 undiscovered now
  });

  it('shows hint when no spaceship built', () => {
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).toContain('Build a spaceship');
  });

  it('shows no-missions hint when ship built but nothing active', () => {
    currentState = {
      ...currentState,
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
    };
    panel.refresh();
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).toContain('No explorations out');
  });

  it('renders the explorations out (Story 7.2: the one fleet)', () => {
    currentState = {
      ...currentState,
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
      spaceExplorations: [
        { id: 'spc_1', status: 'running', destination: 'MARS', remainingMs: 90 * 60_000, durationMs: 120 * 60_000, risk: 0.3 },
        { id: 'spc_2', status: 'running', destination: 'SATURN', remainingMs: 10 * 60_000, durationMs: 60 * 60_000, risk: 0.4 },
      ],
    };
    panel.refresh();
    const text = panel.getElement().textContent || '';
    expect(text).toContain('Explorations out');
    expect(text).toContain('MARS');
    expect(text).toContain('SATURN');
    expect(text).toContain('back in 90m');
  });

  it('renders active probes', () => {
    currentState = {
      ...currentState,
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
      spaceProbes: [
        { id: 'probe_1', destination: 'Proxima B', status: 'running' as const, remainingMs: 42_000, durationMs: 42_000, scouts: 3 },
        { id: 'probe_2', destination: 'Betelgeuse', status: 'running' as const, remainingMs: 78_000, durationMs: 78_000, scouts: 1 },
      ],
    };
    panel.refresh();
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).toContain('Active Probes');
    expect(text).toContain('Proxima B');
    expect(text).toContain('Betelgeuse');
    expect(text).toContain('3 scouts');
    expect(text).toContain('1 scouts');
    expect(text).toContain('42s');
    expect(text).toContain('78s');
  });

  it('does not show sections when probes array is empty', () => {
    currentState = {
      ...currentState,
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
      spaceProbes: [],
      spaceExplorations: [],
    };
    panel.refresh();
    const el = panel.getElement();
    const text = el.textContent || '';
    expect(text).not.toContain('Active Probes');
    expect(text).not.toContain('Spaceships on Mission');
  });

  // ── New: onClick and tooltip tests ──

  it('data-tooltip on discovered planet card shows yields', () => {
    currentState = {
      ...currentState,
      discoveredPlanets: ['MARS'],
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
    };
    panel.refresh();
    const el = panel.getElement();
    const marsCard = el.querySelector('.expedition-card:not(.undiscovered)');
    expect(marsCard).not.toBeNull();
    const tooltip = marsCard!.getAttribute('data-tooltip');
    expect(tooltip).toContain('Discovered');
    expect(tooltip).toContain('MARS');
    expect(tooltip).toContain('Antimatter');
  });

  it('data-tooltip on undiscovered planet card shows requirement', () => {
    const el = panel.getElement();
    const undisCards = el.querySelectorAll('.expedition-card.undiscovered');
    expect(undisCards.length).toBeGreaterThan(0);
    const tooltip = undisCards[0].getAttribute('data-tooltip');
    expect(tooltip).toContain('Undiscovered');
    expect(tooltip).toContain('spaceship');
  });

  it('onPlanetClick fires with planet data when clicking discovered planet', () => {
    currentState = {
      ...currentState,
      discoveredPlanets: ['MARS'],
      spaceship: { level: 1, fuel: 50, maxFuel: 100 },
    };
    panel.refresh();

    const callback = vi.fn();
    panel.onPlanetClick = callback;

    const el = panel.getElement();
    const marsCard = el.querySelector('.expedition-card:not(.undiscovered)') as HTMLElement;
    marsCard.click();

    expect(callback).toHaveBeenCalledTimes(1);
    const planet: PlanetDef = callback.mock.calls[0][0];
    expect(planet.name).toBe('MARS');
    expect(callback.mock.calls[0][1]).toBe(true); // discovered
  });

  it('onPlanetClick fires with planet data when clicking undiscovered planet', () => {
    const callback = vi.fn();
    panel.onPlanetClick = callback;

    const el = panel.getElement();
    const undisCard = el.querySelector('.expedition-card.undiscovered') as HTMLElement;
    undisCard.click();

    expect(callback).toHaveBeenCalledTimes(1);
    const planet: PlanetDef = callback.mock.calls[0][0];
    expect(planet.name).toBeTruthy();
    expect(callback.mock.calls[0][1]).toBe(false); // undiscovered
  });

  it('does not throw when clicking and no callback is set', () => {
    panel.onPlanetClick = null;
    const el = panel.getElement();
    const card = el.querySelector('.expedition-card') as HTMLElement;
    expect(() => card.click()).not.toThrow();
  });
});
