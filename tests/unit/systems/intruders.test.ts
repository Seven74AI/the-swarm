/**
 * Story 9.23 (FR68): intruders slip into the nest, and guards drive them out.
 * Invariants only; values come from `data/balance/intruders.ts`.
 */
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { advanceIntruder, guardFactor, intruderStayMs, spawnIntruder, startIntruderSession } from '../../../src/systems/Intruders';
import { INTRUDER_KINDS, intruderArrivedLine, intruderLeftLine, type IntruderKind } from '../../../src/data/content/intruders';
import { intruderBalance } from '../../../src/data/balance/intruders';
import { EventBus } from '../../../src/engine/EventBus';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { migrateSave } from '../../../src/persistence/migrations';
import type { SaveData } from '../../../src/persistence/SaveManager';
import { prestige } from '../../../src/systems/PrestigeSystem';
import { createInitialState, type GameState } from '../../../src/state/GameState';

const sink = new EventBus();

const nest = (kind: IntruderKind | null, over: { guards?: number; food?: number; larvae?: number; progress?: number; msLeft?: number } = {}): GameState => {
  const larvae = over.larvae ?? 50;
  const s = makeState({
    phase: Phase.COLONY,
    resources: { workers: 100, food: over.food ?? 1_000, larvae },
    larvaPipeline: { count: larvae, progress: 0 },
    workersAssigned: { guard: over.guards ?? 0 },
  });
  return {
    ...s,
    dig: { ...s.dig, progress: over.progress ?? 1_000 },
    intruder: kind ? { kind, msLeft: over.msLeft ?? intruderBalance.maxStayMs, carry: 0, taken: 0 } : null,
  };
};

const stocks = (s: GameState) => ({ food: s.resources.food, larvae: s.resources.larvae, pipe: s.larvaPipeline.count, dig: s.dig.progress, eggs: s.resources.eggs });

/** Run an intruder's whole stay in steps of `stepMs`. */
function stay(s: GameState, stepMs: number): GameState {
  let out = s;
  for (let i = 0; i < 100_000 && out.intruder; i++) out = advanceIntruder(out, stepMs, sink);
  return out;
}

describe('the intruder table', () => {
  it('has at least three kinds that take different things, each with its lines', () => {
    expect(INTRUDER_KINDS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(INTRUDER_KINDS.map((k) => intruderBalance.kinds[k].target)).size).toBeGreaterThanOrEqual(3);
    for (const k of INTRUDER_KINDS) {
      expect(intruderArrivedLine(k)).toMatch(/GUARDS/);
      expect(intruderLeftLine(k, 7)).toMatch(/7/);
    }
  });
});

describe('an intruder in the nest', () => {
  it('property: harm is whole, never takes a stock below zero, takes larvae only from those there, never eggs', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...INTRUDER_KINDS), fc.integer({ min: 0, max: 50 }), fc.integer({ min: 0, max: 30 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 1, max: 20_000 }), (kind, food, larvae, guards, step) => {
        const before = nest(kind, { food, larvae, guards, progress: food });
        const after = stay(before, step);
        const a = stocks(after);
        const b = stocks(before);
        for (const v of Object.values(a)) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(0);
        }
        expect(a.eggs).toBe(b.eggs);
        expect(b.larvae - a.larvae).toBe(b.pipe - a.pipe);
        expect(b.larvae - a.larvae).toBeLessThanOrEqual(b.larvae);
        expect(after.resources.workers).toBe(before.resources.workers);
      }),
    );
  });

  it('leaves on its own even with no guards, and says what it took', () => {
    const bus = new EventBus();
    const left: unknown[] = [];
    bus.subscribe('intruder_left', (p) => left.push(p));
    let s = nest('beetle');
    for (let i = 0; i < 1_000 && s.intruder; i++) s = advanceIntruder(s, 1_000, bus);
    expect(s.intruder).toBeNull();
    expect(left).toEqual([{ kind: 'beetle', taken: nest('beetle').resources.food - s.resources.food }]);
  });

  it('property: more guards never mean more harm, and never a longer stay', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...INTRUDER_KINDS), fc.integer({ min: 0, max: 40 }), (kind, guards) => {
        const few = nest(kind, { guards });
        const more = nest(kind, { guards: guards + 1 });
        expect(intruderStayMs(more)).toBeLessThanOrEqual(intruderStayMs(few));
        expect(stay(more, 1_000).intrusions.taken).toBeLessThanOrEqual(stay(few, 1_000).intrusions.taken);
        expect(guardFactor(more)).toBeGreaterThanOrEqual(intruderBalance.floorPercent / 100);
      }),
    );
  });

  it('does the same harm for any step length (the fraction carries)', () => {
    for (const kind of INTRUDER_KINDS) {
      const s = nest(kind, { guards: 3, food: 1e6, larvae: 1e4, progress: 1e6 });
      const harms = [50, 1_000, 7_000, 120_000].map((ms) => stay(s, ms).intrusions.taken);
      for (const h of harms) expect(Math.abs(h - harms[0])).toBeLessThanOrEqual(1);
    }
  });
});

