/**
 * Story 9.25 (FR70): the first time something happens, a line explains it.
 * Invariants only; the rate comes from `data/balance/tips.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { signal } from '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { createChronicle } from '../../../../src/state/chronicle';
import { startTipWriter } from '../../../../src/ui/log/tipWriter';
import { TIPS, TIP_IDS, TIP_PREFIX, type TipId } from '../../../../src/data/content/tips';
import { tipBalance } from '../../../../src/data/balance/tips';
import { TIP_CONDITIONS, dueTips } from '../../../../src/systems/Tips';
import { testActions } from '../../helpers/actions';
import { makeState } from '../../helpers/makeState';
import { Phase } from '../../../../src/phases/phases';
import { migrateSave } from '../../../../src/persistence/migrations';
import type { SaveData } from '../../../../src/persistence/SaveManager';
import { prestige } from '../../../../src/systems/PrestigeSystem';
import { createInitialState, type GameState } from '../../../../src/state/GameState';

const initial = gameState.value;
afterEach(() => {
  gameState.value = initial;
});

/** A state where every tip's condition holds. */
function everything(): GameState {
  const s = makeState({
    phase: Phase.COMBAT,
    resources: { workers: 50, larvae: 20, eggs: 5000, food: 10_000_000, nestCapacity: 50 },
    workersAssigned: { tend: 50 },
    battlesWon: 1,
    battlesLost: 1,
  });
  return {
    ...s,
    dig: { ...s.dig, roomsDug: 5, roomsByHand: 5 },
    finds: { ...s.finds, counts: { ...s.finds.counts, stone_seam: 1 } },
    starvation: { ...s.starvation, starvedWorkers: 1 },
    intrusions: { arrived: 1, taken: 0 },
    roomJobs: { ...s.roomJobs, jobs: { ...s.roomJobs.jobs, gallery: 1 } },
  };
}

/** A manual clock and timer queue. */
function clock() {
  let t = 0;
  const timers: { at: number; fn: () => void }[] = [];
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => {
      const h = { at: t + ms, fn };
      timers.push(h);
      return h;
    },
    clearTimer: (h: unknown) => {
      const i = timers.indexOf(h as never);
      if (i >= 0) timers.splice(i, 1);
    },
    pending: () => timers.length,
    advance(ms: number) {
      const end = t + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > end) break;
        timers.shift();
        t = next.at;
        next.fn();
      }
      t = end;
    },
  };
}

function writer(over: { enabled?: boolean; held?: boolean } = {}) {
  const chronicle = createChronicle();
  const actions = testActions();
  const c = clock();
  const enabled = signal(over.enabled ?? true);
  const held = signal(over.held ?? false);
  const stop = startTipWriter({ chronicle, markSeen: (id) => actions.markTipSeen(id), enabled, held, ...c });
  const tips = () => chronicle.entries.value.filter((e) => e.message.startsWith(TIP_PREFIX)).map((e) => e.message);
  return { chronicle, c, enabled, held, stop, tips };
}

describe('the tip table', () => {
  it('has a line for each trigger the story lists, each with its condition', () => {
    expect(TIP_IDS.length).toBeGreaterThanOrEqual(12);
    for (const id of TIP_IDS) {
      expect(TIPS[id].text.length).toBeGreaterThan(0);
      expect(typeof TIP_CONDITIONS[id]).toBe('function');
    }
  });

  it('a fresh game owes no tip; a state where everything happened owes them all', () => {
    expect(dueTips(createInitialState())).toEqual([]);
    expect(dueTips(everything())).toEqual([...TIP_IDS].filter((id) => TIP_CONDITIONS[id](everything())));
    expect(dueTips(everything()).length).toBeGreaterThanOrEqual(TIP_IDS.length - 2);
  });
});

