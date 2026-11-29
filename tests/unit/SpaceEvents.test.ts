/**
 * Story 7.6 (FR53 Phase 5 depth, FR19): Space has its own decisions and its
 * story. Three events fire only in Space, each with a cost on every choice;
 * Space has an entry and a near-goal beat; the next-action rule never spends
 * the stocks Space's goal counts off the critical path.
 */
import { describe, it, expect } from 'vitest';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { DECISIONS, getDecision, type DecisionId } from '../../src/data/content/decisions';
import { applyChoice, canChoose, isEligible } from '../../src/systems/DecisionSystem';
import { MVP_PHASES, NARRATIVE_BEATS, beatsFor } from '../../src/data/content/narrative';
import { REVEAL_LINES } from '../../src/data/content/phaseReveal';
import { getNextAction } from '../../src/systems/NextAction';
import { SPACE_TO_TRANSCENDENCE } from '../../src/phases/transitions';

const SPACE_EVENTS: readonly DecisionId[] = ['solar_flare', 'derelict_signal', 'rival_colony_ship'];
const SPACE_KEYS = ['voidCrystals', 'antimatter', 'darkMatter'] as const;

function inSpace(over: Partial<GameState> = {}): GameState {
  const s = createInitialState();
  return {
    ...s,
    phase: Phase.SPACE,
    spaceship: { ...s.spaceship, level: 1 },
    soldiers: { ...s.soldiers, scouts: 10 },
    resources: { ...s.resources, voidCrystals: 500, antimatter: 500, darkMatter: 500 },
    ...over,
  };
}

const exploring = (s: GameState): GameState => ({
  ...s,
  spaceExplorations: [
    { id: 'spc_1', status: 'running', destination: 'MARS', remainingMs: 1_000, durationMs: 9_000, risk: 0.3 },
    { id: 'spc_2', status: 'running', destination: 'SATURN', remainingMs: 8_000, durationMs: 9_000, risk: 0.4 },
  ],
});

describe('Space’s own decision events (Story 7.6)', () => {
  it('three events fire only in Space; Scout Report stays an Expansion and Space event', () => {
    for (const id of SPACE_EVENTS) expect(getDecision(id).phases).toEqual([Phase.SPACE]);
    const onlySpace = DECISIONS.filter((d) => d.phases.length === 1 && d.phases[0] === Phase.SPACE);
    expect(onlySpace.length).toBeGreaterThanOrEqual(3);
    expect(getDecision('scout_report').phases).toEqual([Phase.EXPANSION, Phase.SPACE]);
  });

  it('every choice costs something: a stock spent or put at risk, or the ship turned back', () => {
    for (const id of SPACE_EVENTS) {
      for (const c of getDecision(id).choices) {
        const spends = c.effects.some((e) => (e.kind === 'add' && e.amount < 0) || e.kind === 'lose_percent' || e.kind === 'recall_exploration');
        expect(spends || !!c.risk, `${id}.${c.id}`).toBe(true);
      }
    }
  });

  it('a solar flare needs a ship out; the others need only Space', () => {
    expect(isEligible(inSpace(), getDecision('solar_flare'))).toBe(false);
    expect(isEligible(exploring(inSpace()), getDecision('solar_flare'))).toBe(true);
    expect(isEligible(inSpace(), getDecision('derelict_signal'))).toBe(true);
    expect(isEligible(inSpace(), getDecision('rival_colony_ship'))).toBe(true);
  });

  it('turning back a ship drops the one furthest from home, with nothing, and never a resource below 0', () => {
    const s = exploring(inSpace());
    const out = applyChoice(s, getDecision('solar_flare'), 'recall');
    expect(out.spaceExplorations.map((e) => e.id)).toEqual(['spc_1']);
    expect(out.resources.voidCrystals).toBeLessThan(s.resources.voidCrystals);
    const ignored = applyChoice(s, getDecision('solar_flare'), 'ignore');
    expect(ignored.spaceExplorations).toHaveLength(1);
    for (const k of SPACE_KEYS) expect(ignored.resources[k]).toBeGreaterThanOrEqual(0);
  });

  it('a choice that needs a stock the colony lacks cannot be taken, and leaves the state as it was', () => {
    const poor = inSpace({ resources: { ...createInitialState().resources, voidCrystals: 0, antimatter: 0, darkMatter: 0 } });
    for (const id of SPACE_EVENTS) {
      const def = getDecision(id);
      for (const c of def.choices) {
        if (!c.requires || !(SPACE_KEYS as readonly string[]).includes(c.requires.stock)) continue;
        expect(canChoose(poor, def, c.id)).toBe(false);
        expect(applyChoice(poor, def, c.id)).toBe(poor);
      }
    }
  });

  it('every amount changes by whole units and the space resources stay whole', () => {
    const s = exploring(inSpace());
    for (const id of SPACE_EVENTS) {
      const def = getDecision(id);
      for (const choice of [...def.choices.map((c) => c.id), 'ignore'] as const) {
        const out = applyChoice(s, def, choice);
        for (const k of SPACE_KEYS) expect(Number.isInteger(out.resources[k])).toBe(true);
      }
    }
  });
});

