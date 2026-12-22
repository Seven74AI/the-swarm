/**
 * Story 9.19 (FR67, FR16): sharper mandibles make every press of the player's
 * own dig more, bought with stone. Invariants only; values come from
 * `data/balance/mandibles.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  autoDigPointsPerSec,
  buyMandibles,
  canBuyMandibles,
  digPress,
  digRate,
  getMandibleCost,
  isMandiblesOpen,
  nextRoom,
  ownPressPoints,
  pressChunk,
  digPoints,
  roomCost,
} from '../../../src/systems/Dig';
import { mandibleBalance } from '../../../src/data/balance/mandibles';
import { ResourceSystem } from '../../../src/systems/ResourceSystem';
import { EventBus } from '../../../src/engine/EventBus';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { testActions } from '../helpers/actions';
import { gameState } from '../../../src/state/gameSignal';
import { getNextAction, isItemAffordable, listItems } from '../../../src/systems/NextAction';
import { migrateSave } from '../../../src/persistence/migrations';
import type { SaveData } from '../../../src/persistence/SaveManager';
import { prestige } from '../../../src/systems/PrestigeSystem';
import { createInitialState, type GameState } from '../../../src/state/GameState';

const M = mandibleBalance;
const initial = gameState.value;
afterEach(() => {
  gameState.value = initial;
});

const colony = (over: { level?: number; roomsByHand?: number; stone?: number; diggers?: number; auto?: boolean } = {}): GameState =>
  makeState({
    phase: Phase.COLONY,
    resources: { workers: Math.max(over.diggers ?? 0, 1), stone: over.stone ?? 0 },
    workersAssigned: { dig: over.diggers ?? 0 },
    dig: {
      roomsDug: over.roomsByHand ?? M.offerAfterRooms,
      progress: 0,
      carry: 0,
      roomsByHand: over.roomsByHand ?? M.offerAfterRooms,
      auto: over.auto ?? false,
      mandibles: over.level ?? 0,
    },
  });

describe('the mandibles card', () => {
  it('opens from Colony on, after enough rooms by hand, until the last level', () => {
    expect(isMandiblesOpen(colony({ roomsByHand: M.offerAfterRooms - 1 }))).toBe(false);
    expect(isMandiblesOpen(colony())).toBe(true);
    expect(isMandiblesOpen({ ...colony(), phase: Phase.EGG_LAYING })).toBe(false);
    expect(isMandiblesOpen(colony({ level: M.maxLevel }))).toBe(false);
  });

  it('is paid in stone only, and each level costs more than the last', () => {
    for (let level = 0; level < M.maxLevel - 1; level++) {
      const now = getMandibleCost(level);
      expect(Object.keys(now)).toEqual(['stone']);
      expect(Number.isInteger(now.stone)).toBe(true);
      expect(getMandibleCost(level + 1).stone).toBeGreaterThan(now.stone);
    }
  });

  it('buying takes the stone and adds a level, through the action; refusals explain themselves', () => {
    const actions = testActions();
    const price = getMandibleCost(0).stone;
    gameState.value = colony({ stone: price - 1 });
    const poor = actions.buyMandibles();
    expect(poor.ok).toBe(false);
    if (!poor.ok) expect(poor.reason).toBe('cannot_afford');
    gameState.value = colony({ stone: price + 3 });
    expect(actions.buyMandibles().ok).toBe(true);
    expect(gameState.value.dig.mandibles).toBe(1);
    expect(gameState.value.resources.stone).toBe(3);
    gameState.value = colony({ roomsByHand: M.offerAfterRooms - 1, stone: 10 * price });
    const early = actions.buyMandibles();
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe('locked');
    gameState.value = colony({ level: M.maxLevel, stone: 10 * price });
    const maxed = actions.buyMandibles();
    expect(maxed.ok).toBe(false);
    if (!maxed.ok) expect(maxed.reason).toBe('max_level');
  });

  it('is an item the next-action rule knows, affordable only when the stone is there', () => {
    expect(listItems()).toContainEqual({ kind: 'mandibles' });
    const price = getMandibleCost(0).stone;
    expect(isItemAffordable(colony({ stone: price }), { kind: 'mandibles' })).toBe(true);
    expect(isItemAffordable(colony({ stone: price - 1 }), { kind: 'mandibles' })).toBe(false);
    expect(getNextAction(colony({ stone: price })).kind).toBeDefined();
  });

  it('pure: buying never writes the state given', () => {
    const s = colony({ stone: getMandibleCost(0).stone });
    const before = structuredClone(s);
    expect(canBuyMandibles(s)).toBe(true);
    buyMandibles(s);
    expect(s).toEqual(before);
  });
});

describe('a sharper press', () => {
  it('property: a press never digs fewer points after a purchase, and more with each level', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: M.maxLevel - 1 }),
        fc.integer({ min: 0, max: 200 }),
        fc.integer({ min: 0, max: 60 }),
        fc.integer({ min: 0, max: 5_000 }),
        (level, diggers, rooms, progress) => {
          const at = (l: number) => {
            const s = colony({ level: l, diggers, roomsByHand: rooms });
            return { ...s, dig: { ...s.dig, progress: Math.min(progress, roomCost(rooms) - 1) } };
          };
          const low = at(level);
          const high = at(level + 1);
          expect(ownPressPoints(high)).toBeGreaterThan(ownPressPoints(low));
          expect(digPoints(digPress(high)) - digPoints(high)).toBeGreaterThan(digPoints(digPress(low)) - digPoints(low));
        },
      ),
    );
  });

  it('the extra points bring stone like the rest of the press', () => {
    const dug = (level: number) => {
      let s = colony({ level });
      for (let i = 0; i < 200; i++) s = digPress(s);
      return s.resources.stone;
    };
    expect(dug(M.maxLevel)).toBeGreaterThan(dug(0));
  });

  it('auto-dig and the diggers dig the same at any level: only the player\'s own presses change', () => {
    for (const auto of [false, true]) {
      const low = colony({ level: 0, diggers: 30, auto });
      const high = colony({ level: M.maxLevel, diggers: 30, auto });
      expect(pressChunk(high)).toBe(pressChunk(low));
      expect(autoDigPointsPerSec(high)).toBe(autoDigPointsPerSec(low));
      expect(digRate(high)).toBe(digRate(low));
      const system = new ResourceSystem(new EventBus());
      for (const sec of [1, 60, 3_600, 12 * 3_600]) {
        const a = system.tick(low, undefined, sec);
        const b = system.tick(high, undefined, sec);
        expect(b.dig.roomsDug).toBe(a.dig.roomsDug);
        expect(b.dig.progress).toBe(a.dig.progress);
      }
    }
  });

  it('NEXT ROOM counts presses at the sharper press', () => {
    const low = colony({ level: 0 });
    const high = colony({ level: M.maxLevel });
    expect(nextRoom(high).presses).toBeLessThanOrEqual(nextRoom(low).presses);
  });
});

describe('saves', () => {
  it('a new game starts with no mandibles', () => {
    expect(createInitialState().dig.mandibles).toBe(0);
  });

  it('a save from before Story 9.19 gains the level at 0', () => {
    const v = 41;
    const gs = structuredClone(createInitialState()) as unknown as { dig: Record<string, unknown> };
    delete gs.dig.mandibles;
    const old: SaveData = { version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as unknown as GameState };
    expect(migrateSave(old, v - 1, v).gameState.dig.mandibles).toBe(0);
  });

  it('prestige resets the level with the run', () => {
    expect(prestige(colony({ level: M.maxLevel })).dig.mandibles).toBe(0);
  });
});
