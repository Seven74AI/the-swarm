import { useContext, useEffect, useLayoutEffect } from 'preact/hooks';
import { Phase } from '../../phases/phases';
import {
  selectConditionCurrent,
  selectConditionMet,
  selectConditionTarget,
  selectGoal,
  selectGoalPercent,
  selectLatchedGoal,
  selectPhase,
  type GoalCondition,
} from '../../state/selectors';
import { formatFull, formatTime } from '../../utils/format';
import { Sep } from '../primitives/Deco';
import { PHASE_TITLES } from '../../data/content/phaseReveal';
import { Meter } from '../primitives/Meter';
import { PeekSheet, SheetContext } from './Sheet';
import type { SheetController } from './SheetController';
import './GoalMeter.css';

/**
 * The phase line and goal meter (Story 1.18; UX-DR13, DESIGN.md → Layout
 * skeleton and Condensed goal meter). They replace the legacy PhaseIndicator.
 *
 * Every number comes from the goal's conditions in `phases/transitions.ts`,
 * read through `state/selectors.ts`: nothing here knows a threshold, and
 * nothing names the next phase (only the current one, on the phase line).
 *
 * Hooks: `[data-goal-meter=full|condensed]`, `[data-goal-next]`,
 * `ul[data-goal-conditions] > li[data-condition=<id>][data-met]` with
 * `[data-condition-value]`, `[data-condition-state]` (met/need) and
 * `[data-condition-mark]` (✓/✗); `[data-phase-name]`.
 *
 * Latched (Story 1.19): `[data-goal-met]` and `GOAL MET · NEXT: …`, a full
 * meter, and every row met; a row that dipped since carries `[data-dipped]`
 * and reads `<now> now, reached <value> at <time>` (game time).
 */

/** The current phase's name on the phase line (content in `data/content/phaseReveal.ts`). */
export { PHASE_TITLES };

/** `50 WORKERS`, or the singular when the target is 1 (`1 GUARD`). */
function goalPart(c: GoalCondition): string {
  const target = selectConditionTarget(c).value;
  const noun = target === 1 && c.one ? c.one : c.label;
  return `${formatFull(target)} ${noun.toUpperCase()}`;
}

function valueText(pct: number): string {
  return `Next goal ${pct} percent`;
}

function ConditionRow({ c }: { c: GoalCondition }) {
  const latch = selectLatchedGoal.value;
  const metNow = selectConditionMet(c).value;
  const now = selectConditionCurrent(c).value;
  const target = selectConditionTarget(c).value;
  // A latched goal stays met through dips (UX-DR13); the dipped row says why.
  const met = metNow || latch !== null;
  const dipped = latch !== null && !metNow;
  return (
    <li class="goal-meter__row" data-condition={c.id} data-met={met ? 'true' : 'false'} data-dipped={dipped ? 'true' : undefined}>
      <span class="goal-meter__label">{c.label}</span>{' '}
      <span class="goal-meter__value" data-condition-value="">
        {dipped
          ? `${formatFull(now)} now, reached ${formatFull(latch.reached[c.id] ?? target)} at ${formatTime(latch.atMs)}`
          : `${formatFull(now)}/${formatFull(target)}`}
      </span>{' '}
      <span class="goal-meter__state" data-condition-state="" aria-hidden="true">
        {met ? 'met' : 'need'}
      </span>
      <span class="visually-hidden">{met ? 'met' : 'not met'}</span>{' '}
      <span class="goal-meter__mark" data-condition-mark="" aria-hidden="true">
        {met ? '✓' : '✗'}
      </span>
    </li>
  );
}

/** `NEXT: 200 WORKERS + 1 GUARD`, with `GOAL MET ·` before it once latched. */
function NextLine({ goal, met }: { goal: NonNullable<typeof selectGoal.value>; met: boolean }) {
  return (
    <p class="goal-meter__next" data-goal-next="">
      {met && (
        <b class="goal-meter__met">
          GOAL MET
          <Sep />
        </b>
      )}
      NEXT: {goal.conditions.map(goalPart).join(' + ')}
    </p>
  );
}

