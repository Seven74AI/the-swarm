import { createInitialState, type GameState } from '../state/GameState';
import { Phase, PHASE_ORDER } from '../phases/phases';
import { DAY_MS, PERCENT } from '../data/constants';
import { simBalance } from '../data/balance/sim';
import { pacingReportDefaults, pacingTargets, type FirstWeekGates, type PacingTargets, type PhaseTarget } from '../data/balance/pacing';
import { formatFull, formatTime } from '../utils/format';
import { SimRunner, runSim, type SimResult } from './runner';
import { firstWeekSchedule, type CheckInSchedule } from './schedule';
import { defaultPolicy, maxArmyPolicy, prestigePolicy, type PlayerPolicy, type SimRhythm } from './policy';
import type { CheckInRecord, EggSample, Payoff, ProbeReport, SpaceStock, StoneSink } from './probes';
import { MUTATIONS } from '../systems/MutationSystem';
import { MapSystem } from '../systems/MapSystem';
import { entropyBalance } from '../data/balance/entropy';
import { isPrestigeAvailable, prestige } from '../systems/PrestigeSystem';
import type { BuildingType } from '../systems/BuildingSystem';
import { BUILDING_UNLOCK_PHASE } from '../data/content/buildings';

export type { PacingTargets, PhaseTarget } from '../data/balance/pacing';

/** How long one phase lasted in a run (Story 3.9). */
export interface PhaseSpan {
  readonly phase: string;
  /** Real time and time played since the run started, when the phase was entered. */
  readonly startedAtMs: number;
  readonly startedActiveMs: number;
  /** Time played in the phase. */
  readonly activeMs: number;
  /** Real time in the phase, gaps included. */
  readonly realMs: number;
  /** False for the phase the run ended in: its times are lower bounds. */
  readonly completed: boolean;
  /** Real time since the run started when the next phase was entered; null while open. */
  readonly endedAtMs: number | null;
  /** The day (from 1) it ended on; null while open. */
  readonly endedOnDay: number | null;
  /** The check-in (from 0) it ended in; null while open. */
  readonly endedInCheckIn: number | null;
}

/** Against a target: `fast` (done before the window), `ok`, `slow` (after it), `open` (not done yet, window not passed), `none` (no target). */
export type Verdict = 'fast' | 'ok' | 'slow' | 'open' | 'none';

/** Where the run ended: how judging an open phase knows the window has passed. */
export interface RunEnd {
  readonly atMs: number;
  /** Check-ins played. */
  readonly checkIns: number;
}

/** Every phase entered, from its entry to the next one's (or to the end of the run). Pure. */
export function phaseSpans(probes: ProbeReport, end: { readonly atMs: number; readonly activeMs: number }): PhaseSpan[] {
  const entries = probes.phaseEntries;
  return entries.map((e, i) => {
    const next = entries[i + 1];
    if (!next) {
      return { phase: e.phase, startedAtMs: e.atMs, startedActiveMs: e.activeMs, activeMs: end.activeMs - e.activeMs, realMs: end.atMs - e.atMs, completed: false, endedAtMs: null, endedOnDay: null, endedInCheckIn: null };
    }
    return {
      phase: e.phase,
      startedAtMs: e.atMs,
      startedActiveMs: e.activeMs,
      activeMs: next.activeMs - e.activeMs,
      realMs: next.atMs - e.atMs,
      completed: true,
      endedAtMs: next.atMs,
      endedOnDay: Math.floor(next.atMs / DAY_MS) + 1,
      endedInCheckIn: next.checkIn,
    };
  });
}

function judgeActive(span: PhaseSpan, target: PhaseTarget): Verdict {
  if (!target.activeMs) return 'none';
  if (span.activeMs > target.activeMs.max) return 'slow';
  if (!span.completed) return 'open';
  return span.activeMs < target.activeMs.min ? 'fast' : 'ok';
}

function judgeRealTime(span: PhaseSpan, target: PhaseTarget, run: RunEnd): Verdict {
  const t = target.finish;
  if (t.kind === 'checkIns') {
    if (span.endedInCheckIn === null) return run.checkIns >= t.within ? 'slow' : 'open';
    return span.endedInCheckIn < t.within ? 'ok' : 'slow';
  }
  // Still open on the run's last day: SLOW once that day has reached the window's end (Story 6.1).
  if (span.endedOnDay === null) return Math.floor(run.atMs / DAY_MS) + 1 >= t.toDay ? 'slow' : 'open';
  if (span.endedOnDay < t.fromDay) return 'fast';
  if (t.afterCheckIns !== undefined && span.endedInCheckIn !== null && span.endedInCheckIn < t.afterCheckIns) return 'fast';
  return span.endedOnDay > t.toDay ? 'slow' : 'ok';
}

/** A phase the run never reached (Story 6.1): SLOW once the run has played past its window, else open; never a pass. Pure. */
export function notReached(target: PhaseTarget, run: RunEnd): { active: Verdict; realTime: Verdict } {
  const t = target.finish;
  const past = t.kind === 'days' ? Math.floor(run.atMs / DAY_MS) + 1 >= t.toDay : run.checkIns >= t.within;
  return { active: target.activeMs ? 'open' : 'none', realTime: past ? 'slow' : 'open' };
}

/** A phase's span against its GDD target (Story 3.9). Pure. */
export function judgeSpan(span: PhaseSpan, target: PhaseTarget, run: RunEnd = { atMs: 0, checkIns: 0 }): { active: Verdict; realTime: Verdict } {
  return { active: judgeActive(span, target), realTime: judgeRealTime(span, target, run) };
}

/** The share (whole %, floored) of the eggs in the samples `inWindow` keeps that came from tapping; null when none were laid. Pure. */
export function tapShare(eggs: readonly EggSample[], inWindow: (e: EggSample) => boolean): number | null {
  let laid = 0;
  let tapped = 0;
  for (const e of eggs) {
    if (!inWindow(e)) continue;
    laid += e.laid;
    tapped += e.tapped;
  }
  return laid > 0 ? Math.floor((tapped * 100) / laid) : null;
}

/** The median; null for no values. Pure. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** The `p`th percentile (nearest rank, 0 < p ≤ 100); null for no values. Pure (Story 10.1). */
export function percentile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil((p / PERCENT) * sorted.length)));
  return sorted[rank - 1];
}

/** Percentile of the slowest check-ins the post-week bound reads (Story 10.1). */
const SLOW_PERCENTILE = 90;

/**
 * The check-ins where nothing was affordable within `limitMs` (GDD: a pacing
 * defect): on arrival the soonest move was more than `limitMs` away (or never
 * came at the current rates), and the check-in's own play opened none either
 * (no move landed). Taps alone don't count as a move. Pure.
 */
export function idleCheckIns(checkIns: readonly CheckInRecord[], limitMs: number): CheckInRecord[] {
  return checkIns.filter((c) => c.actions === 0 && (c.waitMs === null || c.waitMs > limitMs));
}

/** The food lost at the limit in one day of the run (Story 9.15). */
export interface DayFoodLost {
  /** The day, from 1. */
  readonly day: number;
  readonly lost: number;
}

/**
 * Food lost at the limit, per day (Story 9.15): from the running count each
 * check-in records when it ends, so a day's loss is what was added by the end
 * of its last check-in since the day before. Pure.
 */
export function foodLostPerDay(checkIns: readonly CheckInRecord[]): DayFoodLost[] {
  return runningPerDay(checkIns, (c) => c.foodLostAtLimit).map(({ day, added }) => ({ day, lost: added }));
}

/** The finds of each day of the run (Story 9.22), from the running count each check-in records. Pure. */
export function findsPerDay(checkIns: readonly CheckInRecord[]): { readonly day: number; readonly finds: number }[] {
  return runningPerDay(checkIns, (c) => c.finds).map(({ day, added }) => ({ day, finds: added }));
}

/** The intruders of each day and what they took (Story 9.23), from the running counts. Pure. */
export function intrudersPerDay(checkIns: readonly CheckInRecord[]): { readonly day: number; readonly intruders: number; readonly harm: number }[] {
  const n = runningPerDay(checkIns, (c) => c.intruders);
  const h = runningPerDay(checkIns, (c) => c.intruderHarm);
  return n.map(({ day, added }, i) => ({ day, intruders: added, harm: h[i]?.added ?? 0 }));
}

/** Tiles claimed at the end of each day with check-ins (Story 6.2). Pure. */
export function tilesPerDay(checkIns: readonly CheckInRecord[]): { readonly day: number; readonly tiles: number }[] {
  const out = new Map<number, number>();
  for (const c of checkIns) out.set(Math.floor(c.startMs / DAY_MS) + 1, c.tilesOwned);
  return [...out.entries()].map(([day, tiles]) => ({ day, tiles }));
}

