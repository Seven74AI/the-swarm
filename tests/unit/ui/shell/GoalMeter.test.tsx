import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import '@preact/signals';
import { gameState } from '../../../../src/state/gameSignal';
import { createInitialState, type GameState } from '../../../../src/state/GameState';
import { Phase, PHASE_ORDER } from '../../../../src/phases/phases';
import { goalFor, type GoalCondition } from '../../../../src/phases/transitions';
import { formatFull, formatTime } from '../../../../src/utils/format';
import { GoalMeter, CondensedGoalMeter, PhaseLine, PHASE_TITLES, phaseClass } from '../../../../src/ui/shell/GoalMeter';
import { createSheetController } from '../../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../../src/ui/shell/SheetHost';

/** The full meter with its sheets, its peek opened (Story 12.8: the conditions live in the peek). */
function openMeter(): { container: HTMLElement } {
  const sheets = createSheetController();
  render(
    <>
      <GoalMeter sheets={sheets} />
      <SheetHost sheets={sheets} />
    </>,
  );
  const open = document.querySelector<HTMLElement>('[data-goal-open]');
  // The meter always has its button while there is a goal: no button is a failure, not a skip.
  expect(open, 'the meter opens its conditions').not.toBeNull();
  act(() => open!.click());
  return { container: document.body };
}


/**
 * Story 1.18 (UX-DR13): NEST's goal meter reads `NEXT: <conditions>` with one
 * row per condition (met/need, ✓/✗, current/target), never naming the next
 * phase. Numbers come from the conditions in `transitions.ts`, never from here.
 */

const initial = gameState.value;

function inPhase(phase: Phase, patch: (s: GameState) => GameState = (s) => s): GameState {
  return patch({ ...createInitialState(), phase });
}

/** A COLONY goal met and latched, then the workers condition dipped below its target. */
function latchedThenDippedForTop(): void {
  const goal = goalFor(Phase.COLONY)!;
  const met = inPhase(Phase.COLONY, (s) => ({ ...s, resources: { ...s.resources, workers: 10_000 }, workersAssigned: { ...s.workersAssigned, guard: 50 } }));
  const reached = Object.fromEntries(goal.conditions.map((c) => [c.id, c.current(met)]));
  gameState.value = { ...met, resources: { ...met.resources, workers: 1 }, phaseGoal: { phase: goal.to, latched: true, atMs: 0, reached } };
}

/** Puts a COLONY state with the workers condition met and the guard condition not met. */
function colonyHalfway(): { workers: GoalCondition; guard: GoalCondition } {
  const goal = goalFor(Phase.COLONY)!;
  const workers = goal.conditions.find((c) => c.id === 'workers')!;
  const guard = goal.conditions.find((c) => c.id === 'guard')!;
  gameState.value = inPhase(Phase.COLONY, (s) => ({
    ...s,
    resources: { ...s.resources, workers: workers.target(s) },
    workersAssigned: { ...s.workersAssigned, guard: 0 },
  }));
  return { workers, guard };
}