describe('arrivals', () => {
  const colony = () => ({ ...nest(null), nextIntruderSessionMs: null });
  const input = (sessionMs: number, canSpawn = true) => ({ sessionMs, canSpawn, rand: () => 0.5, events: sink });

  it('draws the next arrival first, then lets one in once it is due, never two at once', () => {
    const drawn = spawnIntruder(colony(), input(0));
    expect(drawn.intruder).toBeNull();
    expect(drawn.nextIntruderSessionMs).toBeGreaterThanOrEqual(intruderBalance.spawnMinMs);
    expect(drawn.nextIntruderSessionMs).toBeLessThan(intruderBalance.spawnMaxMs);
    const early = spawnIntruder(drawn, input(drawn.nextIntruderSessionMs! - 1));
    expect(early.intruder).toBeNull();
    const due = spawnIntruder(drawn, input(drawn.nextIntruderSessionMs!));
    expect(due.intruder).not.toBeNull();
    expect(due.intrusions.arrived).toBe(drawn.intrusions.arrived + 1);
    expect(spawnIntruder(due, input(10 * intruderBalance.spawnMaxMs))).toBe(due);
  });

  it('none in Egg Laying, and none while an overlay or summary is up', () => {
    const drawn = spawnIntruder(colony(), input(0));
    expect(spawnIntruder({ ...drawn, phase: Phase.EGG_LAYING }, input(1e9)).intruder).toBeNull();
    expect(spawnIntruder(drawn, input(1e9, false)).intruder).toBeNull();
  });

  it('a new session draws again; an intruder already in the nest stays', () => {
    const drawn = spawnIntruder(colony(), input(0));
    expect(startIntruderSession(drawn).nextIntruderSessionMs).toBeNull();
    const inside = nest('centipede');
    expect(startIntruderSession(inside).intruder).toEqual(inside.intruder);
  });
});

describe('saves', () => {
  it('a new game has none', () => {
    const s = createInitialState();
    expect(s.intruder).toBeNull();
    expect(s.nextIntruderSessionMs).toBeNull();
    expect(s.intrusions).toEqual({ arrived: 0, taken: 0 });
  });

  it('a save from before Story 9.23 gains them empty', () => {
    const v = 44;
    const gs = structuredClone(createInitialState()) as unknown as Record<string, unknown>;
    delete gs.intruder;
    delete gs.nextIntruderSessionMs;
    delete gs.intrusions;
    const old: SaveData = { version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
    const m = migrateSave(old, v - 1, v).gameState;
    expect(m.intruder).toBeNull();
    expect(m.intrusions).toEqual({ arrived: 0, taken: 0 });
  });

  it('prestige clears them with the run', () => {
    const p = prestige({ ...nest('beetle'), intrusions: { arrived: 4, taken: 90 } });
    expect(p.intruder).toBeNull();
    expect(p.intrusions).toEqual({ arrived: 0, taken: 0 });
  });
});