/** Expeditions sent each day and the tiles seen at its end (Story 6.5). Pure. */
export function expeditionsPerDay(checkIns: readonly CheckInRecord[]): { readonly day: number; readonly sent: number; readonly seen: number }[] {
  const out = new Map<number, { sent: number; seen: number }>();
  for (const c of checkIns) {
    const day = Math.floor(c.startMs / DAY_MS) + 1;
    const cur = out.get(day) ?? { sent: 0, seen: 0 };
    out.set(day, { sent: cur.sent + (c.byAction.startExpedition ?? 0), seen: c.tilesSeen });
  }
  return [...out.entries()].map(([day, v]) => ({ day, ...v }));
}

/** Explorations and probes launched each day (Story 7.1), from the running counts. Pure. */
export function launchesPerDay(checkIns: readonly CheckInRecord[]): { readonly day: number; readonly explorations: number; readonly probes: number }[] {
  const e = runningPerDay(checkIns, (c) => c.explorationsStarted);
  const p = runningPerDay(checkIns, (c) => c.probesStarted);
  return e.map(({ day, added }, i) => ({ day, explorations: added, probes: p[i]?.added ?? 0 }));
}

const SPACE_ON = PHASE_ORDER.indexOf(Phase.SPACE);

/** The space resources held at the end of each day with a check-in in Space or later (Story 7.1). Pure. */
export function spaceResourcesPerDay(checkIns: readonly CheckInRecord[]): ({ readonly day: number } & SpaceStock)[] {
  const out = new Map<number, SpaceStock>();
  for (const c of checkIns) {
    if (PHASE_ORDER.indexOf(c.phase as Phase) < SPACE_ON) continue;
    out.set(Math.floor(c.startMs / DAY_MS) + 1, c.space);
  }
  return [...out.entries()].map(([day, v]) => ({ day, ...v }));
}

/** Prestiges made from Transcendence (Story 7.1: a loop, so the report counts them). Pure. */
export function transcendencePrestiges(checkIns: readonly CheckInRecord[]): number {
  let n = 0;
  let before = checkIns[0]?.prestiges ?? 0;
  for (const c of checkIns) {
    if (c.phase === Phase.TRANSCENDENCE) n += Math.max(0, c.prestiges - before);
    before = c.prestiges;
  }
  return n;
}

/** Batch 3's flavour verdicts (Story 9.28). */
export interface FlavourReport {
  readonly finds: GateVerdict;
  readonly intruders: GateVerdict;
  /** Each stone sink with its purchases, stone and first day, and whether all came by `sinksByDay`. */
  readonly sinks: readonly { readonly sink: StoneSink; readonly count: number; readonly stone: number; readonly firstDay: number | null }[];
  readonly sinksVerdict: GateVerdict;
}

/** Judge batch 3's bounds (Story 9.28) from the per-day counts and the sinks. Pure. */
export function flavourReport(
  finds: readonly { readonly day: number; readonly finds: number }[],
  intruders: readonly { readonly day: number; readonly intruders: number }[],
  sinks: ProbeReport['stoneSinks'],
  b: PacingTargets['flavour'],
  /** The days the run played (a run shorter than `sinksByDay` with a sink still unbought is open, not failed). */
  daysPlayed: number = Infinity,
): FlavourReport {
  const inDays = <T extends { readonly day: number }>(xs: readonly T[]) => xs.filter((d) => d.day >= b.fromDay && d.day <= b.toDay);
  const judge = (xs: readonly number[], bound: { readonly min: number; readonly max: number }): GateVerdict =>
    xs.length < b.toDay - b.fromDay + 1 ? 'open' : xs.every((n) => n >= bound.min && n <= bound.max) ? 'pass' : 'fail';
  const rows = (Object.keys(sinks) as StoneSink[]).map((sink) => {
    const r = sinks[sink];
    return { sink, count: r.count, stone: r.stone, firstDay: r.firstAtMs === null ? null : Math.floor(r.firstAtMs / DAY_MS) + 1 };
  });
  return {
    finds: judge(inDays(finds).map((d) => d.finds), b.findsPerDay),
    intruders: judge(inDays(intruders).map((d) => d.intruders), b.intrudersPerDay),
    sinks: rows,
    sinksVerdict: rows.every((r) => r.firstDay !== null && r.firstDay <= b.sinksByDay)
      ? 'pass'
      : daysPlayed < b.sinksByDay && rows.every((r) => r.firstDay === null || r.firstDay <= b.sinksByDay)
        ? 'open'
        : 'fail',
  };
}

/** What a running count (recorded as each check-in ends) added on each day, from 1. Pure. */
function runningPerDay(checkIns: readonly CheckInRecord[], count: (c: CheckInRecord) => number): { readonly day: number; readonly added: number }[] {
  if (checkIns.length === 0) return [];
  const lastDay = Math.floor(checkIns[checkIns.length - 1].startMs / DAY_MS) + 1;
  const out: { day: number; added: number }[] = [];
  let before = 0;
  let i = 0;
  for (let day = 1; day <= lastDay; day++) {
    let upTo = before;
    for (; i < checkIns.length && Math.floor(checkIns[i].startMs / DAY_MS) + 1 <= day; i++) upTo = Math.max(upTo, count(checkIns[i]));
    out.push({ day, added: upTo - before });
    before = upTo;
  }
  return out;
}

/** One phase's crowded check-ins (Story 9.13): how many started with crowding biting, of how many. */
export interface CrowdedShare {
  readonly phase: string;
  readonly checkIns: number;
  readonly crowded: number;
  /** Whole percent (floored, so 100 only when every one did) of the phase's check-ins that started crowded. */
  readonly percent: number;
}

/** Per phase, in the order the run met them, the share of check-ins that started crowded (Story 9.13). Pure. */
export function crowdedShares(checkIns: readonly CheckInRecord[]): CrowdedShare[] {
  const phases: string[] = [];
  for (const c of checkIns) if (!phases.includes(c.phase)) phases.push(c.phase);
  return phases.map((phase) => {
    const inPhase = checkIns.filter((c) => c.phase === phase);
    const crowded = inPhase.filter((c) => c.startCrowded).length;
    return { phase, checkIns: inPhase.length, crowded, percent: Math.floor((crowded * PERCENT) / inPhase.length) };
  });
}

/** A run of consecutive check-ins that starved (Story 9.16): first and last check-in index, and how many. */
export interface StarvingStretch {
  readonly from: number;
  readonly to: number;
  readonly checkIns: number;
}

export interface StarvationReport {
  /** Deaths each check-in saw, the absence before it included. */
  readonly deathsPerCheckIn: readonly number[];
  readonly stretches: readonly StarvingStretch[];
  /** No more than the bound's deaths in session 1. */
  readonly session1: GateVerdict;
  /** No stretch in the bound's days longer than its check-ins. */
  readonly stretch: GateVerdict;
}

/** Starvation's deaths, stretches and bounds (Story 9.16). Pure. */
export function starvationReport(checkIns: readonly CheckInRecord[], bounds: PacingTargets['starvation']): StarvationReport {
  const deathsPerCheckIn = checkIns.map((c, i) => Math.max(0, c.starvedTotal - (i > 0 ? checkIns[i - 1].starvedTotal : 0)));
  const stretches: StarvingStretch[] = [];
  for (let i = 0; i < checkIns.length; i++) {
    if (!checkIns[i].starving) continue;
    let j = i;
    while (j + 1 < checkIns.length && checkIns[j + 1].starving) j++;
    stretches.push({ from: checkIns[i].index, to: checkIns[j].index, checkIns: j - i + 1 });
    i = j;
  }
  const dayOf = (c: CheckInRecord) => Math.floor(c.startMs / DAY_MS) + 1;
  const inDays = (st: StarvingStretch) =>
    checkIns.some((c) => c.index >= st.from && c.index <= st.to && dayOf(c) >= bounds.fromDay && dayOf(c) <= bounds.toDay);
  const session1: GateVerdict = checkIns.length === 0 ? 'open' : deathsPerCheckIn[0] <= bounds.session1MaxDeaths ? 'pass' : 'fail';
  const stretch: GateVerdict = stretches.some((st) => inDays(st) && st.checkIns > bounds.maxStretchCheckIns) ? 'fail' : 'pass';
  return { deathsPerCheckIn, stretches, session1, stretch };
}

/** In how many of a phase's check-ins food, and capacity, was critical (Story 3.11). Pure. */
export function criticalMoments(checkIns: readonly CheckInRecord[], phase: string): { food: number; capacity: number } {
  const inPhase = checkIns.filter((c) => c.phase === phase);
  return { food: inPhase.filter((c) => c.foodCritical).length, capacity: inPhase.filter((c) => c.capacityCritical).length };
}