/** The goal's conditions, one row each (in the goal peek, Story 12.8). */
function GoalConditions() {
  const { close } = useContext(SheetContext);
  const goal = selectGoal.value;
  const met = selectLatchedGoal.value !== null;
  // No goal left (CONTINUE into Transcendence while it was open): nothing to show, so it closes.
  useEffect(() => {
    if (!goal) close();
  }, [goal, close]);
  if (!goal) return null;
  return (
    <PeekSheet header={<NextLine goal={goal} met={met} />} focus data-goal-peek="">
      <ul class="goal-meter__conditions" data-goal-conditions="">
        {goal.conditions.map((c) => (
          <ConditionRow key={c.id} c={c} />
        ))}
      </ul>
    </PeekSheet>
  );
}

/** Open the goal's conditions as a peek; returns its sheet id. */
export function openGoalPeek(sheets: SheetController): number {
  return sheets.open({ priority: 'peek', render: () => <GoalConditions /> });
}

/**
 * NEST (Story 12.8): one line of progress, `NEXT ████······ 74%` (`GOAL MET`
 * in accent once latched), and one line, `2 OF 3 MET ▸`, whose tap opens the
 * conditions as a peek: each with its value and target, `NEXT: …` its header.
 */
export function GoalMeter({ sheets }: { sheets: SheetController }) {
  const goal = selectGoal.value;
  const pct = selectGoalPercent.value;
  const met = selectLatchedGoal.value !== null;
  const metCount = useMetCount();
  if (!goal) return null;
  const total = goal.conditions.length;
  return (
    <div class="goal-meter" data-goal-meter="full" data-goal-met={met ? '' : undefined} data-goal-final={goal.to === Phase.TRANSCENDENCE ? '' : undefined}>
      {/* Goal met is announced by the live region (Story 1.32), not by this line. */}
      <div class="goal-meter__progress goal-line" data-goal-progress="">
        <span class={met ? 'goal-line__next goal-meter__met' : 'goal-line__next'}>
          {met ? 'GOAL MET' : 'NEXT'}
        </span>{' '}
        <Meter label="Phase goal" value={pct} max={100} valueText={valueText(pct)} brackets={false} />
      </div>
      <button type="button" class="goal-meter__open" aria-haspopup="dialog" data-goal-open="" onClick={() => openGoalPeek(sheets)}>
        {`${met ? total : metCount} OF ${total} MET`} <span aria-hidden="true">▸</span>
      </button>
    </div>
  );
}

/** How many of the goal's conditions are met now. */
function useMetCount(): number {
  const goal = selectGoal.value;
  return goal ? goal.conditions.filter((c) => selectConditionMet(c).value).length : 0;
}

/** Every tab but NEST: one line, `NEXT ████······ 74%`. */
export function CondensedGoalMeter() {
  const goal = selectGoal.value;
  const pct = selectGoalPercent.value;
  if (!goal) return null;
  return (
    <div class="goal-line" data-goal-meter="condensed">
      <span class="goal-line__next" aria-hidden="true">
        NEXT
      </span>{' '}
      <Meter label="Phase goal" value={pct} max={100} valueText={valueText(pct)} brackets={false} />
    </div>
  );
}

/** PhaseIndicator's per-phase class on the host (`phase-colony` …; none in Phase 1); main.css styles it. */
export function phaseClass(phase: Phase): string {
  return phase === Phase.EGG_LAYING ? '' : `phase-${phase}`;
}

/**
 * NEST's phase line: the current phase's name, then the full goal meter.
 * `host` (the `#phase-indicator` element it renders into) keeps the legacy
 * `phase-<name>` class; other classes on it (`transitioning`) are left alone.
 */
export function PhaseLine({ host, sheets }: { host?: HTMLElement; sheets: SheetController }) {
  const phase = selectPhase.value as Phase;
  useLayoutEffect(() => {
    if (!host) return;
    for (const p of Object.values(Phase)) {
      const cls = phaseClass(p);
      if (cls) host.classList.toggle(cls, p === phase);
    }
  }, [host, phase]);
  return (
    <>
      <span class="phase-text" data-phase-name="">
        {PHASE_TITLES[phase] ?? PHASE_TITLES[Phase.EGG_LAYING]}
      </span>
      <GoalMeter sheets={sheets} />
    </>
  );
}
