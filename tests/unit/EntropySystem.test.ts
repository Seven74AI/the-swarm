/**
 * Story 7.4 (FR50, FR53): entropy is a real trade-off. Holding dark matter
 * raises it a second; past each threshold it cuts every production rate,
 * live and offline alike, never below a floor; the dampener slows the rise;
 * a prestige at full entropy earns bonus Legacy Points.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { createInitialState, type GameState } from '../../src/state/GameState';
import {
  ENTROPY_MAX,
  buildEntropyDampener,
  calculateEntropyPrestigeBonus,
  dampenerCost,
  dampenerRefusal,
  entropyMeter,
  entropyPrestigeBonusAtMax,
  entropyProductionShare,
  getEntropyRate,
  getEntropyThresholdLevel,
  isEntropyWarn,
  resetEntropy,
  tickEntropy,
} from '../../src/systems/EntropySystem';
import { entropyBalance } from '../../src/data/balance/entropy';
import { computeResourceRates } from '../../src/systems/ResourceSystem';
import { createActions, type Actions } from '../../src/actions';
import { EventBus } from '../../src/engine/EventBus';
import { ResourceSystem } from '../../src/systems/ResourceSystem';
import { SoldierSystem } from '../../src/systems/SoldierSystem';
import { BattleSystem } from '../../src/systems/BattleSystem';
import { TerritorySystem } from '../../src/systems/TerritorySystem';
import { gameState } from '../../src/state/gameSignal';
import { Phase } from '../../src/phases/phases';

function withDark(darkMatter: number, over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return { ...s, phase: Phase.SPACE, resources: { ...s.resources, darkMatter }, ...over };
}

/** A colony at work, so every production rate is above zero. */
function working(entropy: number): GameState {
  const s = createInitialState();
  return {
    ...s,
    entropy,
    resources: { ...s.resources, workers: 100, food: 1e6, nestCapacity: 1000 },
    workersAssigned: { ...s.workersAssigned, gather: 40, dig: 30, forage: 30 },
  };
}

describe('entropy rises with the dark matter held, a second (Story 7.4)', () => {
  it('rises only from Space on: dark matter held in Expansion raises nothing', () => {
    expect(getEntropyRate(withDark(1000, { phase: Phase.EXPANSION }))).toBe(0);
    expect(getEntropyRate(withDark(1000))).toBeGreaterThan(0);
  });

  it('no dark matter, no rise; more dark matter, a faster rise', () => {
    expect(getEntropyRate(withDark(0))).toBe(0);
    expect(getEntropyRate(withDark(200))).toBeGreaterThan(getEntropyRate(withDark(100)));
    expect(tickEntropy(withDark(0), 60)).toEqual(withDark(0));
  });

  it('rises by the same amount for any step length, and never past the top', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1e6 }), fc.integer({ min: 1, max: 600 }), fc.integer({ min: 2, max: 20 }), (dark, sec, parts) => {
        const s = withDark(dark);
        let many = s;
        for (let i = 0; i < parts; i++) many = tickEntropy(many, sec / parts);
        const one = tickEntropy(s, sec);
        expect(one.entropy).toBeCloseTo(many.entropy, 6);
        expect(one.entropy).toBeLessThanOrEqual(ENTROPY_MAX);
      }),
    );
  });

  it('the meter is a whole percent from 0 to the top', () => {
    for (const e of [0, 0.4, 37.6, 100, 140]) {
      const m = entropyMeter({ ...createInitialState(), entropy: e });
      expect(Number.isInteger(m)).toBe(true);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThanOrEqual(ENTROPY_MAX);
    }
  });
});