/** A first-week gate's verdict (Story 9.1): `open` while the run is too short to say. */
export type GateVerdict = 'pass' | 'fail' | 'open';

/** Combat's critical moments against their bounds (Story 9.18). */
export interface CombatMoments {
  readonly checkIns: number;
  readonly foodCritical: number;
  readonly crowded: number;
  /** The longest run of consecutive Combat check-ins that started at the crowding floor. */
  readonly longestFloorStretch: number;
  readonly food: GateVerdict;
  readonly crowding: GateVerdict;
  readonly floor: GateVerdict;
}

/** Combat's food-critical and crowded check-ins and its longest stretch at the crowding floor, judged by their bounds. Pure. */
export function combatMoments(checkIns: readonly CheckInRecord[], bounds: PacingTargets['combatMoments']): CombatMoments {
  const inPhase = checkIns.filter((c) => c.phase === bounds.phase);
  const foodCritical = inPhase.filter((c) => c.foodCritical).length;
  const crowded = inPhase.filter((c) => c.startCrowded).length;
  let longestFloorStretch = 0;
  let run = 0;
  for (const c of inPhase) {
    run = c.startAtFloor ? run + 1 : 0;
    longestFloorStretch = Math.max(longestFloorStretch, run);
  }
  if (inPhase.length === 0) return { checkIns: 0, foodCritical, crowded, longestFloorStretch, food: 'open', crowding: 'open', floor: 'open' };
  // An upper bound must not round in a wall's favour: compare whole numbers, no division.
  const withinShare = foodCritical * PERCENT <= bounds.foodCritical.maxSharePercent * inPhase.length;
  return {
    checkIns: inPhase.length,
    foodCritical,
    crowded,
    longestFloorStretch,
    food: foodCritical >= bounds.foodCritical.min && withinShare ? 'pass' : 'fail',
    crowding: crowded >= bounds.crowded.min ? 'pass' : 'fail',
    floor: longestFloorStretch <= bounds.crowded.maxFloorStretchCheckIns ? 'pass' : 'fail',
  };
}

/** Expansion's critical moments (Story 6.13), judged against `pacingTargets.expansionMoments`. */
export interface ExpansionMoments {
  readonly checkIns: number;
  readonly foodCritical: number;
  readonly longestIdleSlotStretch: number;
  readonly food: GateVerdict;
  readonly slots: GateVerdict;
}

/** Food-critical check-ins in Expansion, and the longest run that started with every expedition slot idle while a tile was hidden. Pure. */
export function expansionMoments(checkIns: readonly CheckInRecord[], bounds: PacingTargets['expansionMoments']): ExpansionMoments {
  const inPhase = checkIns.filter((c) => c.phase === bounds.phase);
  const foodCritical = inPhase.filter((c) => c.foodCritical).length;
  let longestIdleSlotStretch = 0;
  let run = 0;
  for (const c of inPhase) {
    run = c.expeditionsOut === 0 && c.hiddenAtStart > 0 ? run + 1 : 0;
    longestIdleSlotStretch = Math.max(longestIdleSlotStretch, run);
  }
  if (inPhase.length === 0) return { checkIns: 0, foodCritical, longestIdleSlotStretch, food: 'open', slots: 'open' };
  const withinShare = foodCritical * PERCENT <= bounds.foodCritical.maxSharePercent * inPhase.length;
  return {
    checkIns: inPhase.length,
    foodCritical,
    longestIdleSlotStretch,
    food: foodCritical >= bounds.foodCritical.min && withinShare ? 'pass' : 'fail',
    slots: longestIdleSlotStretch <= bounds.maxIdleSlotStretchCheckIns ? 'pass' : 'fail',
  };
}

/** When the fog lifts (Story 11.1), judged against `pacingTargets.lastReveal`. */
export interface FogReport {
  /** The day (from 1) of the first check-in, from Expansion on, that started with no hidden tile; null while any is hidden. */
  readonly revealDay: number | null;
  /** The day Expansion ended on; null while open. */
  readonly expansionEndDay: number | null;
  /** The day the rival queen's nest was first seen; null if never. */
  readonly rivalSeenDay: number | null;
  /** Tiles still hidden at the end of each week the run reached, from week 2 on. */
  readonly hiddenByWeek: readonly { readonly week: number; readonly hidden: number }[];
  readonly verdict: GateVerdict;
  /** Why the gate failed, when that isn't plain from the days. */
  readonly reason: string | null;
}

const dayOfMs = (ms: number): number => Math.floor(ms / DAY_MS) + 1;
const WEEK_DAYS = 7;

/**
 * The first run's map from Expansion on (a prestige draws a new map): when its
 * last tile fell, and the gate. The reveal day is the earliest of a check-in
 * that started with nothing hidden and one that ended with nothing hidden, so
 * a gap between check-ins never pushes it later than the sim can see. Pure.
 */
export function fogReport(checkIns: readonly CheckInRecord[], spans: readonly PhaseSpan[], run: { readonly atMs: number }, target: PacingTargets['lastReveal']): FogReport {
  const firstRun = checkIns.filter((c) => c.prestiges === (checkIns[0]?.prestiges ?? 0));
  const from = PHASE_ORDER.indexOf(target.phase);
  const onMap = firstRun.filter((c) => PHASE_ORDER.indexOf(c.phase as Phase) >= from);
  const tiles = MapSystem.GRID_SIZE * MapSystem.GRID_SIZE;
  const days = onMap.flatMap((c) => [...(c.hiddenAtStart === 0 ? [dayOfMs(c.startMs)] : []), ...(c.tilesSeen >= tiles ? [dayOfMs(c.startMs)] : [])]);
  const revealDay = days.length > 0 ? Math.min(...days) : null;
  const expansionEndDay = spans.find((sp) => sp.phase === target.phase)?.endedOnDay ?? null;
  const rival = onMap.find((c) => c.rivalSeen);
  const rivalSeenDay = rival ? dayOfMs(rival.startMs) : null;
  // The first run's last day: a second run's days never judge the first run's map.
  const ended = firstRun.length < checkIns.length;
  const lastDay = ended ? dayOfMs(firstRun[firstRun.length - 1].startMs) : dayOfMs(run.atMs);
  const hiddenByWeek: { week: number; hidden: number }[] = [];
  for (let week = 2; week * WEEK_DAYS <= lastDay; week++) {
    const upTo = onMap.filter((c) => dayOfMs(c.startMs) <= week * WEEK_DAYS);
    // Before Expansion the whole map is still hidden.
    hiddenByWeek.push({ week, hidden: upTo.length > 0 ? Math.max(0, tiles - upTo[upTo.length - 1].tilesSeen) : tiles });
  }
  const base = { revealDay, expansionEndDay, rivalSeenDay, hiddenByWeek };
  // The window has passed once the run is past its last day (that day itself still counts).
  const windowPassed = lastDay > target.maxDay;
  const fail = (reason: string | null): FogReport => ({ ...base, verdict: 'fail', reason });
  if (onMap.length === 0) return { ...base, verdict: 'open', reason: null };
  if (revealDay !== null && revealDay < target.minDay) return fail(`revealed before day ${target.minDay}`);
  if (revealDay !== null && revealDay > target.maxDay) return fail(`revealed after day ${target.maxDay}`);
  if (revealDay === null) {
    if (expansionEndDay !== null) return fail(`tiles still hidden when Expansion ended (day ${expansionEndDay})`);
    return windowPassed ? fail('the map was never fully revealed') : { ...base, verdict: 'open', reason: null };
  }
  if (expansionEndDay === null) return windowPassed ? fail('Expansion never ended') : { ...base, verdict: 'open', reason: null };
  return revealDay <= expansionEndDay ? { ...base, verdict: 'pass', reason: null } : fail(`revealed after Expansion ended (day ${expansionEndDay})`);
}

/** The fog line (Story 11.1). */
export function formatFog(r: FogReport, target: PacingTargets['lastReveal']): string {
  const v = r.verdict === 'open' ? 'n/a' : r.verdict.toUpperCase();
  const day = (d: number | null) => (d === null ? 'not yet' : `day ${d}`);
  const weeks = r.hiddenByWeek.map((w) => `week ${w.week} ${w.hidden}`).join(', ') || 'none';
  const why = r.reason ? ` (${r.reason})` : '';
  return [
    `Fog (Story 11.1): last hidden tile revealed ${day(r.revealDay)}, Expansion ended ${day(r.expansionEndDay)} (target day ${target.minDay}–${target.maxDay}, within Expansion)  ${v}${why}`,
    `  rival nest first seen ${day(r.rivalSeenDay)}; tiles hidden at the end of each week: ${weeks}`,
  ].join('\n');
}

