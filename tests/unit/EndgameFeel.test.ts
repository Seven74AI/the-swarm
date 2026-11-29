/**
 * Story 7.11 (FR43 Phases 5–6, FR42, ADR 0044): the endgame's moments sound
 * like themselves. Entropy crossing 75 % and the entry into Transcendence are
 * events with cues of their own; every new cue has a game-feel row, a rate
 * limit, and is short and quiet.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { EventBus } from '../../src/engine/EventBus';
import { processTick } from '../../src/engine/processTick';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { MapSystem } from '../../src/systems/MapSystem';
import { TerritorySystem } from '../../src/systems/TerritorySystem';
import { SPACE_TO_TRANSCENDENCE } from '../../src/phases/transitions';
import { entropyBalance } from '../../src/data/balance/entropy';
import { SOUND_RATE_LIMITS, type SoundCue } from '../../src/platform/audio/sounds';
import { GAME_FEEL } from '../../src/platform/gameFeel';

const NEW_CUES: readonly SoundCue[] = ['exploration', 'probe', 'entropy', 'transcend'];

function step(state: GameState, dtSec: number, bus: EventBus): GameState {
  return processTick(state, new ResourceSystem(bus), new SoldierSystem(bus), new MapSystem(), new TerritorySystem(), bus, dtSec);
}

describe('the endgame’s moments (Story 7.11)', () => {
  it('entropy_warn fires once, as entropy crosses 75 %, and not again while it stays above', () => {
    const s0 = createInitialState();
    const s: GameState = { ...s0, phase: Phase.SPACE, entropy: entropyBalance.warnAbove - 0.001, resources: { ...s0.resources, darkMatter: 1e6 } };
    const bus = new EventBus();
    const seen: number[] = [];
    bus.subscribe('entropy_warn', (e) => void seen.push(e.entropy));
    const a = step(s, 1, bus);
    expect(seen).toHaveLength(1);
    step(a, 1, bus);
    expect(seen).toHaveLength(1);
  });

  it('entering Transcendence emits transcended', () => {
    const bus = new EventBus();
    let n = 0;
    bus.subscribe('transcended', () => void n++);
    SPACE_TO_TRANSCENDENCE.onEnter!({ ...createInitialState(), phase: Phase.SPACE }, bus);
    expect(n).toBe(1);
  });

  it('each new cue has a game-feel row and a rate limit', () => {
    for (const c of NEW_CUES) {
      expect(GAME_FEEL.some((r) => r.sound.includes(c)), c).toBe(true);
      expect(SOUND_RATE_LIMITS[c], c).toBeGreaterThan(0);
    }
  });
});
