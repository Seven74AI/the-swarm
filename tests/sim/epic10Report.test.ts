/**
 * Story 10.1: the report shows whether a post-week check-in stops (a p90
 * bound beside the median, so a wall can't pass as a long check-in), and where
 * a second run spends its days (per phase, with the LP it left unspent).
 */
import { describe, it, expect } from 'vitest';
import { percentile, phaseCheckIns, phaseDays, formatSecondRun, formatPhaseCheckIns, type PacingRow, type SecondRunReport } from '../../src/sim/report';
import type { CheckInRecord } from '../../src/sim/probes';
import { pacingTargets } from '../../src/data/balance/pacing';
import { Phase } from '../../src/phases/phases';
import { DAY_MS, HOUR_MS } from '../../src/data/constants';

const record = (i: number, over: Partial<CheckInRecord>): CheckInRecord =>
  ({
    index: i,
    phase: Phase.EXPANSION,
    startMs: 8 * DAY_MS + i * HOUR_MS,
    activeMs: 100_000,
    actions: 3,
    decisionsAvailable: 1,
    ...over,
  }) as CheckInRecord;

describe('percentile (Story 10.1)', () => {
  it('is null for no values and never outside the values', () => {
    expect(percentile([], 90)).toBeNull();
    const values = [5, 1, 9, 3, 7];
    const p = percentile(values, 90)!;
    expect(p).toBeGreaterThanOrEqual(Math.min(...values));
    expect(p).toBeLessThanOrEqual(Math.max(...values));
  });

  it('never falls as the percentile rises', () => {
    const values = [10, 40, 20, 80, 60, 30];
    expect(percentile(values, 90)!).toBeGreaterThanOrEqual(percentile(values, 50)!);
  });
});

describe("a phase's check-ins stop (Story 10.1)", () => {
  const target = pacingTargets.phases.find((t) => t.phase === Phase.EXPANSION)!.checkIns!;

  it('every post-week check-in target carries a p90 bound above its median window', () => {
    for (const p of [Phase.EXPANSION, Phase.SPACE]) {
      const t = pacingTargets.phases.find((x) => x.phase === p)!.checkIns!;
      expect(t.p90MaxMs).toBeGreaterThan(t.medianMs.max);
    }
  });

  it('fails when the median passes but the slowest tenth runs past the bound', () => {
    const inWindow = (target.medianMs.min + target.medianMs.max) / 2;
    const good = Array.from({ length: 10 }, (_, i) => record(i, { activeMs: inWindow }));
    expect(phaseCheckIns(good, Phase.EXPANSION, 7, target).verdict).toBe('pass');
    // Three of ten check-ins far past the bound: the median is unchanged, the p90 is over.
    const slog = good.map((c, i) => (i < 3 ? { ...c, activeMs: target.p90MaxMs * 2 } : c));
    const judged = phaseCheckIns(slog, Phase.EXPANSION, 7, target);
    expect(judged.medianMs).toBe(inWindow);
    expect(judged.p90Ms!).toBeGreaterThan(target.p90MaxMs);
    expect(judged.verdict).toBe('fail');
  });
});

describe("a run's days per phase (Story 10.1)", () => {
  it('groups Phases 1–3 as onboarding and splits the rest at each entry, up to the end', () => {
    const entries = [
      { phase: Phase.EGG_LAYING, atMs: 0 },
      { phase: Phase.COLONY, atMs: HOUR_MS },
      { phase: Phase.COMBAT, atMs: 2 * HOUR_MS },
      { phase: Phase.EXPANSION, atMs: 6 * DAY_MS },
      { phase: Phase.SPACE, atMs: 40 * DAY_MS },
    ];
    const days = phaseDays(entries, 60 * DAY_MS);
    expect(days.map((d) => d.label)).toEqual(['onboarding', Phase.EXPANSION, Phase.SPACE]);
    const total = days.reduce((a, d) => a + d.ms, 0);
    expect(total).toBe(60 * DAY_MS);
    for (const d of days) expect(d.ms).toBeGreaterThanOrEqual(0);
    // An entry after the end counts no time, and nothing runs past the end.
    const cut = phaseDays([...entries, { phase: Phase.TRANSCENDENCE, atMs: 70 * DAY_MS }], 60 * DAY_MS);
    expect(cut.reduce((a, d) => a + d.ms, 0)).toBe(60 * DAY_MS);
    expect(cut.map((d) => d.label)).not.toContain(Phase.TRANSCENDENCE);
  });
});

describe('the second-run line (Story 10.1)', () => {
  it('prints each run’s phases and the LP left unspent', () => {
    const r: SecondRunReport = {
      furthest: Phase.TRANSCENDENCE,
      firstMs: 60 * DAY_MS,
      secondMs: 40 * DAY_MS,
      sharePercent: 67,
      verdict: 'fail',
      firstDays: [
        { label: 'onboarding', ms: 6 * DAY_MS },
        { label: Phase.EXPANSION, ms: 34 * DAY_MS },
        { label: Phase.SPACE, ms: 20 * DAY_MS },
      ],
      secondDays: [
        { label: 'onboarding', ms: 4 * DAY_MS },
        { label: Phase.EXPANSION, ms: 20 * DAY_MS },
        { label: Phase.SPACE, ms: 16 * DAY_MS },
      ],
      unspentLp: 142,
    };
    const text = formatSecondRun(r, pacingTargets.secondRun.maxSharePercent);
    expect(text).toContain('onboarding');
    expect(text).toContain(Phase.EXPANSION);
    expect(text).toContain('142 LP');
  });
});

describe('the printed check-in line (Story 10.1)', () => {
  it('shows the p90 beside the median, and the bound beside the window', () => {
    const target = pacingTargets.phases.find((t) => t.phase === Phase.EXPANSION)!;
    const checkIns = phaseCheckIns(Array.from({ length: 10 }, (_, i) => record(i, {})), Phase.EXPANSION, 7, target.checkIns!);
    const row = {
      target,
      span: { phase: Phase.EXPANSION, startedAtMs: 7 * DAY_MS, startedActiveMs: 0, activeMs: 0, realMs: 0 },
      verdict: { active: 'ok', realTime: 'ok' },
      checkIns,
    } as unknown as PacingRow;
    const line = formatPhaseCheckIns(row);
    expect(line.indexOf('median')).toBeGreaterThanOrEqual(0);
    expect(line.indexOf('p90')).toBeGreaterThan(line.indexOf('median'));
    expect(line).toContain('p90 ≤');
  });
});

describe('a second run that never gets back (Story 10.1)', () => {
  it('prints no unspent LP', () => {
    const r: SecondRunReport = {
      furthest: Phase.TRANSCENDENCE,
      firstMs: 60 * DAY_MS,
      secondMs: null,
      sharePercent: null,
      verdict: 'fail',
      firstDays: [{ label: 'onboarding', ms: 6 * DAY_MS }],
      secondDays: [{ label: 'onboarding', ms: 6 * DAY_MS }],
      unspentLp: null,
    };
    const text = formatSecondRun(r, pacingTargets.secondRun.maxSharePercent);
    expect(text).toContain('never got back');
    expect(text).not.toContain('LP unspent');
  });
});