/**
 * The longest stretch of play in `[0, windowMs]` of time played with no
 * payoff, counted from 0 and to the window's end (Story 9.1). Pure.
 */
export function longestIdleGap(payoffs: readonly Payoff[], windowMs: number): number {
  const times = payoffs.map((p) => p.activeMs).filter((t) => t >= 0 && t <= windowMs).sort((a, b) => a - b);
  let prev = 0;
  let longest = 0;
  for (const t of [...times, windowMs]) {
    longest = Math.max(longest, t - prev);
    prev = t;
  }
  return longest;
}

/** Gate 1: the longest idle gap in the window, measured only as far as session 1 (`playedMs`) went. Pure. */
export function idleGapGate(payoffs: readonly Payoff[], playedMs: number, gate: FirstWeekGates['idleGap']): { readonly windowMs: number; readonly valueMs: number; readonly verdict: GateVerdict } {
  const windowMs = Math.min(gate.windowMs, playedMs);
  if (windowMs <= 0) return { windowMs, valueMs: 0, verdict: 'open' };
  const valueMs = longestIdleGap(payoffs, windowMs);
  return { windowMs, valueMs, verdict: valueMs > gate.maxMs ? 'fail' : 'pass' };
}

/** Gate 2: the day the gate's phase ended (null while open or never reached), against its days. Pure. */
export function phaseEndGate(spans: readonly PhaseSpan[], run: { readonly atMs: number }, gate: FirstWeekGates['phaseEnd']): { readonly endedOnDay: number | null; readonly verdict: GateVerdict } {
  const span = spans.find((s) => s.phase === gate.phase);
  const day = span?.completed ? span.endedOnDay : null;
  if (day === null) return { endedOnDay: null, verdict: run.atMs >= gate.toDay * DAY_MS ? 'fail' : 'open' };
  return { endedOnDay: day, verdict: day >= gate.fromDay && day <= gate.toDay ? 'pass' : 'fail' };
}

/**
 * Gate 3: the check-ins that start after the week. Their median length
 * against the range, and the share (whole %, floored) that offered a decision
 * (one open on arrival, or a move made). Pure.
 */
export function postWeekGate(checkIns: readonly CheckInRecord[], gate: FirstWeekGates['postWeek']): { readonly count: number; readonly medianMs: number | null; readonly decisionShare: number | null; readonly verdict: GateVerdict } {
  const late = checkIns.filter((c) => c.startMs >= gate.afterDay * DAY_MS);
  if (late.length === 0) return { count: 0, medianMs: null, decisionShare: null, verdict: 'open' };
  const medianMs = median(late.map((c) => c.activeMs)) ?? 0;
  const decisionShare = Math.floor((late.filter((c) => c.decisionsAvailable > 0 || c.actions > 0).length * 100) / late.length);
  const ok = medianMs >= gate.medianMs.min && medianMs <= gate.medianMs.max && decisionShare >= gate.decisionSharePercent;
  return { count: late.length, medianMs, decisionShare, verdict: ok ? 'pass' : 'fail' };
}

/** One gate as the report prints it. */
export interface GateLine {
  readonly label: string;
  readonly target: string;
  readonly value: string;
  readonly verdict: GateVerdict;
}

/** The three gates over one run (Story 9.1). Pure. */
export function firstWeekGates(probes: ProbeReport, spans: readonly PhaseSpan[], run: { readonly atMs: number }, gates: FirstWeekGates): GateLine[] {
  const g1 = idleGapGate(probes.payoffs, probes.checkIns[0]?.activeMs ?? 0, gates.idleGap);
  const g2 = phaseEndGate(spans, run, gates.phaseEnd);
  const g3 = postWeekGate(probes.checkIns, gates.postWeek);
  const range = `${formatTime(gates.postWeek.medianMs.min)}–${formatTime(gates.postWeek.medianMs.max)}`;
  return [
    {
      label: `Gate 1, longest idle gap in the first ${formatTime(gates.idleGap.windowMs)} of session 1`,
      target: `≤ ${formatTime(gates.idleGap.maxMs)}`,
      value: g1.verdict === 'open' ? 'not played' : `${formatTime(g1.valueMs)}${g1.windowMs < gates.idleGap.windowMs ? ` (only ${formatTime(g1.windowMs)} played)` : ''}`,
      verdict: g1.verdict,
    },
    {
      label: 'Gate 2, day Phase 3 ended',
      target: `day ${gates.phaseEnd.fromDay}–${gates.phaseEnd.toDay}`,
      value: g2.endedOnDay === null ? 'not ended' : `day ${g2.endedOnDay}`,
      verdict: g2.verdict,
    },
    {
      label: `Gate 3, check-ins after day ${gates.postWeek.afterDay}`,
      target: `median ${range}, ${gates.postWeek.decisionSharePercent}% with a decision`,
      value: g3.medianMs === null ? 'none played' : `${g3.count} check-ins, median ${formatTime(Math.floor(g3.medianMs))}, ${g3.decisionShare}% with a decision`,
      verdict: g3.verdict,
    },
  ];
}

export interface PacingRow {
  readonly target: PhaseTarget;
  /** Null when the run never reached the phase. */
  readonly span: PhaseSpan | null;
  readonly verdict: { readonly active: Verdict; readonly realTime: Verdict };
  /** The phase's own check-ins after the first week, judged against `target.checkIns` (Story 6.1); absent without a target. */
  readonly checkIns?: PhaseCheckIns;
}

/**
 * One phase's post-week check-ins (Story 6.1): how many, their median, the
 * share with a decision, and `idle`: those where no move landed. Stricter
 * than `idleCheckIns` (no move and nothing affordable for hours): in the main
 * game every check-in must hold something worth doing (GDD *Session Shape*).
 */
export interface PhaseCheckIns {
  readonly count: number;
  readonly medianMs: number | null;
  /** The slowest tenth's length (p90, Story 10.1); null when none were played. */
  readonly p90Ms: number | null;
  readonly decisionShare: number | null;
  readonly idle: number;
  readonly verdict: GateVerdict;
}

/** Judge a phase's check-ins after day `afterDay` against its target (Story 6.1). Pure. */
export function phaseCheckIns(checkIns: readonly CheckInRecord[], phase: string, afterDay: number, target: NonNullable<PhaseTarget['checkIns']>): PhaseCheckIns {
  const mine = checkIns.filter((c) => c.phase === phase);
  const g = postWeekGate(mine, { afterDay, medianMs: target.medianMs, decisionSharePercent: target.decisionSharePercent });
  const late = mine.filter((c) => c.startMs >= afterDay * DAY_MS);
  const idle = late.filter((c) => c.actions === 0).length;
  const p90Ms = percentile(late.map((c) => c.activeMs), SLOW_PERCENTILE);
  // Story 10.1: a median in the window with a slow tail past the bound is a slog, not a check-in that stops.
  const stops = p90Ms === null || p90Ms <= target.p90MaxMs;
  return { count: g.count, medianMs: g.medianMs, p90Ms, decisionShare: g.decisionShare, idle, verdict: g.verdict === 'pass' && (idle > 0 || !stops) ? 'fail' : g.verdict };
}

export interface PacingReport {
  readonly seed: number;
  readonly days: number;
  readonly checkIns: number;
  readonly activeMs: number;
  readonly elapsedMs: number;
  readonly targets: PacingTargets;
  readonly rows: readonly PacingRow[];
  /** Every phase the run entered, the MVP ones included. */
  readonly spans: readonly PhaseSpan[];
  /** % of eggs from tapping in the first `tapWindowMs` of play, and from Colony on; null when no egg was laid there. */
  readonly tapShareFirst: number | null;
  readonly tapShareAfterColony: number | null;
  readonly medianActions: number | null;
  readonly idle: readonly CheckInRecord[];
  /** Check-ins of `targets.criticalMoments.phase` where food, and capacity, was critical (Story 3.11). */
  readonly critical: { readonly food: number; readonly capacity: number };
  /** Per phase, the share of check-ins that started crowded (Story 9.13). */
  readonly crowded: readonly CrowdedShare[];
  /** Combat's critical moments against their bounds (Story 9.18). */
  readonly combat: CombatMoments;
  /** Expansion's critical moments (Story 6.13). */
  readonly expansion: ExpansionMoments;
  /** Starvation's deaths, stretches and bounds (Story 9.16). */
  readonly starvation: StarvationReport;
  /** Food lost at the limit per day (Story 9.15). */
  readonly foodLost: readonly DayFoodLost[];
  /** Finds per day (Story 9.22). */
  readonly finds: readonly { readonly day: number; readonly finds: number }[];
  /** Intruders per day and their harm (Story 9.23). */
  readonly intruders: readonly { readonly day: number; readonly intruders: number; readonly harm: number }[];
  /** Batch 3's bounds (Story 9.28). */
  readonly flavour: FlavourReport;
  /** Tiles claimed at the end of each day that has check-ins (Story 6.2). */
  readonly tiles: readonly { readonly day: number; readonly tiles: number }[];
  /** When the fog lifts (Story 11.1). */
  readonly fog: FogReport;
  /** Expeditions sent and tiles seen, per day (Story 6.5). */
  readonly expeditions: readonly { readonly day: number; readonly sent: number; readonly seen: number }[];
  /** Space's critical moments (Story 7.12). */
  readonly endgame: EndgameMoments;
  /** The foray pool after the first week (Story 10.2). */
  readonly forays: ForayPoolReport;
  /** Explorations and probes launched per day (Story 7.1). */
  readonly launches: readonly { readonly day: number; readonly explorations: number; readonly probes: number }[];
  /** The space resources held at the end of each day from Space on (Story 7.1). */
  readonly spaceStock: readonly ({ readonly day: number } & SpaceStock)[];
  /** Prestiges made from Transcendence (Story 7.1). */
  readonly transcendencePrestiges: number;
  /** The three first-week gates (Story 9.1). */
  readonly gates: readonly GateLine[];
  /** The default and the max-army player through Combat from the same seed (Story 4.4); absent when not run. */
  readonly army?: ArmyComparison;
  /** The prestige player's second run against its first (Story 7.10); absent when not run or never prestiged. */
  readonly secondRun?: SecondRunReport;
}

