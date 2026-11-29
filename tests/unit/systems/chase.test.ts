/**
 * Story 11.5 (#436): an intruder can be chased out by hand. Each tap cuts its
 * stay (more guards, a stronger chase), a short cooldown kept in state stops
 * spamming, and driving it out before its stay ends brings a small seeded
 * reward. One that leaves on its own brings nothing. Invariants only; values
 * come from `intruderBalance`.
 */
import { describe, it, expect } from 'vitest';
import { advanceIntruder, chaseIntruder, chaseRefusal, guardFactor } from '../../../src/systems/Intruders';
import { intruderBalance } from '../../../src/data/balance/intruders';
import { createInitialState, type GameState } from '../../../src/state/GameState';
import { Phase } from '../../../src/phases/phases';
import { migrateSave } from '../../../src/persistence/migrations';
import { SaveManager } from '../../../src/persistence/SaveManager';

const B = intruderBalance;
type Emitted = { name: string; payload: unknown };
const sink = () => {
  const out: Emitted[] = [];
  return { out, emit: (name: string, payload: unknown) => void out.push({ name, payload }) };
};

function nest(guards = 0, msLeft: number = B.maxStayMs): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase: Phase.COLONY,
    resources: { ...s.resources, workers: 50, food: 100, nestCapacity: 100 },
    workersAssigned: { ...s.workersAssigned, guard: guards },
    intruder: { kind: 'beetle', msLeft, carry: 0, taken: 0, chaseMs: 0 },
    intrusions: { ...s.intrusions, arrived: 3 },
  };
}

describe('chasing an intruder (Story 11.5)', () => {
  it('never drives a fresh intruder out in one tap, however many guards', () => {
    for (const g of [0, 10, 50]) {
      const after = chaseIntruder(nest(g), sink()).state;
      expect(after.intruder).not.toBeNull();
      expect(B.chaseMinTaps).toBeGreaterThanOrEqual(2);
    }
  });

  it('refuses in Egg Laying, where the intruder is not drawn', () => {
    expect(chaseRefusal({ ...nest(), phase: Phase.EGG_LAYING })).toBe('locked');
  });

  it('refuses with no intruder, and while the chase cools down', () => {
    expect(chaseRefusal({ ...nest(), intruder: null })).toBe('unavailable');
    const once = chaseIntruder(nest(), sink()).state;
    expect(chaseRefusal(once)).toBe('not_ready');
    expect(chaseIntruder(once, sink()).state).toBe(once);
  });

  it('a tap cuts the stay by the chase over the guard factor, and more guards never cut less', () => {
    for (const g of [0, 3, 10]) {
      const s = nest(g);
      const after = chaseIntruder(s, sink()).state;
      const cut = Math.min(Math.floor(B.chaseCutMs / guardFactor(s)), Math.floor(B.maxStayMs / B.chaseMinTaps));
      expect(after.intruder!.msLeft).toBe(s.intruder!.msLeft - cut);
    }
    // A long stay, so no single tap drives it out and the cut can be read off.
    const long = (g: number) => nest(g, B.maxStayMs * 100);
    const cut = (g: number) => long(g).intruder!.msLeft - chaseIntruder(long(g), sink()).state.intruder!.msLeft;
    for (let g = 0; g < 20; g++) expect(cut(g + 1)).toBeGreaterThanOrEqual(cut(g));
  });

  it('the cooldown is in state and runs down with time, the same for any step length', () => {
    const tapped = chaseIntruder(nest(), sink()).state;
    expect(tapped.intruder!.chaseMs).toBe(B.chaseCooldownMs);
    const oneStep = advanceIntruder(tapped, B.chaseCooldownMs, sink());
    let many = tapped;
    for (let i = 0; i < 10; i++) many = advanceIntruder(many, B.chaseCooldownMs / 10, sink());
    expect(oneStep.intruder!.chaseMs).toBe(0);
    expect(many.intruder!.chaseMs).toBe(0);
    expect(chaseRefusal(oneStep)).toBeNull();
  });

  it('driving it out before its stay ends gives a whole, seeded reward within its bounds, and says so', () => {
    const s = nest(0, Math.floor(B.chaseCutMs / 2));
    const e = sink();
    const out = chaseIntruder(s, e).state;
    expect(out.intruder).toBeNull();
    const reward = out.resources.food - s.resources.food;
    expect(Number.isInteger(reward)).toBe(true);
    expect(reward).toBeGreaterThanOrEqual(B.chaseReward.min);
    expect(reward).toBeLessThanOrEqual(B.chaseReward.max);
    expect(e.out).toContainEqual({ name: 'intruder_chased', payload: { kind: 'beetle', driven: true, reward, taken: 0 } });
    // The same save drives it out for the same reward.
    expect(chaseIntruder(s, sink()).state.resources.food).toBe(out.resources.food);
  });

  it('the reward is the same whatever step length came before the tap', () => {
    const s = nest(0, Math.floor(B.chaseCutMs * 1.5));
    const one = advanceIntruder(s, 1000, sink());
    let many = s;
    for (let i = 0; i < 20; i++) many = advanceIntruder(many, 50, sink());
    // The reward the drive-out reports (what the beetle eats in between may round differently by step, which is its own rule).
    const drive = (x: GameState) => {
      const a = chaseIntruder(x, sink()).state;
      const b = advanceIntruder(a, B.chaseCooldownMs, sink());
      const e = sink();
      chaseIntruder(b, e);
      return (e.out.find((o) => o.name === 'intruder_chased')!.payload as { reward: number }).reward;
    };
    expect(drive(one)).toBe(drive(many));
  });

  it('a tap that does not drive it out says so, with no reward', () => {
    const s = nest();
    const e = sink();
    const out = chaseIntruder(s, e).state;
    expect(out.resources.food).toBe(s.resources.food);
    expect(e.out).toContainEqual({ name: 'intruder_chased', payload: { kind: 'beetle', driven: false, reward: 0, taken: 0 } });
  });

  it('one that leaves on its own brings nothing', () => {
    const s = nest();
    const out = advanceIntruder(s, B.maxStayMs * 2, sink());
    expect(out.intruder).toBeNull();
    expect(out.resources.food).toBeLessThanOrEqual(s.resources.food);
  });
});

describe('saves from before the chase (Story 11.5)', () => {
  it('the v59 → v60 step gives an intruder in the nest a ready chase, and caps a stored cooldown', () => {
    expect(SaveManager.SAVE_VERSION).toBeGreaterThanOrEqual(60);
    const s = createInitialState();
    const withOld = { ...s, intruder: { kind: 'beetle', msLeft: 1000, carry: 0, taken: 2 } } as unknown as GameState;
    const out = migrateSave({ version: 59, timestamp: 0, playTimeMs: 0, gameState: withOld }, 59, 60);
    expect(out.version).toBe(60);
    expect(out.gameState.intruder).toEqual({ kind: 'beetle', msLeft: 1000, carry: 0, taken: 2, chaseMs: 0 });
    const stuck = { ...s, intruder: { kind: 'beetle', msLeft: 1000, carry: 0, taken: 0, chaseMs: 9e12 } } as unknown as GameState;
    expect(migrateSave({ version: 59, timestamp: 0, playTimeMs: 0, gameState: stuck }, 59, 60).gameState.intruder!.chaseMs).toBeLessThanOrEqual(B.chaseCooldownMs);
    const none = migrateSave({ version: 59, timestamp: 0, playTimeMs: 0, gameState: { ...s, intruder: null } }, 59, 60);
    expect(none.gameState.intruder).toBeNull();
  });
});
