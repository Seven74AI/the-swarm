/**
 * Story 7.9 (FR51, FR28, decision #91): Transcendence is a prestige loop. A
 * prestige from Transcendence counts in `prestige.transcendences`; each one
 * adds a share to the Legacy Points of every later prestige. It skips,
 * unlocks or shortcuts nothing and never reads the victory record.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { legacyPointsAward, prestige, startPhaseFor, transcendenceLpShare } from '../../src/systems/PrestigeSystem';
import { prestigeBalance } from '../../src/data/balance/prestige';
import { migrateSave } from '../../src/persistence/migrations';

function ready(phase: Phase, transcendences = 0, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase,
    prestige: { ...s.prestige, totalFoodProduced: 1e9, transcendences },
    ...over,
  };
}

describe('the transcendences count (Story 7.9)', () => {
  it('starts at 0 and only a prestige from Transcendence raises it, by one', () => {
    expect(createInitialState().prestige.transcendences).toBe(0);
    expect(prestige(ready(Phase.TRANSCENDENCE)).prestige.transcendences).toBe(1);
    expect(prestige(ready(Phase.TRANSCENDENCE, 3)).prestige.transcendences).toBe(4);
    for (const p of [Phase.EXPANSION, Phase.SPACE]) expect(prestige(ready(p, 2)).prestige.transcendences).toBe(2);
  });

  it('the share it adds is a whole number of percent, one more step a Transcendence', () => {
    expect(transcendenceLpShare(ready(Phase.SPACE, 0))).toBe(0);
    expect(transcendenceLpShare(ready(Phase.SPACE, 2))).toBeCloseTo(2 * prestigeBalance.lp.transcendenceShare, 10);
  });
});

describe('each Transcendence adds a share to every later prestige (Story 7.9)', () => {
  it('a prestige with more Transcendences behind it never earns fewer Legacy Points, and earns more once any are', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 50 }), fc.integer({ min: 1, max: 10 }), fc.constantFrom(Phase.EXPANSION, Phase.SPACE, Phase.TRANSCENDENCE), (n, more, phase) => {
        const a = legacyPointsAward(ready(phase, n));
        const b = legacyPointsAward(ready(phase, n + more));
        expect(Number.isInteger(b)).toBe(true);
        expect(b).toBeGreaterThanOrEqual(a);
      }),
    );
    expect(legacyPointsAward(ready(Phase.SPACE, 5))).toBeGreaterThan(legacyPointsAward(ready(Phase.SPACE, 0)));
  });

  it('skips, unlocks or shortcuts nothing: the next run starts where it would without any', () => {
    for (const p of [Phase.EXPANSION, Phase.SPACE, Phase.TRANSCENDENCE]) {
      const none = prestige(ready(p, 0));
      const many = prestige(ready(p, 9));
      expect(many.phase).toBe(none.phase);
      expect(startPhaseFor(ready(p, 9))).toBe(startPhaseFor(ready(p, 0)));
      expect(many.prestigeTree).toEqual(none.prestigeTree);
      expect(many.resources).toEqual(none.resources);
    }
  });

  it('never reads the victory record', () => {
    for (const v of [true, false]) expect(legacyPointsAward(ready(Phase.TRANSCENDENCE, 4, { victoryAchieved: v }))).toBe(legacyPointsAward(ready(Phase.TRANSCENDENCE, 4, { victoryAchieved: !v })));
  });
});

describe('the v56 → v57 migration (Story 7.9)', () => {
  it('adds the count at 0 and keeps one already there', () => {
    const s = createInitialState() as unknown as Record<string, unknown>;
    const { transcendences: _t, ...rest } = s.prestige as Record<string, unknown>;
    const out = migrateSave({ version: 56, timestamp: 0, playTimeMs: 0, gameState: { ...s, prestige: rest } as unknown as GameState }, 56, 57);
    expect(out.version).toBe(57);
    expect(out.gameState.prestige.transcendences).toBe(0);
    const kept = migrateSave({ version: 56, timestamp: 0, playTimeMs: 0, gameState: { ...s, prestige: { ...rest, transcendences: 3 } } as unknown as GameState }, 56, 57);
    expect(kept.gameState.prestige.transcendences).toBe(3);
  });
});