/** One player's run through Combat (Story 4.4). */
export interface ArmyRun {
  /** Every check-in played, by its index in the whole schedule. */
  readonly checkIns: readonly CheckInRecord[];
  /** The goal committed: the run left Combat. */
  readonly reached: boolean;
  /** The check-in (in the whole schedule) it left Combat in; null when it never did. */
  readonly endedInCheckIn: number | null;
  readonly activeMs: number;
  readonly elapsedMs: number;
  readonly battlesWon: number;
  readonly battlesLost: number;
  /** Indexes of the check-ins where food was critical. */
  readonly foodCritical: readonly number[];
  /** Phase 3 purchasables bought in Combat (Story 4.8), as `combatPurchases` names them. */
  readonly bought: readonly string[];
}

const levels = (name: string, from: number, to: number): string | null =>
  to <= from ? null : to === from + 1 ? `${name} LV.${to}` : `${name} LV.${from + 1}–${to}`;

/**
 * What a colony bought between two states (Story 4.8): its equipment levels,
 * mutations and the levels of the buildings that open in Combat, upper case
 * (`WEAPONS LV.1–3`, `TOUGH SHELLS`, `MIDDEN LV.1`). Pure.
 */
export function combatPurchases(before: GameState, after: GameState): string[] {
  const out: (string | null)[] = [
    levels('WEAPONS', before.equipment.weapon, after.equipment.weapon),
    levels('ARMOR', before.equipment.armor, after.equipment.armor),
  ];
  for (const m of MUTATIONS) {
    const had = before.mutations.find((x) => x.id === m.id)?.purchased === true;
    const has = after.mutations.find((x) => x.id === m.id)?.purchased === true;
    if (has && !had) out.push(m.name.toUpperCase());
  }
  for (const id of Object.keys(BUILDING_UNLOCK_PHASE) as BuildingType[]) {
    if (BUILDING_UNLOCK_PHASE[id] !== Phase.COMBAT) continue;
    out.push(levels(id.replace(/_/g, ' ').toUpperCase(), before.buildings[id]?.level ?? 0, after.buildings[id]?.level ?? 0));
  }
  return out.filter((x): x is string => x !== null);
}

/**
 * The army trade-off (Story 4.4, FR12): the default player and the max-army
 * player play Combat from the same entry state, seed and schedule.
 */
export interface ArmyComparison {
  readonly seed: number;
  /** The check-in (in the whole schedule) both runs start with. */
  readonly startCheckIn: number;
  readonly default: ArmyRun;
  readonly maxArmy: ArmyRun;
  /**
   * Combat check-ins both runs played where each was food-critical (Story 4.4's target as
   * restated by Story 9.15, #478; strict from Story 9.18: the max-army colony has more).
   */
  readonly foodCriticalInCombat: { readonly default: number; readonly maxArmy: number };
}

/**
 * The state a run enters Combat in, and the check-in after the one it
 * entered in: play `schedule` with the default player until Combat. Null
 * when the schedule never gets there.
 */
export function combatEntry(seed: number, schedule: CheckInSchedule): { readonly state: GameState; readonly nextCheckIn: number } | null {
  const runner = new SimRunner({ state: createInitialState(), seed, schedule, stopWhen: (s) => s.phase === Phase.COMBAT });
  for (let i = 0; i < schedule.length; i++) {
    runner.checkIn(schedule[i], i);
    if (runner.stopped) return { state: runner.state, nextCheckIn: i + 1 };
  }
  return null;
}

/** Play Combat with `policy` from `entry`, check-ins `first` on of `schedule`, until the run leaves Combat. */
function playCombat(entry: GameState, seed: number, schedule: CheckInSchedule, first: number, policy: PlayerPolicy): ArmyRun {
  const runner = new SimRunner({ state: entry, seed, schedule, policy, stopWhen: (s) => s.phase !== Phase.COMBAT });
  let endedInCheckIn: number | null = null;
  for (let i = first; i < schedule.length && !runner.stopped; i++) {
    runner.checkIn(schedule[i], i);
    if (runner.stopped) endedInCheckIn = i;
  }
  const r = runner.result();
  const checkIns = r.probes.checkIns;
  return {
    checkIns,
    reached: r.state.phase !== Phase.COMBAT,
    endedInCheckIn,
    activeMs: r.activeMs,
    elapsedMs: r.elapsedMs,
    battlesWon: r.state.battlesWon,
    battlesLost: r.state.battlesLost,
    foodCritical: checkIns.filter((c) => c.foodCritical).map((c) => c.index),
    bought: combatPurchases(entry, r.state),
  };
}

/**
 * How many of a run's Combat check-ins were food-critical (Story 4.4, restated
 * by Story 9.15); with `other`, only those the other run also played in
 * Combat, so a longer Combat alone adds nothing. Pure.
 */
export function foodCriticalInCombat(checkIns: readonly CheckInRecord[], other?: readonly CheckInRecord[]): number {
  const both = other ? new Set(other.filter((c) => c.phase === Phase.COMBAT).map((c) => c.index)) : null;
  return checkIns.filter((c) => c.phase === Phase.COMBAT && c.foodCritical && (both === null || both.has(c.index))).length;
}

/** Play Combat from `entry` with both players (Story 4.4). */
export function compareArmies(entry: GameState, opts: { readonly seed: number; readonly schedule: CheckInSchedule; readonly first: number }): ArmyComparison {
  const def = playCombat(entry, opts.seed, opts.schedule, opts.first, defaultPolicy);
  const max = playCombat(entry, opts.seed, opts.schedule, opts.first, maxArmyPolicy);
  return { seed: opts.seed, startCheckIn: opts.first, default: def, maxArmy: max, foodCriticalInCombat: { default: foodCriticalInCombat(def.checkIns, max.checkIns), maxArmy: foodCriticalInCombat(max.checkIns, def.checkIns) } };
}

/** A fresh game to Combat with the default player, then Combat with both players (Story 4.4). Null when Combat is never reached. */
export function runArmyComparison(opts: { readonly seed?: number; readonly days?: number } = {}): ArmyComparison | null {
  const seed = opts.seed ?? pacingReportDefaults.seed;
  const schedule = firstWeekSchedule(opts.days ?? pacingReportDefaults.days);
  const entry = combatEntry(seed, schedule);
  return entry ? compareArmies(entry.state, { seed, schedule, first: entry.nextCheckIn }) : null;
}

