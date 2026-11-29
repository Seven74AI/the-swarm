/**
 * Story 11.1: the report shows when the fog lifts. The gate judges the day
 * the first run's last hidden tile was revealed against
 * `pacingTargets.lastReveal`, and no later than the day Expansion ended. The
 * report also prints when the rival nest was first seen and the tiles still
 * hidden at the end of each week. Tests import the bounds; none asserts a
 * balance outcome.
 */
import { describe, it, expect } from 'vitest';
import { fogReport, formatFog, type PhaseSpan } from '../../src/sim/report';
import { Probes, type CheckInRecord } from '../../src/sim/probes';
import { pacingTargets } from '../../src/data/balance/pacing';
import { Phase } from '../../src/phases/phases';
import { DAY_MS } from '../../src/data/constants';
import { createInitialState } from '../../src/state/GameState';
import { MapSystem } from '../../src/systems/MapSystem';

const T = pacingTargets.lastReveal;
const TILES = MapSystem.GRID_SIZE * MapSystem.GRID_SIZE;

/** A check-in on `day` (from 1), in `phase`, with `hidden` tiles hidden at its start and at its end. */
const at = (i: number, day: number, phase: Phase, hidden: number, over: Partial<CheckInRecord> = {}): CheckInRecord =>
  ({
    index: i,
    phase,
    startMs: (day - 1) * DAY_MS + 1000 * i,
    hiddenAtStart: hidden,
    tilesSeen: TILES - hidden,
    prestiges: 0,
    rivalSeen: false,
    ...over,
  }) as CheckInRecord;

/** Expansion's span, entered on day 7 and ended on `endDay` (null: still open). */
const spans = (endDay: number | null): PhaseSpan[] => [
  {
    phase: Phase.EXPANSION,
    startedAtMs: 6 * DAY_MS,
    startedActiveMs: 0,
    activeMs: 0,
    realMs: 0,
    completed: endDay !== null,
    endedAtMs: endDay === null ? null : (endDay - 1) * DAY_MS,
    endedOnDay: endDay,
    endedInCheckIn: null,
  },
];

/** A run that reveals its last tile on `revealDay`, in Expansion, then plays on to `lastDay`. */
const run = (revealDay: number, lastDay: number): CheckInRecord[] => [
  at(0, 6, Phase.COMBAT, TILES),
  at(1, 7, Phase.EXPANSION, TILES - 9),
  at(2, revealDay - 1, Phase.EXPANSION, 3),
  at(3, revealDay, Phase.EXPANSION, 0),
  at(4, lastDay, Phase.SPACE, 0),
];

