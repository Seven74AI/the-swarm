import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../src/engine/EventBus';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { MapSystem } from '../../src/systems/MapSystem';
import { TerritorySystem, claim, claimRefusal, claimedCount } from '../../src/systems/TerritorySystem';
import { createInitialState, TileType, type GameState } from '../../src/state/GameState';

/**
 * Phase 3 integration tests — behavior-focused.
 * Tests territory → resource pipeline without hardcoded values.
 */
describe('Phase 3 integration: discover → claim (Story 6.2)', () => {
  let bus: EventBus;
  let resourceSystem: ResourceSystem;
  let mapSystem: MapSystem;
  let territory: TerritorySystem;
  let state: GameState;

  beforeEach(() => {
    bus = new EventBus();
    resourceSystem = new ResourceSystem(bus);
    mapSystem = new MapSystem();
    territory = new TerritorySystem();
    state = createInitialState();
  });

  function setupHomeTile(): void {
    state.mapTiles[0] = { x: 0, y: 0, type: TileType.EMPTY, discovered: true, claimed: true };
    state.territory.ownedTiles = 1;
    state.resources.food = 1e6;
    state.resources.wood = 1e6;
  }

  it('claimed land brings in nothing by itself until outposts (Story 6.2: the every-worker bonus is gone)', () => {
    setupHomeTile();
    mapSystem.discoverTile(state, 0, 1);
    state.mapTiles[8] = { ...state.mapTiles[8], type: TileType.FOREST };
    state = claim(state, 0, 1);
    expect(state.mapTiles[8].claimed).toBe(true);
    state.resources.workers = 5000;
    const bonuses = territory.getBonuses(state);
    expect(bonuses).toEqual({ food: 0, stone: 0, nectar: 0, wood: 0 });
    const result = resourceSystem.tick(state, bonuses, 60);
    expect(result.resources.wood - state.resources.wood).toBeLessThan(5000);
  });

  it('cannot claim an undiscovered tile', () => {
    setupHomeTile();
    state.mapTiles[8] = { x: 0, y: 1, type: TileType.FOREST, discovered: false, claimed: false };
    expect(claimRefusal(state, 0, 1)).toBe('hidden');
  });

  it('discover then claim works, and the count follows the map', () => {
    setupHomeTile();
    state.mapTiles[8] = { x: 0, y: 1, type: TileType.FOREST, discovered: false, claimed: false };
    mapSystem.discoverTile(state, 0, 1);
    const after = claim(state, 0, 1);
    expect(after.territory.ownedTiles).toBe(claimedCount(after));
    expect(after.territory.ownedTiles).toBeGreaterThan(1);
  });
});