/** The report's numbers for one run (Story 3.9). Pure. */
export function buildPacingReport(result: SimResult, opts: { readonly seed: number; readonly days: number; readonly targets?: PacingTargets }): PacingReport {
  const targets = opts.targets ?? pacingTargets;
  const { probes } = result;
  const spans = phaseSpans(probes, { atMs: result.elapsedMs, activeMs: result.activeMs });
  const run: RunEnd = { atMs: result.elapsedMs, checkIns: probes.checkIns.length };
  const rows = targets.phases.map((target): PacingRow => {
    const span = spans.find((s) => s.phase === target.phase) ?? null;
    const verdict = span ? judgeSpan(span, target, run) : notReached(target, run);
    const checkIns = target.checkIns ? phaseCheckIns(probes.checkIns, target.phase, targets.gates.postWeek.afterDay, target.checkIns) : undefined;
    return { target, span, verdict, ...(checkIns ? { checkIns } : {}) };
  });
  const colony = PHASE_ORDER.indexOf(Phase.COLONY);
  return {
    seed: opts.seed,
    days: opts.days,
    checkIns: probes.checkIns.length,
    activeMs: result.activeMs,
    elapsedMs: result.elapsedMs,
    targets,
    rows,
    spans,
    tapShareFirst: tapShare(probes.eggs, (e) => e.activeMs <= targets.tapWindowMs),
    tapShareAfterColony: tapShare(probes.eggs, (e) => PHASE_ORDER.indexOf(e.phase as Phase) >= colony),
    medianActions: median(probes.checkIns.map((c) => c.actions)),
    idle: idleCheckIns(probes.checkIns, targets.idleCheckInMaxMs),
    critical: criticalMoments(probes.checkIns, targets.criticalMoments.phase),
    starvation: starvationReport(probes.checkIns, targets.starvation),
    crowded: crowdedShares(probes.checkIns),
    combat: combatMoments(probes.checkIns, targets.combatMoments),
    expansion: expansionMoments(probes.checkIns, targets.expansionMoments),
    fog: fogReport(probes.checkIns, spans, { atMs: result.elapsedMs }, targets.lastReveal),
    foodLost: foodLostPerDay(probes.checkIns),
    finds: findsPerDay(probes.checkIns),
    intruders: intrudersPerDay(probes.checkIns),
    tiles: tilesPerDay(probes.checkIns),
    expeditions: expeditionsPerDay(probes.checkIns),
    endgame: endgameMoments(probes.checkIns, targets.endgameMoments),
    forays: forayPoolReport(probes.checkIns, targets.gates.postWeek.afterDay, targets.forayPool),
    launches: launchesPerDay(probes.checkIns),
    spaceStock: spaceResourcesPerDay(probes.checkIns),
    transcendencePrestiges: transcendencePrestiges(probes.checkIns),
    flavour: flavourReport(findsPerDay(probes.checkIns), intrudersPerDay(probes.checkIns), probes.stoneSinks, targets.flavour, findsPerDay(probes.checkIns).length),
    gates: firstWeekGates(probes, spans, { atMs: result.elapsedMs }, targets.gates),
  };
}

/** Play a fresh game over `days` of the first-week schedule (Story 9.1) and measure it (architecture N2's `runPacingReport`). */
export function runPacingReport(opts: { readonly seed?: number; readonly days?: number; readonly rhythm?: SimRhythm } = {}): PacingReport {
  const seed = opts.seed ?? pacingReportDefaults.seed;
  const days = opts.days ?? pacingReportDefaults.days;
  // Story 9.20: `--rhythm cap` replays the run with every DIG press at the highest rhythm; off by default.
  const result = runSim({ state: createInitialState(), seed, schedule: firstWeekSchedule(days), rhythm: opts.rhythm ?? 'off' });
  const army = runArmyComparison({ seed, days });
  // Story 7.10: the two-run comparison needs whole runs, so only a full-length report plays it (`pnpm sim`).
  const secondRun = days >= pacingReportDefaults.days ? runSecondRun({ seed }) : null;
  return { ...buildPacingReport(result, { seed, days }), ...(army ? { army } : {}), ...(secondRun ? { secondRun } : {}) };
}

/** The first run against the second (Story 7.10, FR52). */
export interface SecondRun {
  /** The phase the first run got furthest to before its prestige. */
  readonly furthest: string;
  /** Real time from the start to the first run's furthest phase. */
  readonly firstMs: number;
  /** Real time from the prestige to the second run's reaching it, or null if it never did. */
  readonly secondMs: number | null;
  /** The second run's time as a whole percent of the first's, or null. */
  readonly sharePercent: number | null;
  readonly verdict: GateVerdict;
}

/** The second run as the report prints it (Story 10.1): the verdict, where each run spent its days, and the LP left. */
export interface SecondRunReport extends SecondRun {
  /** The days each run spent in each phase up to the furthest (Phases 1–3 as onboarding); the second's to its end if it never got back. */
  readonly firstDays: readonly PhaseDays[];
  readonly secondDays: readonly PhaseDays[];
  /** The Legacy Points the second run still held when it got back there; null when it never did. */
  readonly unspentLp: number | null;
}

/** Time a run spent in one stretch of phases (Story 10.1): `onboarding` (Phases 1–3) or a later phase. */
export interface PhaseDays {
  readonly label: string;
  readonly ms: number;
}

const ONBOARDING: readonly string[] = [Phase.EGG_LAYING, Phase.COLONY, Phase.COMBAT];

/**
 * A run's time per phase (Story 10.1): each entry lasts to the next one (the
 * last to `endMs`), and Phases 1–3 are summed as `onboarding`. Pure.
 */
export function phaseDays(entries: readonly { readonly phase: string; readonly atMs: number }[], endMs: number): PhaseDays[] {
  const out: { label: string; ms: number }[] = [];
  const inRun = entries.filter((e) => e.atMs < endMs);
  inRun.forEach((e, i) => {
    const until = Math.min(endMs, i + 1 < inRun.length ? inRun[i + 1].atMs : endMs);
    const label = ONBOARDING.includes(e.phase) ? 'onboarding' : e.phase;
    const ms = Math.max(0, until - e.atMs);
    const last = out[out.length - 1];
    if (last && last.label === label) last.ms += ms;
    else out.push({ label, ms });
  });
  return out;
}

/**
 * Play the prestige player through two runs (Story 7.10) and judge the
 * second against the first; null if the first never got past Egg Laying.
 * Each run plays its own first-week schedule from its start, as a player
 * starting again does: the first until it reaches Transcendence (or the
 * schedule ends), then the prestige, then the second until it is back in the
 * first run's furthest phase. Times are real time from each run's start.
 */
export function runSecondRun(opts: { readonly seed?: number; readonly targets?: PacingTargets } = {}): SecondRunReport | null {
  const seed = opts.seed ?? pacingReportDefaults.seed;
  const t = (opts.targets ?? pacingTargets).secondRun;
  const first = runSim({ state: createInitialState(), seed, schedule: firstWeekSchedule(t.maxDays), policy: defaultPolicy, stopWhen: (s) => s.phase === Phase.TRANSCENDENCE });
  const entries = first.probes.phaseEntries;
  const furthest = entries.reduce((a, b) => (PHASE_ORDER.indexOf(b.phase as Phase) > PHASE_ORDER.indexOf(a.phase as Phase) ? b : a));
  if (furthest.phase === Phase.EGG_LAYING || !isPrestigeAvailable(first.state)) return null;
  const second = runSim({ state: prestige(first.state), seed, schedule: firstWeekSchedule(t.maxDays), policy: prestigePolicy(1), stopWhen: (s) => s.phase === furthest.phase });
  const again = second.probes.phaseEntries.find((e) => e.phase === furthest.phase);
  return {
    ...judgeRuns(furthest.phase, furthest.atMs, again ? again.atMs : null, t.maxSharePercent),
    firstDays: phaseDays(entries, furthest.atMs),
    secondDays: phaseDays(second.probes.phaseEntries, again ? again.atMs : second.elapsedMs),
    unspentLp: again ? second.state.prestige.legacyPoints : null,
  };
}

/** The verdict on two runs' times to the same phase (Story 7.10). Pure. */
export function judgeRuns(furthest: string, firstMs: number, secondMs: number | null, maxSharePercent: number): SecondRun {
  const sharePercent = secondMs === null || firstMs <= 0 ? null : Math.round((secondMs / firstMs) * PERCENT);
  return { furthest, firstMs, secondMs, sharePercent, verdict: sharePercent !== null && sharePercent <= maxSharePercent ? 'pass' : 'fail' };
}

/** The second-run line of the report (Story 7.10). Pure. */
export function formatSecondRun(r: SecondRunReport, maxSharePercent: number): string {
  const second = r.secondMs === null ? 'never got back there' : `got back there ${span(r.secondMs)} after its prestige (${r.sharePercent}%)`;
  const line = `Second run (Story 7.10): the first run reached ${r.furthest} after ${span(r.firstMs)}; the second ${second} (target ≤ ${maxSharePercent}%)  ${GATE[r.verdict]}`;
  // Story 10.1: where each run spent its days, and the LP the second left unspent.
  const days = (d: readonly PhaseDays[]) => d.map((x) => `${x.label} ${span(x.ms)}`).join(', ');
  const parts = [
    ...(r.firstDays.length > 0 ? [`  first run: ${days(r.firstDays)}`] : []),
    ...(r.secondDays.length > 0 ? [`  second run: ${days(r.secondDays)}${r.unspentLp === null ? '' : `; ${r.unspentLp} LP unspent`}`] : []),
  ];
  return [line, ...parts].join('\n');
}