describe('thresholds cut production (Story 7.4)', () => {
  it('the share left never rises as entropy rises, is 1 below the first threshold and never below the floor', () => {
    let prev = 1;
    for (let e = 0; e <= ENTROPY_MAX; e++) {
      const share = entropyProductionShare({ ...createInitialState(), entropy: e });
      expect(share).toBeLessThanOrEqual(prev);
      expect(share).toBeGreaterThanOrEqual(entropyBalance.floor);
      prev = share;
    }
    expect(entropyProductionShare({ ...createInitialState(), entropy: entropyBalance.thresholds[0].at - 1 })).toBe(1);
    expect(entropyProductionShare({ ...createInitialState(), entropy: ENTROPY_MAX })).toBeLessThan(1);
  });

  it('every production rate falls past a threshold; upkeep does not', () => {
    const calm = computeResourceRates(working(0));
    const hot = computeResourceRates(working(ENTROPY_MAX));
    for (const k of ['foodProducedPerSec', 'woodPerSec', 'stonePerSec', 'nectarPerSec'] as const) {
      expect(calm[k]).toBeGreaterThan(0);
      expect(hot[k]).toBeLessThan(calm[k]);
    }
    expect(hot.foodConsumedPerSec).toBe(calm.foodConsumedPerSec);
  });

  it('names the highest threshold reached', () => {
    const at = entropyBalance.thresholds.map((t) => t.at);
    expect(getEntropyThresholdLevel({ ...createInitialState(), entropy: at[0] - 1 })).toBe(0);
    for (const a of at) expect(getEntropyThresholdLevel({ ...createInitialState(), entropy: a })).toBe(a);
  });

  it('the meter warns only above 75 %', () => {
    expect(isEntropyWarn({ ...createInitialState(), entropy: entropyBalance.warnAbove })).toBe(false);
    expect(isEntropyWarn({ ...createInitialState(), entropy: entropyBalance.warnAbove + 1 })).toBe(true);
  });
});

describe('the Entropy Dampener (Story 7.4)', () => {
  let actions: Actions;
  beforeEach(() => {
    const bus = new EventBus();
    actions = createActions({ bus, resourceSystem: new ResourceSystem(bus), soldierSystem: new SoldierSystem(bus), battleSystem: new BattleSystem(bus), territorySystem: new TerritorySystem() });
  });
  afterEach(() => {
    gameState.value = createInitialState();
  });

  it('each level slows the rise', () => {
    let prev = getEntropyRate(withDark(1000));
    for (let level = 1; level <= entropyBalance.dampener.maxLevel; level++) {
      const rate = getEntropyRate(withDark(1000, { entropyDampener: { level } }));
      expect(rate).toBeLessThan(prev);
      prev = rate;
    }
  });

  it('BUILD pays its whole price, which grows a level, and stops at the top level', () => {
    const s = createInitialState();
    let st: GameState = { ...s, resources: { ...s.resources, voidCrystals: 1e6, stone: 1e6 } };
    let lastPrice = 0;
    while (dampenerRefusal(st) === null) {
      const cost = dampenerCost(st.entropyDampener.level);
      expect(Number.isInteger(cost.voidCrystals) && Number.isInteger(cost.stone)).toBe(true);
      expect(cost.voidCrystals + cost.stone).toBeGreaterThan(lastPrice);
      lastPrice = cost.voidCrystals + cost.stone;
      const next = buildEntropyDampener(st);
      expect(next.resources.voidCrystals).toBe(st.resources.voidCrystals - cost.voidCrystals);
      expect(next.resources.stone).toBe(st.resources.stone - cost.stone);
      st = next;
    }
    expect(dampenerRefusal(st)).toBe('max_level');
    expect(buildEntropyDampener(st)).toBe(st);
  });

  it('actions.buildDampener refuses what it cannot pay, with the state unchanged', () => {
    const s = (gameState.value = createInitialState());
    expect(actions.buildDampener()).toEqual({ ok: false, reason: 'cannot_afford' });
    expect(gameState.value).toBe(s);
    gameState.value = { ...s, resources: { ...s.resources, voidCrystals: 1e6, stone: 1e6 } };
    expect(actions.buildDampener().ok).toBe(true);
    expect(gameState.value.entropyDampener.level).toBe(1);
  });
});

describe('the prestige bonus at full entropy is kept (Story 7.4)', () => {
  it('only a full meter earns it, a whole number of points', () => {
    expect(calculateEntropyPrestigeBonus({ ...createInitialState(), entropy: ENTROPY_MAX - 1 })).toBe(0);
    const full = calculateEntropyPrestigeBonus({ ...createInitialState(), entropy: ENTROPY_MAX });
    expect(full).toBeGreaterThan(0);
    expect(full).toBe(entropyPrestigeBonusAtMax());
    expect(Number.isInteger(full)).toBe(true);
  });

  it('prestige clears entropy and keeps the dampener', () => {
    const s = resetEntropy({ ...createInitialState(), entropy: 80, entropyDampener: { level: 2 } });
    expect(s.entropy).toBe(0);
    expect(s.entropyDampener.level).toBe(2);
  });
});
