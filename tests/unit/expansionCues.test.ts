/**
 * Story 6.12 (FR42, ADR 0044): Expansion's moments have their cues. A claim
 * raises `tile_claimed`, a raid `nest_raided`; the sound binding plays each
 * one's cue (a nest taken adds the drums), and a party back plays its horn.
 */
import { describe, it, expect } from 'vitest';
import { TileType, createInitialState, type GameState } from '../../src/state/GameState';
import { EventBus } from '../../src/engine/EventBus';
import { createActions } from '../../src/actions';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { BattleSystem } from '../../src/systems/BattleSystem';
import { TerritorySystem } from '../../src/systems/TerritorySystem';
import { PhaseStateMachine } from '../../src/phases/PhaseStateMachine';
import { bindSoundFeedback } from '../../src/platform/feedback';
import { territoryBalance } from '../../src/data/balance/territory';
import { EVENT_SAMPLES } from './helpers/eventSamples';

const HOME = territoryBalance.home;
const at = (x: number, y: number) => y * 8 + x;

function setup() {
  const s0 = createInitialState();
  const tiles = s0.mapTiles.map((t) => ({ ...t, type: TileType.MEADOW, discovered: true, claimed: t.x === HOME.x && t.y === HOME.y }));
  tiles[at(HOME.x - 1, HOME.y)] = { ...tiles[at(HOME.x - 1, HOME.y)], type: TileType.ENEMY_NEST };
  let s: GameState = { ...s0, mapTiles: tiles, combatSoldiers: 5_000, resources: { ...s0.resources, food: 1e9, wood: 1e9 } };
  const bus = new EventBus();
  const actions = createActions({ bus, resourceSystem: new ResourceSystem(bus), soldierSystem: new SoldierSystem(bus), battleSystem: new BattleSystem(bus), territorySystem: new TerritorySystem(), phases: new PhaseStateMachine(), store: { get: () => s, set: (n) => void (s = n) } });
  const played: string[] = [];
  bindSoundFeedback(bus, { play: (c: string) => void played.push(c) } as never, { workers: 0, larvae: 0 });
  return { actions, bus, played };
}

describe("Expansion's cues (Story 6.12)", () => {
  it('a claim plays the claim cue', () => {
    const { actions, played } = setup();
    expect(actions.claimTile(HOME.x + 1, HOME.y).ok).toBe(true);
    expect(played).toContain('claim');
  });

  it('a raid plays its battle result, and a nest taken adds the drums', () => {
    const { actions, played } = setup();
    const r = actions.raidNest({ x: HOME.x - 1, y: HOME.y });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(played).toContain(r.value.outcome);
    expect(played.includes('conquest')).toBe(r.value.victory);
  });

  it('a party back plays its horn', () => {
    const { bus, played } = setup();
    bus.emit('expedition_return', EVENT_SAMPLES.expedition_return);
    expect(played).toContain('expedition');
  });
});