/** The endgame's critical moments against their bounds (Story 7.12). */
export interface EndgameMoments {
  readonly checkIns: number;
  readonly entropyWarn: number;
  readonly longestIdleStretch: number;
  readonly verdict: GateVerdict;
}

/** The foray pool across post-week check-ins (Story 10.2): forays sent a check-in (median), and the share that started full. */
export interface ForayPoolReport {
  readonly checkIns: number;
  readonly medianSent: number | null;
  readonly fullAtStartPercent: number | null;
  readonly verdict: GateVerdict;
}

/** Judge the foray pool over the check-ins after day `afterDay` (Story 10.2). Pure. */
export function forayPoolReport(checkIns: readonly CheckInRecord[], afterDay: number, bounds: PacingTargets['forayPool']): ForayPoolReport {
  const late = checkIns.filter((c) => c.startMs >= afterDay * DAY_MS);
  if (late.length === 0) return { checkIns: 0, medianSent: null, fullAtStartPercent: null, verdict: 'open' };
  const fullCount = late.filter((c) => c.forayPoolFull).length;
  const full = Math.floor((fullCount * PERCENT) / late.length);
  // Judged on the exact share, so 1 of 150 is not read as 0 %.
  const ok = fullCount * PERCENT >= bounds.fullAtStartPercent.min * late.length && fullCount * PERCENT <= bounds.fullAtStartPercent.max * late.length;
  return { checkIns: late.length, medianSent: median(late.map((c) => (c.byAction.sendForay ?? 0) + (c.byAction.sendSpaceForay ?? 0))), fullAtStartPercent: full, verdict: ok ? 'pass' : 'fail' };
}

/** Count Space's critical moments (Story 7.12): entropy above the warn mark on arrival, and the longest run of check-ins with no exploration out. Pure. */
export function endgameMoments(checkIns: readonly CheckInRecord[], bounds: PacingTargets['endgameMoments']): EndgameMoments {
  const inPhase = checkIns.filter((c) => c.phase === bounds.phase);
  const entropyWarn = inPhase.filter((c) => c.entropyAtStart > entropyBalance.warnAbove).length;
  let run = 0;
  let longestIdleStretch = 0;
  for (const c of inPhase) {
    run = c.explorationsOut === 0 ? run + 1 : 0;
    longestIdleStretch = Math.max(longestIdleStretch, run);
  }
  const share = inPhase.length === 0 ? 0 : (entropyWarn / inPhase.length) * PERCENT;
  const ok = inPhase.length > 0 && entropyWarn >= bounds.entropyWarn.min && share <= bounds.entropyWarn.maxSharePercent && longestIdleStretch <= bounds.maxIdleExplorationStretchCheckIns;
  return { checkIns: inPhase.length, entropyWarn, longestIdleStretch, verdict: inPhase.length === 0 ? 'open' : ok ? 'pass' : 'fail' };
}

/** Real time as `2d 3h 4m` from a day on, else `formatTime`. */
function span(ms: number): string {
  if (ms < DAY_MS) return formatTime(ms);
  const days = Math.floor(ms / DAY_MS);
  return `${days}d ${formatTime(ms - days * DAY_MS)}`;
}

function activeTarget(t: PhaseTarget): string {
  return t.activeMs ? `${formatTime(t.activeMs.min)}–${formatTime(t.activeMs.max)}` : 'TBD';
}

function ended(s: PhaseSpan | null): string {
  if (!s) return 'not reached';
  if (!s.completed) return `open (≥ ${span(s.realMs)})`;
  return `day ${s.endedOnDay}, check-in ${(s.endedInCheckIn ?? 0) + 1}`;
}

const VERDICT: Record<Verdict, string> = { fast: 'FAST', ok: 'ok', slow: 'SLOW', open: '…', none: '' };
const GATE: Record<GateVerdict, string> = { pass: 'PASS', fail: 'FAIL', open: 'open (run too short)' };

/** The first-week schedule's shape, in words. */
function scheduleLine(): string {
  const fw = simBalance.firstWeek;
  return `first-week schedule: session 1 of ${formatTime(fw.session1Ms)}, ${simBalance.checkInsPerDay} a day of ${formatTime(fw.earlySessionMs)} to day ${fw.earlyDays}, shrinking to day ${fw.weekDays}, then played until idle (at most ${formatTime(fw.checkInCeilingMs)})`;
}

function pad(cells: readonly string[], widths: readonly number[]): string {
  return cells.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd();
}

function pct(n: number | null): string {
  return n === null ? 'n/a (no eggs laid)' : `${n}%`;
}

/** The label of the phase the critical moments are counted in. */
function phaseLabel(r: PacingReport): string {
  const p = r.targets.criticalMoments.phase;
  return `Phase ${r.targets.phases.find((t) => t.phase === p)?.label ?? p}`;
}

/** Each targeted phase's own post-week check-ins (Story 6.1). */
function phaseCheckInLines(r: PacingReport): string[] {
  return r.rows.filter((row) => row.checkIns && row.target.checkIns).map(formatPhaseCheckIns);
}

/** One phase's post-week check-in line (Stories 6.1, 10.1): count, median, p90, decisions, idle, against the target. Pure. */
export function formatPhaseCheckIns(row: PacingRow): string {
  const c = row.checkIns!;
  const t = row.target.checkIns!;
  const entered = row.span === null ? 'not reached' : `entered day ${Math.floor(row.span.startedAtMs / DAY_MS) + 1}`;
  const p90 = c.p90Ms === null ? '' : `, p90 ${formatTime(Math.floor(c.p90Ms))}`;
  const value = row.span === null ? '' : c.medianMs === null ? '; none played' : `; ${c.count} check-ins, median ${formatTime(Math.floor(c.medianMs))}${p90}, ${c.decisionShare}% with a decision, ${c.idle} with no move`;
  return `  ${row.target.label}, ${entered}${value} (target median ${formatTime(t.medianMs.min)}–${formatTime(t.medianMs.max)}, p90 ≤ ${formatTime(t.p90MaxMs)}, ${t.decisionSharePercent}% with a decision, every one with a move)  ${GATE[row.span === null ? 'open' : c.verdict]}`;
}

/** Phases with no finish target the run reached (Transcendence, a loop): where each started. */
function laterPhases(r: PacingReport): string[] {
  const listed = new Set<string>(r.targets.phases.map((t) => t.phase));
  return r.spans
    .filter((s) => !listed.has(s.phase))
    .map((s) => `  - ${s.phase}: entered day ${Math.floor(s.startedAtMs / DAY_MS) + 1} after ${formatTime(s.startedActiveMs)} of play; ${s.completed ? `lasted ${formatTime(s.activeMs)} played, ${span(s.realMs)} real` : 'run ended in it'}`);
}

const checkInList = (indexes: readonly number[]): string => (indexes.length === 0 ? 'none' : indexes.map((i) => i + 1).join(', '));

function armyLine(name: string, run: ArmyRun): string {
  const end = run.reached && run.endedInCheckIn !== null ? `left Combat in check-in ${run.endedInCheckIn + 1}` : 'still in Combat at the end';
  return `  ${name.padEnd(8)}  ${end}, after ${formatTime(run.activeMs)} played (${span(run.elapsedMs)} real); won ${run.battlesWon}, lost ${run.battlesLost}; food-critical check-ins: ${checkInList(run.foodCritical)}`;
}

/** The army trade-off section of the report (Story 4.4). Pure. */
export function formatArmyComparison(a: ArmyComparison): string[] {
  return [
    `Army trade-off (Story 4.4): Combat from check-in ${a.startCheckIn + 1}, same seed, default player vs max-army player (trains every free worker, then fights)`,
    armyLine('default', a.default),
    `            bought in Combat: ${a.default.bought.join(', ') || 'nothing'}`,
    armyLine('max-army', a.maxArmy),
    `            bought in Combat: ${a.maxArmy.bought.join(', ') || 'nothing'}`,
    `  Combat check-ins food-critical: default ${a.foodCriticalInCombat.default}, max-army ${a.foodCriticalInCombat.maxArmy} (target: max-army more)`,
  ];
}

/** Combat's critical moments with their bounds (Story 9.18): one line. */
function combatMomentsLine(r: PacingReport): string {
  const m = r.combat;
  const b = r.targets.combatMoments;
  const v = (x: GateVerdict) => (x === 'open' ? 'n/a' : x.toUpperCase());
  return `Combat critical moments (Story 9.18): food-critical ${m.foodCritical} of ${m.checkIns} (target ≥ ${b.foodCritical.min}, ≤ ${b.foodCritical.maxSharePercent}%) ${v(m.food)}; crowded ${m.crowded} (target ≥ ${b.crowded.min}) ${v(m.crowding)}; longest stretch at the crowding floor ${m.longestFloorStretch} (target ≤ ${b.crowded.maxFloorStretchCheckIns}) ${v(m.floor)}`;
}