describe('the last-reveal gate (Story 11.1)', () => {
  it('has a lower bound below its upper bound', () => {
    expect(T.minDay).toBeGreaterThan(0);
    expect(T.maxDay).toBeGreaterThan(T.minDay);
  });

  it('passes a reveal inside the window and within Expansion, the same day counting as within', () => {
    const day = T.minDay;
    expect(fogReport(run(day, T.maxDay + 5), spans(T.maxDay), { atMs: (T.maxDay + 5) * DAY_MS }, T).verdict).toBe('pass');
    expect(fogReport(run(day, T.maxDay + 5), spans(day), { atMs: (T.maxDay + 5) * DAY_MS }, T).verdict).toBe('pass');
  });

  it('reads the reveal day from the first check-in from Expansion on that starts with nothing hidden', () => {
    const r = fogReport(run(T.minDay + 2, T.maxDay + 5), spans(T.maxDay), { atMs: (T.maxDay + 5) * DAY_MS }, T);
    expect(r.revealDay).toBe(T.minDay + 2);
    // Before Expansion the map isn't in play, so a check-in there never counts as revealed.
    const early = [at(0, 2, Phase.COMBAT, 0), ...run(T.minDay + 2, T.maxDay + 5)];
    expect(fogReport(early, spans(T.maxDay), { atMs: (T.maxDay + 5) * DAY_MS }, T).revealDay).toBe(T.minDay + 2);
  });

  it('fails a reveal before the lower bound', () => {
    const r = fogReport(run(T.minDay - 1, T.maxDay + 5), spans(T.maxDay), { atMs: (T.maxDay + 5) * DAY_MS }, T);
    expect(r.verdict).toBe('fail');
  });

  it('fails a reveal after the upper bound, or after the day Expansion ended', () => {
    expect(fogReport(run(T.maxDay + 1, T.maxDay + 5), spans(T.maxDay), { atMs: (T.maxDay + 5) * DAY_MS }, T).verdict).toBe('fail');
    // Within the window, but Expansion was already over: the map was finished in Space.
    const inSpace = fogReport(run(T.minDay + 3, T.maxDay + 5), spans(T.minDay + 2), { atMs: (T.maxDay + 5) * DAY_MS }, T);
    expect(inSpace.verdict).toBe('fail');
    expect(inSpace.reason).not.toBeNull();
  });

  it('fails a map never fully revealed, and an Expansion that never ends, once the window has passed', () => {
    const neverRevealed = [at(0, 7, Phase.EXPANSION, 30), at(1, T.maxDay + 3, Phase.SPACE, 2)];
    const r = fogReport(neverRevealed, spans(T.minDay + 5), { atMs: (T.maxDay + 3) * DAY_MS }, T);
    expect(r.revealDay).toBeNull();
    expect(r.verdict).toBe('fail');
    expect(r.reason).not.toBeNull();
    const neverEnds = fogReport(run(T.minDay + 1, T.maxDay + 3), spans(null), { atMs: (T.maxDay + 3) * DAY_MS }, T);
    expect(neverEnds.verdict).toBe('fail');
    expect(neverEnds.reason).not.toBeNull();
  });

  it('counts a check-in that ends with nothing hidden on its own day, so a gap never pushes the reveal later', () => {
    const records = [
      at(0, 7, Phase.EXPANSION, TILES - 9),
      at(1, T.minDay - 1, Phase.EXPANSION, 2, { tilesSeen: TILES }),
      at(2, T.minDay + 1, Phase.EXPANSION, 0),
    ];
    const r = fogReport(records, spans(T.maxDay), { atMs: (T.maxDay + 1) * DAY_MS }, T);
    expect(r.revealDay).toBe(T.minDay - 1);
    expect(r.verdict).toBe('fail');
  });

  it('still counts the last day of the window as inside it', () => {
    const open = fogReport([at(0, 7, Phase.EXPANSION, 30), at(1, T.maxDay, Phase.EXPANSION, 2)], spans(null), { atMs: (T.maxDay - 1) * DAY_MS + 1 }, T);
    expect(open.verdict).toBe('open');
  });

  it('fails at once when Expansion ended with tiles still hidden', () => {
    const r = fogReport([at(0, 7, Phase.EXPANSION, 30), at(1, T.minDay, Phase.SPACE, 2)], spans(T.minDay - 1), { atMs: T.minDay * DAY_MS }, T);
    expect(r.verdict).toBe('fail');
    expect(r.reason).not.toBeNull();
  });

  it('has no verdict for a run that never reaches Expansion, and stays open while the window has not passed', () => {
    const none = fogReport([at(0, 1, Phase.COLONY, TILES)], [], { atMs: DAY_MS }, T);
    expect(none.verdict).toBe('open');
    const short = fogReport([at(0, 7, Phase.EXPANSION, 30)], spans(null), { atMs: 10 * DAY_MS }, T);
    expect(short.verdict).toBe('open');
  });

  it('judges the first run only: a prestige draws a new map', () => {
    const first = run(T.minDay + 1, T.maxDay);
    const second = [at(9, T.maxDay + 1, Phase.EXPANSION, 0, { prestiges: 1 })];
    const withoutFirstReveal = first.map((c) => (c.hiddenAtStart === 0 ? { ...c, hiddenAtStart: 1, tilesSeen: TILES - 1 } : c));
    const r = fogReport([...withoutFirstReveal, ...second], spans(T.maxDay), { atMs: (T.maxDay + 1) * DAY_MS }, T);
    expect(r.revealDay).toBeNull();
    // The week rows end with the first run: none for a week only the second run reached.
    const lastFirstDay = Math.max(...first.map((c) => Math.floor(c.startMs / DAY_MS) + 1));
    expect(r.hiddenByWeek.every((w) => w.week * 7 <= lastFirstDay)).toBe(true);
  });

  it('prints the day the rival nest was first seen, and the tiles hidden at the end of each week from week 2', () => {
    const records = [
      // Entering Expansion: the whole map hidden on arrival, some of it seen by the check-in's end.
      at(0, 7, Phase.EXPANSION, TILES, { tilesSeen: 9 }),
      at(1, 13, Phase.EXPANSION, 40, { tilesSeen: TILES - 38 }),
      at(2, 15, Phase.EXPANSION, 30, { rivalSeen: true }),
      at(3, 21, Phase.EXPANSION, 20, { tilesSeen: TILES - 18, rivalSeen: true }),
    ];
    const r = fogReport(records, spans(null), { atMs: 21 * DAY_MS }, T);
    expect(r.rivalSeenDay).toBe(15);
    const week2 = r.hiddenByWeek.find((w) => w.week === 2)!;
    const week3 = r.hiddenByWeek.find((w) => w.week === 3)!;
    // Hidden at the end of a week: what the last check-in on or before that week's last day left hidden.
    expect(week2.hidden).toBe(38);
    expect(week3.hidden).toBe(18);
    expect(r.hiddenByWeek.every((w) => w.week >= 2)).toBe(true);
    const line = formatFog(r, T);
    expect(line).toContain(`${T.minDay}`);
    expect(line).toContain(`${T.maxDay}`);
    expect(line).toContain('day 15');
    expect(line).toContain('week 2 38');
    expect(line).toContain('n/a');
    expect(formatFog({ ...r, verdict: 'fail', reason: 'Expansion never ended' }, T)).toContain('FAIL (Expansion never ended)');
  });

  it('shows a week before Expansion as all hidden', () => {
    const r = fogReport([at(0, 3, Phase.COMBAT, TILES), at(1, 16, Phase.EXPANSION, 40, { tilesSeen: TILES - 40 })], spans(null), { atMs: 16 * DAY_MS }, T);
    expect(r.hiddenByWeek.find((w) => w.week === 2)!.hidden).toBe(TILES);
  });
});

describe('the probes record when the rival nest is seen (Story 11.1)', () => {
  it('records rivalSeen from the rival nest tile being discovered', () => {
    const base = createInitialState();
    const map = new MapSystem().generateMap(base, 1);
    const rival = map.rivalNest;
    expect(rival).not.toBeNull();
    const hidden = { ...map, phase: Phase.EXPANSION as string };
    const seen = { ...hidden, mapTiles: hidden.mapTiles.map((t, i) => (i === rival ? { ...t, discovered: true } : t)) };
    const p = new Probes(hidden);
    p.beginCheckIn(0, hidden, 0);
    p.beginCheckIn(1, seen, DAY_MS);
    p.endCheckIn();
    const [a, b] = p.report().checkIns;
    expect(a.rivalSeen).toBe(false);
    expect(b.rivalSeen).toBe(true);
  });
});