describe('Space’s story (Story 7.6)', () => {
  it('Space has an entry and a near-goal beat, and the reveal reads its entry beat', () => {
    expect(MVP_PHASES).toContain(Phase.SPACE);
    expect(beatsFor(Phase.SPACE)).toBe(NARRATIVE_BEATS[Phase.SPACE]);
    expect(NARRATIVE_BEATS[Phase.SPACE].entry.text).not.toBe(NARRATIVE_BEATS[Phase.SPACE].nearGoal.text);
    expect(REVEAL_LINES[Phase.SPACE]).toBe(NARRATIVE_BEATS[Phase.SPACE].entry.text);
  });
});

describe('the next-action rule saves what Space’s goal counts (Story 7.6)', () => {
  it('off the critical path it never suggests an item that spends a space resource', () => {
    // Every building up to where the path is done, and plenty of each space resource.
    // Half of each goal stock: enough to buy the path's buildings, short of the near-goal mark where the path saves (Story 7.12).
    const half = Object.fromEntries(SPACE_TO_TRANSCENDENCE.conditions.map((c) => [c.id, Math.floor(c.target(createInitialState()) / 2)]));
    const s = inSpace({ resources: { ...createInitialState().resources, ...half } });
    // The Cryo Vault, the one Space building off the path, is never what the rule suggests.
    let st = s;
    let suggested = 0;
    for (let i = 0; i < 40; i++) {
      const n = getNextAction(st);
      if (n.kind !== 'act') break;
      expect(JSON.stringify(n.intent)).not.toContain('cryo_vault');
      suggested++;
      // Mark the suggestion as bought by raising its level, so the loop walks the whole list.
      if (n.intent.action === 'buyBuilding') st = { ...st, buildings: { ...st.buildings, [n.intent.id]: { level: st.buildings[n.intent.id].level + 1 } } };
      else break;
    }
    expect(suggested).toBeGreaterThan(0);
  });
});

describe('near Space’s goal the critical path saves too (Story 7.12)', () => {
  it('past the near-goal mark the rule suggests nothing that spends a space resource', () => {
    const near = Object.fromEntries(SPACE_TO_TRANSCENDENCE.conditions.map((c) => [c.id, Math.floor(c.target(createInitialState()) * 0.9)]));
    const s = inSpace({ resources: { ...createInitialState().resources, ...near } });
    const n = getNextAction(s);
    const spends = n.kind === 'act' && n.intent.action === 'buyBuilding';
    expect(spends).toBe(false);
  });
});

describe('no single buy takes back the goal (Story 10.2)', () => {
  it('the critical path never suggests an item that spends more than the cap share of a goal stock’s target', async () => {
    const { nextActionBalance } = await import('../../src/data/balance/nextAction');
    const { itemPrice } = await import('../../src/systems/NextAction');
    const targets = Object.fromEntries(SPACE_TO_TRANSCENDENCE.conditions.map((c) => [c.id, c.target(createInitialState())]));
    // Far below the near-goal mark, but rich enough to afford high building levels.
    const rich = Object.fromEntries(SPACE_KEYS.map((k) => [k, Math.floor(targets[k] * 0.7)]));
    let st = inSpace({ spaceship: { ...createInitialState().spaceship, level: 3 }, resources: { ...createInitialState().resources, ...rich, voidCrystals: Math.floor(targets.voidCrystals * 0.6) } });
    let buys = 0;
    for (let i = 0; i < 60; i++) {
      const n = getNextAction(st);
      if (n.kind !== 'act' || n.intent.action !== 'buyBuilding') break;
      const price = itemPrice(st, { kind: 'building', id: n.intent.id } as never) as Record<string, number>;
      for (const k of SPACE_KEYS) expect(price[k] ?? 0).toBeLessThanOrEqual(Math.floor((targets[k] * nextActionBalance.maxGoalSpendPercent) / 100));
      st = { ...st, buildings: { ...st.buildings, [n.intent.id]: { level: st.buildings[n.intent.id].level + 1 } } };
      buys++;
    }
    expect(buys).toBeGreaterThan(0);
  });
});