function expansionMomentsLine(r: PacingReport): string {
  const m = r.expansion;
  const b = r.targets.expansionMoments;
  const v = (x: GateVerdict) => (x === 'open' ? 'n/a' : x.toUpperCase());
  return `Expansion critical moments (Story 6.13): food-critical ${m.foodCritical} of ${m.checkIns} (target ≥ ${b.foodCritical.min}, ≤ ${b.foodCritical.maxSharePercent}%) ${v(m.food)}; longest stretch with every expedition slot idle while tiles are hidden ${m.longestIdleSlotStretch} (target ≤ ${b.maxIdleSlotStretchCheckIns}) ${v(m.slots)}`;
}

/** The starvation lines (Story 9.16): deaths per check-in, the stretches, and the two bounds. */
function starvationLines(r: PacingReport): string[] {
  const st = r.starvation;
  const b = r.targets.starvation;
  const deaths = st.deathsPerCheckIn.map((n, i) => (n > 0 ? `${i + 1}: ${n}` : null)).filter((x) => x !== null);
  return [
    `Starvation deaths per check-in (Story 9.16): ${deaths.join(', ') || 'none'}`,
    `Starving stretches: ${st.stretches.map((s) => `check-ins ${s.from + 1}–${s.to + 1} (${s.checkIns})`).join(', ') || 'none'}`,
    `  No starvation death in session 1 (≤ ${b.session1MaxDeaths}): ${GATE[st.session1]}`,
    `  No starving stretch in days ${b.fromDay}–${b.toDay} longer than ${b.maxStretchCheckIns} check-in: ${GATE[st.stretch]}`,
  ];
}

/** The report as a plain-text table (what `pnpm sim` prints). Pure. */
export function formatPacingReport(r: PacingReport): string {
  const t = r.targets;
  const head = ['Phase', 'Active', 'Target', '', 'Real time', 'Ended', 'Target', ''];
  const body = r.rows.map((row) => [
    row.target.label,
    row.span ? `${row.span.completed ? '' : '≥ '}${formatTime(row.span.activeMs)}` : '-',
    activeTarget(row.target),
    VERDICT[row.verdict.active],
    row.span ? `${row.span.completed ? '' : '≥ '}${span(row.span.realMs)}` : '-',
    ended(row.span),
    row.target.finish.label,
    VERDICT[row.verdict.realTime],
  ]);
  const widths = head.map((_, i) => Math.max(...[head, ...body].map((l) => l[i].length)));
  const lines = [
    `THE SWARM pacing report: seed ${r.seed}, ${r.days} day(s), ${r.checkIns} check-ins (${scheduleLine()})`,
    `Played ${formatTime(r.activeMs)} over ${span(r.elapsedMs)} of real time.`,
    '',
    'First-week gates (GDD Success Metrics):',
    ...r.gates.map((g) => `  ${g.label}: ${g.value} (target ${g.target})  ${GATE[g.verdict]}`),
    '',
    pad(head, widths),
    ...body.map((l) => pad(l, widths)),
    '',
    `Eggs from tapping, first ${formatTime(t.tapWindowMs)} of play: ${pct(r.tapShareFirst)} (target ≥ ${t.tapShareFirstMinPercent}%)`,
    `Eggs from tapping, from Colony on: ${pct(r.tapShareAfterColony)} (target < ${t.tapShareAfterColonyMaxPercent}%)`,
    `Actions per check-in (taps excluded): median ${r.medianActions ?? 'n/a'}`,
    `${phaseLabel(r)} check-ins food-critical: ${r.critical.food}, capacity-critical: ${r.critical.capacity} (target ≥ ${t.criticalMoments.min} each)`,
    `Food lost at the limit per day (Story 9.15): ${r.foodLost.map((d) => `day ${d.day} ${formatFull(d.lost)}`).join(', ') || 'none'}`,
    `Finds per day (Story 9.22): ${r.finds.map((d) => `day ${d.day} ${d.finds}`).join(', ') || 'none'}`,
    `Intruders per day, and what they took (Story 9.23): ${r.intruders.map((d) => `day ${d.day} ${d.intruders} (${formatFull(d.harm)})`).join(', ') || 'none'}`,
    `  Finds every day of days ${t.flavour.fromDay}–${t.flavour.toDay} (${t.flavour.findsPerDay.min}–${t.flavour.findsPerDay.max} a day): ${GATE[r.flavour.finds]}`,
    `  Intruders every day of days ${t.flavour.fromDay}–${t.flavour.toDay} (${t.flavour.intrudersPerDay.min}–${t.flavour.intrudersPerDay.max} a day): ${GATE[r.flavour.intruders]}`,
    `Tiles claimed by day (Story 6.2): ${r.tiles.filter((d) => d.tiles > 0).filter((d, i, xs) => i === 0 || d.tiles !== xs[i - 1].tiles).map((d) => `day ${d.day} ${d.tiles}`).join(', ') || 'none'}`,
    `Expeditions sent, and tiles seen, by day (Story 6.5): ${r.expeditions.filter((d) => d.sent > 0).map((d) => `day ${d.day} ${d.sent} (${d.seen} seen)`).join(', ') || 'none'}`,
    `Explorations and probes launched by day (Story 7.1): ${r.launches.filter((d) => d.explorations + d.probes > 0).map((d) => `day ${d.day} ${d.explorations} + ${d.probes} probes`).join(', ') || 'none'}`,
    `Void crystals / antimatter / dark matter held by day, from Space on (Story 7.1): ${r.spaceStock.map((d) => `day ${d.day} ${formatFull(d.voidCrystals)}/${formatFull(d.antimatter)}/${formatFull(d.darkMatter)}`).join(', ') || 'Space not reached'}`,
    `Stone sinks (Story 9.28): ${r.flavour.sinks.map((s) => `${s.sink} ${s.count} (${formatFull(s.stone)} stone, first on ${s.firstDay === null ? 'never' : `day ${s.firstDay}`})`).join(', ')}`,
    `  Each bought by day ${t.flavour.sinksByDay}: ${GATE[r.flavour.sinksVerdict]}`,
    combatMomentsLine(r),
    expansionMomentsLine(r),
    formatFog(r.fog, r.targets.lastReveal),
    `Check-ins that started crowded (Story 9.13): ${r.crowded.map((x) => `${x.phase} ${x.percent}% (${x.crowded} of ${x.checkIns})`).join(', ') || 'none'}`,
    ...starvationLines(r),
    ...(phaseCheckInLines(r).length > 0 ? [`Check-ins by phase after day ${t.gates.postWeek.afterDay} (Story 6.1):`, ...phaseCheckInLines(r)] : []),
    ...(laterPhases(r).length > 0 ? ['Phases with no finish target (Transcendence is a loop):', ...laterPhases(r), `  Prestiges from Transcendence (Story 7.1): ${r.transcendencePrestiges}`] : []),
    `Check-ins with nothing affordable within ${formatTime(t.idleCheckInMaxMs)} (pacing defects): ${r.idle.length}`,
    ...r.idle.map((c) => `  - check-in ${c.index + 1} (day ${Math.floor(c.startMs / DAY_MS) + 1}, ${c.phase}): ${c.waitMs === null ? 'nothing ever affordable at current rates' : `next in ${span(c.waitMs)}`}`),
    `Endgame critical moments (Story 7.12): entropy above ${entropyBalance.warnAbove}% in ${r.endgame.entropyWarn} of ${r.endgame.checkIns} Space check-ins (target ≥ ${t.endgameMoments.entropyWarn.min}, ≤ ${t.endgameMoments.entropyWarn.maxSharePercent}%); longest stretch with no exploration out ${r.endgame.longestIdleStretch} (target ≤ ${t.endgameMoments.maxIdleExplorationStretchCheckIns})  ${GATE[r.endgame.verdict]}`,
    `Forays after day ${t.gates.postWeek.afterDay} (Story 10.2): ${r.forays.medianSent === null ? 'none played' : `median ${r.forays.medianSent} a check-in; pool full at the start of ${r.forays.fullAtStartPercent}% of ${r.forays.checkIns}`} (target ${t.forayPool.fullAtStartPercent.min}–${t.forayPool.fullAtStartPercent.max}%)  ${GATE[r.forays.verdict]}`,
    ...(r.secondRun ? [formatSecondRun(r.secondRun, t.secondRun.maxSharePercent)] : []),
    ...(r.army ? ['', ...formatArmyComparison(r.army)] : []),
  ];
  return lines.join('\n');
}