describe('the writer', () => {
  it('writes each due tip once, prefixed, at most perMinute a minute, and marks it seen only when written', () => {
    gameState.value = everything();
    const w = writer();
    const due = dueTips(gameState.value);
    w.c.advance(0);
    expect(w.tips().length).toBeLessThanOrEqual(tipBalance.perMinute);
    expect(gameState.value.lifetime.tipsSeen?.length).toBe(w.tips().length);
    w.c.advance(60_000);
    expect(w.tips().length).toBeLessThanOrEqual(2 * tipBalance.perMinute);
    w.c.advance(60 * 60_000);
    expect(w.tips().length).toBe(due.length);
    expect(new Set(w.tips()).size).toBe(due.length);
    // The same triggers again: nothing more is written.
    gameState.value = { ...everything(), lifetime: gameState.value.lifetime };
    w.c.advance(60 * 60_000);
    expect(w.tips().length).toBe(due.length);
    w.stop();
  });

  it('writes nothing while an overlay is up, and catches up once it closes', () => {
    gameState.value = everything();
    const w = writer({ held: true });
    w.c.advance(10 * 60_000);
    expect(w.tips()).toEqual([]);
    w.held.value = false;
    w.c.advance(0);
    expect(w.tips().length).toBeGreaterThan(0);
    w.stop();
  });

  it('off writes none and marks none; back on, it writes the tips not yet seen', () => {
    gameState.value = everything();
    const w = writer({ enabled: false });
    w.c.advance(10 * 60_000);
    expect(w.tips()).toEqual([]);
    expect(gameState.value.lifetime.tipsSeen ?? []).toEqual([]);
    w.enabled.value = true;
    w.c.advance(0);
    expect(w.tips().length).toBeGreaterThan(0);
    w.stop();
  });

  it('a tip with a screen carries a jump to it', () => {
    gameState.value = makeState({ phase: Phase.COMBAT, battlesWon: 1 });
    const w = writer();
    w.c.advance(0);
    const line = w.chronicle.entries.value.find((e) => e.message === `${TIP_PREFIX}${TIPS.first_battle_won.text}`);
    expect(line?.target).toBe(TIPS.first_battle_won.target);
    w.stop();
  });
});

describe('the writer keeps one timer, and a stop is a stop', () => {
  it('never more than one timer pending while it writes, none after stop', () => {
    gameState.value = everything();
    const w = writer();
    for (let i = 0; i < 20; i++) {
      w.c.advance(15_000);
      expect(w.c.pending()).toBeLessThanOrEqual(1);
    }
    w.stop();
    expect(w.c.pending()).toBe(0);
    const told = w.tips().length;
    gameState.value = { ...everything(), lifetime: { ...everything().lifetime, tipsSeen: [] } };
    w.c.advance(60 * 60_000);
    expect(w.tips().length).toBe(told);
  });
});

describe('every trigger, walked one by one (Story 9.25)', () => {
  it('each tip is written exactly once though its trigger fires twice, and one that stops and starts again still comes', () => {
    for (const id of TIP_IDS) {
      if (!TIP_CONDITIONS[id](everything())) continue;
      // Only this tip is still owed: every other one counts as told.
      const others = TIP_IDS.filter((x) => x !== id);
      const owed = { ...everything(), lifetime: { ...everything().lifetime, tipsSeen: [...others] } };
      gameState.value = { ...owed, phase: Phase.EGG_LAYING, battlesWon: 0, battlesLost: 0, dig: { ...owed.dig, roomsDug: 0, crowdedThisRun: false }, finds: createInitialState().finds, starvation: createInitialState().starvation, intrusions: { arrived: 0, taken: 0 }, roomJobs: createInitialState().roomJobs, foodLostAtLimit: 0 };
      const w = writer();
      w.c.advance(0);
      gameState.value = owed;
      w.c.advance(60_000);
      gameState.value = { ...owed, lifetime: gameState.value.lifetime };
      w.c.advance(60_000);
      const line = `${TIP_PREFIX}${TIPS[id].text}`;
      expect(w.tips().filter((m) => m === line), id).toHaveLength(1);
      w.stop();
    }
  });
});

describe('the action and the save', () => {
  it('markTipSeen records a tip once', () => {
    const actions = testActions();
    gameState.value = createInitialState();
    expect(actions.markTipSeen('first_room').ok).toBe(true);
    expect(actions.markTipSeen('first_room').ok).toBe(false);
    expect(gameState.value.lifetime.tipsSeen).toEqual(['first_room']);
  });

  it('prestige keeps the tips told, so a second run is not taught again', () => {
    const s = { ...everything(), lifetime: { ...everything().lifetime, tipsSeen: ['first_room', 'first_battle_won'] } };
    expect(prestige(s).lifetime.tipsSeen).toEqual(['first_room', 'first_battle_won']);
  });

  it('the migration marks the tips a save already passed, and none a fresh save has not', () => {
    const v = 46;
    const fresh = structuredClone(createInitialState()) as unknown as { lifetime: Record<string, unknown> };
    delete fresh.lifetime.tipsSeen;
    const old = (gs: unknown): SaveData => ({ version: v - 1, timestamp: 0, playTimeMs: 0, gameState: gs as GameState });
    expect(migrateSave(old(fresh), v - 1, v).gameState.lifetime.tipsSeen).toEqual([]);
    const played = structuredClone(everything()) as unknown as { lifetime: Record<string, unknown> };
    delete played.lifetime.tipsSeen;
    const seen = migrateSave(old(played), v - 1, v).gameState.lifetime.tipsSeen ?? [];
    for (const id of ['first_room', 'first_find', 'first_starvation', 'first_intruder', 'first_room_job', 'first_battle_won', 'first_battle_lost'] as TipId[]) expect(seen).toContain(id);
    // Past Colony, the Colony tips are known.
    expect(seen).toContain('crowded');
  });
});