describe('GoalMeter (Story 1.18)', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('on NEST it is one line of progress plus `n OF m MET ▸`, and the rows wait in the peek (Story 12.8)', () => {
    colonyHalfway();
    const sheets = createSheetController();
    const { container } = render(
      <>
        <GoalMeter sheets={sheets} />
        <SheetHost sheets={sheets} />
      </>,
    );
    const meter = container.querySelector('[data-goal-meter="full"]')!;
    expect(meter.querySelector('[data-goal-progress] [role="progressbar"]')).not.toBeNull();
    const open = meter.querySelector<HTMLButtonElement>('button[data-goal-open]')!;
    const total = goalFor(Phase.COLONY)!.conditions.length;
    expect(open.textContent!.replace(/\s+/g, ' ').trim()).toBe(`1 OF ${total} MET ▸`);
    // The rows are not on the meter until it is opened.
    expect(meter.querySelector('[data-goal-conditions]')).toBeNull();
    act(() => open.click());
    expect(sheets.state.value.open?.priority).toBe('peek');
    expect(document.querySelectorAll('[data-goal-peek] ul[data-goal-conditions] > li[data-condition]').length).toBe(total);
  });

  it('once latched the button reads every condition met', () => {
    latchedThenDippedForTop();
    const sheets = createSheetController();
    const { container } = render(<GoalMeter sheets={sheets} />);
    const total = goalFor(Phase.COLONY)!.conditions.length;
    expect(container.querySelector('[data-goal-open]')!.textContent).toContain(`${total} OF ${total} MET`);
    expect(container.querySelector('[data-goal-met]')).not.toBeNull();
  });

  it('reads NEXT: followed by every condition of the goal', () => {
    colonyHalfway();
    const { container } = openMeter();
    const next = container.querySelector('[data-goal-next]')!;
    expect(next.textContent).toMatch(/^NEXT: /);
    for (const c of goalFor(Phase.COLONY)!.conditions) {
      expect(next.textContent).toContain(formatFull(c.target(gameState.value)));
    }
  });

  it('has one list item per condition, each with current/target and met or need', () => {
    const { workers, guard } = colonyHalfway();
    const { container } = openMeter();
    const list = container.querySelector('ul[data-goal-conditions]')!;
    const items = list.querySelectorAll('li[data-condition]');
    expect(items.length).toBe(goalFor(Phase.COLONY)!.conditions.length);

    const s = gameState.value;
    const w = list.querySelector<HTMLElement>('[data-condition="workers"]')!;
    expect(w.dataset.met).toBe('true');
    expect(w.textContent).toContain(`${formatFull(workers.current(s))}/${formatFull(workers.target(s))}`);
    expect(w.querySelector('[data-condition-state]')!.textContent).toBe('met');
    expect(w.querySelector('[data-condition-mark]')!.textContent).toBe('✓');

    const g = list.querySelector<HTMLElement>('[data-condition="guard"]')!;
    expect(g.dataset.met).toBe('false');
    expect(g.textContent).toContain(`${formatFull(guard.current(s))}/${formatFull(guard.target(s))}`);
    expect(g.querySelector('[data-condition-state]')!.textContent).toBe('need');
    expect(g.querySelector('[data-condition-mark]')!.textContent).toBe('✗');
  });

  it('each item reads "met" or "not met" to assistive tech; the typed marks are hidden', () => {
    colonyHalfway();
    const { container } = openMeter();
    const said = (li: Element) =>
      [...li.querySelectorAll('*')]
        .filter((el) => el.children.length === 0 && !el.closest('[aria-hidden="true"]'))
        .map((el) => el.textContent)
        .join(' ');
    const w = container.querySelector('[data-condition="workers"]')!;
    const g = container.querySelector('[data-condition="guard"]')!;
    expect(said(w)).toMatch(/\bmet\b/);
    expect(said(w)).not.toMatch(/not met/);
    expect(said(g)).toMatch(/not met/);
    expect(w.querySelector('[data-condition-mark]')!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(g.querySelector('[data-condition-state]')!.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('updates a row when its condition changes', async () => {
    const { guard } = colonyHalfway();
    const { container } = openMeter();
    await act(() => {
      const s = gameState.value;
      gameState.value = { ...s, workersAssigned: { ...s.workersAssigned, guard: guard.target(s) } };
    });
    expect(container.querySelector<HTMLElement>('[data-condition="guard"]')!.dataset.met).toBe('true');
    expect(container.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('100');
  });

  it('never names the next phase, in any phase', () => {
    for (const phase of PHASE_ORDER) {
      const goal = goalFor(phase);
      if (!goal) continue;
      gameState.value = inPhase(phase);
      cleanup();
      const full = openMeter();
      const condensed = render(<CondensedGoalMeter />);
      for (const view of [full, condensed]) {
        const text = (view.container.textContent ?? '').toLowerCase();
        const label = [...view.container.querySelectorAll('[aria-valuetext],[aria-label]')]
          .map((el) => `${el.getAttribute('aria-valuetext') ?? ''} ${el.getAttribute('aria-label') ?? ''}`)
          .join(' ')
          .toLowerCase();
        for (const said of [text, label]) {
          expect(said).not.toContain(goal.to.toLowerCase());
          expect(said).not.toContain(goal.to.replace('_', ' ').toLowerCase());
          expect(said).not.toContain(PHASE_TITLES[goal.to].toLowerCase());
        }
      }
      cleanup();
    }
  });

  it('renders nothing after the last phase (no goal left)', () => {
    gameState.value = inPhase(Phase.TRANSCENDENCE);
    expect(render(<GoalMeter sheets={createSheetController()} />).container.querySelector('[data-goal-meter]')).toBeNull();
    expect(render(<CondensedGoalMeter />).container.querySelector('[data-goal-meter]')).toBeNull();
  });
});

describe('CondensedGoalMeter (Story 1.18)', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('is one line: NEXT, the bare meter and its percentage, without the condition rows', () => {
    colonyHalfway();
    const { container } = render(<CondensedGoalMeter />);
    const line = container.querySelector('[data-goal-meter="condensed"]')!;
    expect(line.textContent).toMatch(/^NEXT /);
    expect(line.querySelector('[data-goal-conditions]')).toBeNull();
    const bar = line.querySelector('[role="progressbar"]')!;
    const pct = Number(bar.getAttribute('aria-valuenow'));
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(100);
    expect(line.querySelector('[data-meter-pct]')!.textContent).toBe(`${pct}%`);
    expect(line.querySelector('.meter__bar')!.textContent).not.toContain('[');
  });
});

describe('PhaseLine (Story 1.18, replaces PhaseIndicator)', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  it('names the current phase above the full goal meter', async () => {
    gameState.value = inPhase(Phase.EGG_LAYING);
    const { container } = render(<PhaseLine sheets={createSheetController()} />);
    expect(container.querySelector('[data-phase-name]')!.textContent).toBe(PHASE_TITLES[Phase.EGG_LAYING]);
    expect(container.querySelector('[data-goal-meter="full"]')).not.toBeNull();
    await act(() => {
      gameState.value = inPhase(Phase.COLONY);
    });
    expect(container.querySelector('[data-phase-name]')!.textContent).toBe(PHASE_TITLES[Phase.COLONY]);
  });

  it('has a title for every phase', () => {
    for (const phase of PHASE_ORDER) expect(PHASE_TITLES[phase].trim()).not.toBe('');
  });

  it('keeps the legacy phase-<name> class on its host, and leaves other classes alone', async () => {
    gameState.value = inPhase(Phase.EGG_LAYING);
    const host = document.createElement('div');
    host.className = 'phase-indicator transitioning';
    document.body.appendChild(host);
    render(<PhaseLine host={host} sheets={createSheetController()} />, { container: host });
    expect([...host.classList].some((c) => c.startsWith('phase-') && c !== 'phase-indicator')).toBe(false);
    await act(() => {
      gameState.value = inPhase(Phase.COLONY);
    });
    expect(host.classList.contains(phaseClass(Phase.COLONY))).toBe(true);
    await act(() => {
      gameState.value = inPhase(Phase.COMBAT);
    });
    expect(host.classList.contains(phaseClass(Phase.COMBAT))).toBe(true);
    expect(host.classList.contains(phaseClass(Phase.COLONY))).toBe(false);
    expect(host.classList.contains('phase-indicator')).toBe(true);
    expect(host.classList.contains('transitioning')).toBe(true);
  });
});


describe('GoalMeter: the latched goal (Story 1.19)', () => {
  afterEach(() => {
    cleanup();
    gameState.value = initial;
  });

  /** COLONY with its goal met and latched at `atMs`, then the workers dipped below target. */
  function latchedThenDipped(atMs: number) {
    const goal = goalFor(Phase.COLONY)!;
    const workers = goal.conditions.find((c) => c.id === 'workers')!;
    const met = inPhase(Phase.COLONY, (s) => ({
      ...s,
      resources: { ...s.resources, workers: workers.target(s) },
      workersAssigned: { ...s.workersAssigned, guard: 1_000 },
    }));
    const reached = Object.fromEntries(goal.conditions.map((c) => [c.id, c.current(met)]));
    gameState.value = {
      ...met,
      resources: { ...met.resources, workers: workers.target(met) - 1 },
      phaseGoal: { phase: goal.to, latched: true, atMs, reached },
    };
    return { workers, reached };
  }

  it('reads GOAL MET and a full meter once latched, even after a dip', () => {
    latchedThenDipped(0);
    const { container } = openMeter();
    expect(container.querySelector('[data-goal-next]')!.textContent).toMatch(/^GOAL MET/);
    expect(container.querySelector('[data-goal-met]')).not.toBeNull();
    const meter = container.querySelector('[role="progressbar"]')!;
    expect(meter.getAttribute('aria-valuenow')).toBe(meter.getAttribute('aria-valuemax'));
  });

  it('a dipped row reads "<now> now, reached <value> at <time>"', () => {
    const atMs = 13 * 60_000 + 2_000;
    const { workers, reached } = latchedThenDipped(atMs);
    const { container } = openMeter();
    const row = container.querySelector<HTMLElement>('[data-condition="workers"]')!;
    const now = workers.current(gameState.value);
    expect(row.getAttribute('data-dipped')).toBe('true');
    expect(row.getAttribute('data-met')).toBe('true');
    expect(row.textContent).toContain(`${formatFull(now)} now, reached ${formatFull(reached.workers)} at ${formatTime(atMs)}`);
  });

  it('a row still at target reads normally', () => {
    latchedThenDipped(0);
    const { container } = openMeter();
    const row = container.querySelector<HTMLElement>('[data-condition="guard"]')!;
    expect(row.hasAttribute('data-dipped')).toBe(false);
    expect(row.getAttribute('data-met')).toBe('true');
  });

  it('the condensed meter reads full too', () => {
    latchedThenDipped(0);
    const { container } = render(<CondensedGoalMeter />);
    const meter = container.querySelector('[role="progressbar"]')!;
    expect(meter.getAttribute('aria-valuenow')).toBe(meter.getAttribute('aria-valuemax'));
  });

  it('ignores a latch left over from another phase', () => {
    const { workers } = latchedThenDipped(0);
    gameState.value = { ...gameState.value, phaseGoal: { ...gameState.value.phaseGoal!, phase: Phase.COLONY } };
    const { container } = openMeter();
    expect(container.querySelector('[data-goal-next]')!.textContent).toMatch(/^NEXT: /);
    void workers;
  });
});
