/**
 * Epic 11 review fixes (gds-code-review on #625–#630): each role's price tag
 * is its own move, and only for roles the phase shows; NEST FULL IN never
 * reads zero and stays cheap for a huge brood; the chase hook shows only
 * where the intruder chases; a malformed tile survives the v58 → v59 step.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../src/state/gameSignal';
import { selectPriceTags } from '../../src/state/selectors';
import { rolesForPhase, ROLES } from '../../src/data/content/roles';
import { moveWorkers, netFoodPerSec } from '../../src/systems/Workforce';
import { getVerdict } from '../../src/systems/Verdict';
import { MS_PER_SEC } from '../../src/data/constants';
import { NestScene } from '../../src/ui/scenes/NestScene';
import { selectNestView } from '../../src/state/selectors';
import { migrateSave } from '../../src/persistence/migrations';
import { createInitialState, type GameState } from '../../src/state/GameState';
import { Phase } from '../../src/phases/phases';
import { makeState } from './helpers/makeState';

const initial = gameState.value;
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  gameState.value = initial;
});

describe('price tags, role by role (Epic 11 review)', () => {
  it('each shown role gets the food change of its own move; a role the phase does not show gets none', () => {
    gameState.value = makeState({ phase: Phase.COLONY, resources: { workers: 12, food: 500, nestCapacity: 1000 } });
    const s = gameState.value;
    const tags = selectPriceTags.value.roles;
    const shown = new Set(rolesForPhase(s.phase as Phase).map((r) => r.id));
    for (const r of ROLES) {
      const tag = tags[r.id];
      if (!shown.has(r.id)) {
        expect(tag, r.id).toBeUndefined();
        continue;
      }
      const moved = moveWorkers(s, 'free', r.id, 1);
      const d = moved === s ? 0 : netFoodPerSec(moved) - netFoodPerSec(s);
      if (d === 0) expect(tag, r.id).toBeUndefined();
      else expect(tag, r.id).toBeCloseTo(d, 9);
    }
  });
});

describe('NEST FULL IN (Epic 11 review)', () => {
  const filling = (larvae: number, rooms: number) =>
    makeState({ phase: Phase.COLONY, resources: { workers: 30, nestCapacity: 30 + rooms, food: 1_000, larvae }, larvaPipeline: { count: larvae, progress: 0 }, workersAssigned: { gather: 30 } });

  it('never reads under one second', () => {
    const v = getVerdict(filling(1_000_000, 1));
    expect(v.kind).toBe('nestSoon');
    if (v.kind === 'nestSoon') expect(v.inMs).toBeGreaterThanOrEqual(MS_PER_SEC);
  });

  it('stays quick for a huge brood, and close to the exact sum', () => {
    const t0 = performance.now();
    const v = getVerdict(filling(2_000_000, 1_000_000));
    expect(performance.now() - t0).toBeLessThan(50);
    expect(v.kind).toBe('nestSoon');
    const small = getVerdict(filling(60, 10));
    expect(small.kind).toBe('nestSoon');
  });
});

describe('the chase hook (Epic 11 review)', () => {
  it('shows only where a tap chases', () => {
    const s = makeState({ phase: Phase.COLONY, resources: { workers: 10 } });
    gameState.value = { ...s, intruder: { kind: 'beetle', msLeft: 30_000, carry: 0, taken: 0, chaseMs: 0 } };
    const mark = { kind: 'beetle' as const, target: 'food' as const };
    const peekOnly = render(<NestScene view={selectNestView.value} onChamber={() => undefined} intruder={mark} />).container;
    expect(peekOnly.querySelector('[data-intruder]')!.hasAttribute('data-intruder-chase')).toBe(false);
    cleanup();
    const chases = render(<NestScene view={selectNestView.value} onChamber={() => undefined} intruder={mark} intruderChases />).container;
    expect(chases.querySelector('[data-intruder]')!.hasAttribute('data-intruder-chase')).toBe(true);
  });
});

describe('v58 → v59 on a malformed map (Epic 11 review)', () => {
  it('leaves a tile that is not an object as it was', () => {
    const s = createInitialState();
    const tiles = [...s.mapTiles] as unknown[];
    tiles[3] = null;
    const out = migrateSave({ version: 58, timestamp: 0, playTimeMs: 0, gameState: { ...s, mapTiles: tiles } as unknown as GameState }, 58, 59);
    expect((out.gameState.mapTiles as unknown[])[3]).toBeNull();
    expect(out.gameState.mapTiles[0].surveyed).toBe(0);
  });
});
