/**
 * Story 11.4 (#437): the verdict warns before trouble lands. Food reads in
 * three steps (falling, runs out, starving), and a nest the waiting larvae
 * will fill reads `NEST FULL IN <t>`. Bounds come from `verdictBalance`;
 * no number is restated.
 */
import { describe, expect, it } from 'vitest';
import { getVerdict, verdictText } from '../../../src/systems/Verdict';
import { VERDICT_COPY, VERDICT_ORDER } from '../../../src/data/content/verdicts';
import { verdictBalance } from '../../../src/data/balance/verdict';
import { netFoodPerSec } from '../../../src/systems/Workforce';
import { Phase } from '../../../src/phases/phases';
import { makeState } from '../helpers/makeState';
import { freeRooms } from '../../../src/systems/Brood';
import { MS_PER_SEC } from '../../../src/data/constants';
import { formatTime } from '../../../src/utils/format';
import type { GameState } from '../../../src/state/GameState';

const colony = (over: Parameters<typeof makeState>[0] = {}) => makeState({ phase: Phase.COLONY, ...over });
/** Food falling: tenders eat and nobody gathers. */
const hungry = (food: number) => colony({ resources: { workers: 20, food, nestCapacity: 100, eggs: 0, larvae: 0 }, workersAssigned: { tend: 20 } });
/** Food that lasts `ms` at the hungry colony's net rate. */
const lasting = (ms: number): GameState => {
  const net = -netFoodPerSec(hungry(1_000));
  return hungry(Math.ceil((ms / MS_PER_SEC) * net));
};
/** A fed nest with free rooms and `larvae` waiting to fill them. */
const filling = (larvae: number, rooms = 10) =>
  colony({ resources: { workers: 30, nestCapacity: 30 + rooms, food: 1_000, larvae }, larvaPipeline: { count: larvae, progress: 0 }, workersAssigned: { gather: 30 } });

const STEPS = ['falling', 'runsOut', 'starving'] as const;
function step(s: GameState): (typeof STEPS)[number] | null {
  const v = getVerdict(s);
  if (v.kind === 'starving') return 'starving';
  if (v.kind !== 'food') return null;
  const t = verdictText(v);
  if (t.startsWith(VERDICT_COPY.foodFalling('').trim())) return 'falling';
  if (t.startsWith(VERDICT_COPY.foodRunsOut('').trim())) return 'runsOut';
  return null;
}

describe('food reads in three steps (Story 11.4)', () => {
  it('has a positive bound between FALLING and RUNS OUT', () => {
    expect(verdictBalance.runsOutWithinMs).toBeGreaterThan(0);
  });

  it('reads FOOD FALLING · LASTS <t> with a long runway, FOOD RUNS OUT IN <t> within the bound, STARVING once empty', () => {
    const long = lasting(verdictBalance.runsOutWithinMs * 3);
    const short = lasting(verdictBalance.runsOutWithinMs / 3);
    expect(step(long)).toBe('falling');
    expect(step(short)).toBe('runsOut');
    expect(step(hungry(0))).toBe('starving');
    const v = getVerdict(long);
    if (v.kind !== 'food') throw new Error('expected a food verdict');
    expect(verdictText(v)).toBe(VERDICT_COPY.foodFalling(formatTime(v.runwayMs).toUpperCase()));
    const w = getVerdict(short);
    if (w.kind !== 'food') throw new Error('expected a food verdict');
    expect(verdictText(w)).toBe(VERDICT_COPY.foodRunsOut(formatTime(w.runwayMs).toUpperCase()));
  });

  it('a longer runway never shows a worse step', () => {
    const runways = [0.1, 0.5, 0.9, 1.1, 2, 5].map((k) => k * verdictBalance.runsOutWithinMs);
    const ranks = runways.map((ms) => {
      const st = step(lasting(ms));
      expect(st).not.toBeNull();
      return STEPS.indexOf(st!);
    });
    for (let i = 1; i < ranks.length; i++) expect(ranks[i]).toBeLessThanOrEqual(ranks[i - 1]);
  });
});

describe('the step bound (Story 11.4)', () => {
  it('a runway exactly at the bound already reads RUNS OUT IN; one just above it reads FALLING', () => {
    const at = getVerdict(lasting(verdictBalance.runsOutWithinMs));
    if (at.kind !== 'food') throw new Error('expected a food verdict');
    const t = (ms: number) => verdictText({ ...at, runwayMs: ms });
    expect(t(verdictBalance.runsOutWithinMs).startsWith(VERDICT_COPY.foodRunsOut('').trim())).toBe(true);
    expect(t(verdictBalance.runsOutWithinMs + 1).startsWith(VERDICT_COPY.foodFalling('').trim())).toBe(true);
  });
});

describe('NEST FULL IN <t> (Story 11.4)', () => {
  it('sits after the full nest and before growing', () => {
    expect(VERDICT_ORDER).toEqual(['starving', 'food', 'limit', 'nest', 'nestSoon', 'growing']);
  });

  it('shows when the larvae waiting will fill the free rooms, with a time', () => {
    const s = filling(25, 10);
    expect(freeRooms(s)).toBeGreaterThan(0);
    const v = getVerdict(s);
    expect(v.kind).toBe('nestSoon');
    if (v.kind !== 'nestSoon') return;
    expect(v.inMs).toBeGreaterThan(0);
    expect(Number.isInteger(v.inMs)).toBe(true);
    expect(verdictText(v)).toBe(VERDICT_COPY.nestSoon(formatTime(v.inMs).toUpperCase()));
  });

  it('matches the time the real tick takes to fill the rooms, small broods included', async () => {
    const { ResourceSystem } = await import('../../../src/systems/ResourceSystem');
    const { EventBus } = await import('../../../src/engine/EventBus');
    const system = new ResourceSystem(new EventBus());
    const stepSec = 1;
    for (const [larvae, rooms] of [[1, 1], [10, 10], [25, 10]] as const) {
      let s = filling(larvae, rooms);
      const v = getVerdict(s);
      if (v.kind !== 'nestSoon') throw new Error('expected nestSoon');
      // Only the larvae count, so no eggs hatch into the pipeline meanwhile.
      s = { ...s, resources: { ...s.resources, eggs: 0 }, eggPipeline: { count: 0, progress: 0 } };
      let elapsed = 0;
      while (freeRooms(s) > 0 && elapsed < 10 * v.inMs) {
        s = system.tick(s, undefined, stepSec);
        elapsed += stepSec * MS_PER_SEC;
      }
      expect(Math.abs(elapsed - v.inMs) / v.inMs).toBeLessThan(0.05);
    }
  });

  it('more larvae waiting never fill the nest later', () => {
    const times = [11, 15, 30, 60].map((n) => getVerdict(filling(n, 10))).map((v) => (v.kind === 'nestSoon' ? v.inMs : Infinity));
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeLessThanOrEqual(times[i - 1]);
  });

  it('never shows while the nest is already full, or when the brood would not fill it', () => {
    expect(getVerdict(colony({ resources: { workers: 30, nestCapacity: 30, food: 1_000, larvae: 7 }, larvaPipeline: { count: 7, progress: 0 }, workersAssigned: { gather: 30 } })).kind).toBe('nest');
    expect(getVerdict(filling(3, 10)).kind).toBe('growing');
    expect(getVerdict(filling(0, 10)).kind).toBe('growing');
  });
});
