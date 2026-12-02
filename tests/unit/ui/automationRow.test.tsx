import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/preact';
import { gameState } from '../../../src/state/gameSignal';
import { Phase } from '../../../src/phases/phases';
import { AutomationRow } from '../../../src/ui/shell/AutomationRow';
import { automationBalance } from '../../../src/data/balance/automation';
import { soldierBalance } from '../../../src/data/balance/soldiers';
import { testActions } from '../helpers/actions';
import { makeState, type StateOverrides } from '../helpers/makeState';
import { visibleText } from '../helpers/a11y';
import { createSheetController, type SheetController } from '../../../src/ui/shell/SheetController';
import { SheetHost } from '../../../src/ui/shell/SheetHost';

/**
 * Story 4.10 (UX-DR16): the automation target row, under the verb once it can
 * be automated, with `holding at N` or a warn reason under it. Story 12.5
 * (UX-DR56, #493): the rule reads as a sentence button, `KEEP 20 IN TRAINING ▸`,
 * plus `[AUTO]` (inverse when on); the sentence opens the rule sheet, a peek
 * with the target stepper, `[AUTO]` and DONE.
 */

const N = automationBalance.targets.unlockAfterManual;
const tap = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0 });
};

function seed(over: StateOverrides = {}): void {
  gameState.value = makeState({
    phase: Phase.COMBAT,
    resources: { workers: 30, food: 100_000, nestCapacity: 100 },
    workersAssigned: { gather: 0, forage: 0, tend: 0, dig: 0, guard: 0, researchers: 0 },
    ...over,
  });
}

let sheets: SheetController;
const mount = (compact = false) =>
  render(
    <>
      <AutomationRow verb="train" actions={testActions()} sheets={sheets} compact={compact} />
      <SheetHost sheets={sheets} />
    </>,
  ).container;
const sentence = (c: Element) => c.querySelector('[data-automation="train"] button[data-action="edit-automation"]') as HTMLButtonElement;
const ruleSheet = () => document.querySelector('[data-automation-sheet="train"]');

beforeEach(() => {
  vi.useFakeTimers();
  sheets = createSheetController();
  seed();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('the automation target row', () => {
  it('is absent until the verb is learned', () => {
    const c = mount();
    expect(c.querySelector('[data-automation="train"]')).toBeNull();
  });

  it('appears after N manual performances as the rule in a sentence, KEEP N IN TRAINING ▸, and [AUTO]', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    const row = c.querySelector('[data-automation="train"]')!;
    expect(row).not.toBeNull();
    const text = visibleText(sentence(c)).replace(/\s+/g, ' ').trim();
    expect(text).toBe(`KEEP ${automationBalance.targets.defaultTarget} IN TRAINING ▸`);
    // The stepper moved to the rule sheet: the row has none.
    expect(row.querySelector('[data-step]')).toBeNull();
    const toggle = row.querySelector('[data-action="toggle-automation"]')!;
    expect(visibleText(toggle)).toContain('AUTO');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    // [AUTO] comes after the sentence, at the row's end.
    expect(sentence(c).compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the compact row is the same sentence', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount(true);
    expect(visibleText(sentence(c)).replace(/\s+/g, ' ').trim()).toBe(`KEEP ${automationBalance.targets.defaultTarget} IN TRAINING ▸`);
    expect(c.querySelector('[data-automation="train"] [data-step]')).toBeNull();
  });

  it('appears from the phase after its own without any manual performance', () => {
    seed({ phase: Phase.EXPANSION });
    expect(mount().querySelector('[data-automation="train"]')).not.toBeNull();
  });

  it('[AUTO] on the row turns it on in one tap (inverse when on)', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => {
      (c.querySelector('[data-automation="train"] [data-action="toggle-automation"]') as HTMLButtonElement).click();
    });
    expect(gameState.value.automation.targets.train.on).toBe(true);
    expect(c.querySelector('[data-action="toggle-automation"]')!.getAttribute('aria-pressed')).toBe('true');
    expect(c.querySelector('[data-automation="train"]')!.getAttribute('data-auto')).toBe('on');
  });

  it('the sentence opens the rule sheet: a peek with the stepper, [AUTO] and DONE', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => sentence(c).click());
    expect(sheets.state.value.open?.priority).toBe('peek');
    const sheet = ruleSheet()!;
    expect(sheet).not.toBeNull();
    expect(sheet.querySelector('[data-automation-target] [data-step="add"]')).not.toBeNull();
    // ×1 / ×10 / ×MAX, unlike the old compact row's steps of one.
    expect(sheet.querySelectorAll('[data-multiplier]').length).toBeGreaterThanOrEqual(3);
    expect(sheet.querySelector('button[data-action="toggle-automation"][aria-pressed]')).not.toBeNull();
    expect(visibleText(sheet.querySelector('[data-sheet-close]')!)).toContain('DONE');
  });

  it('a step in the rule sheet applies at once, and the row reads the new target', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => sentence(c).click());
    const before = gameState.value.automation.targets.train.target;
    act(() => tap(ruleSheet()!.querySelector('[data-step="add"]')!));
    const after = gameState.value.automation.targets.train.target;
    expect(after).toBeGreaterThan(before);
    expect(visibleText(sentence(c))).toContain(`KEEP ${after} `);
  });

  it('[AUTO] in the rule sheet turns the rule on and off', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => sentence(c).click());
    act(() => (ruleSheet()!.querySelector('[data-action="toggle-automation"]') as HTMLButtonElement).click());
    expect(gameState.value.automation.targets.train.on).toBe(true);
    act(() => (ruleSheet()!.querySelector('[data-action="toggle-automation"]') as HTMLButtonElement).click());
    expect(gameState.value.automation.targets.train.on).toBe(false);
  });

  it('the rule sheet takes focus to its header, and DONE returns it to the sentence', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    // No focus before the tap: a tap doesn't focus a button on iOS, focus must still come back.
    (document.activeElement as HTMLElement | null)?.blur();
    act(() => sentence(c).click());
    const header = ruleSheet()!.querySelector('[data-sheet-header]')!;
    expect(document.activeElement).toBe(header);
    act(() => (ruleSheet()!.querySelector('[data-sheet-close]') as HTMLButtonElement).click());
    expect(ruleSheet()).toBeNull();
    expect(document.activeElement).toBe(sentence(c));
  });

  it('[AUTO] is described by its rule, so two rows never read as two bare AUTO buttons', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    const toggle = c.querySelector('[data-automation="train"] [data-action="toggle-automation"]')!;
    const ids = (toggle.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    expect(ids.map((id) => document.getElementById(id)).some((el) => el === sentence(c))).toBe(true);
  });

  it('taps while another sheet holds the screen queue one rule sheet, not one per tap', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => void sheets.open({ priority: 'decision', dismissible: false, render: () => <div data-test-decision="" /> }));
    act(() => {
      sentence(c).click();
      sentence(c).click();
      sentence(c).click();
    });
    expect(sheets.state.value.queue.length).toBe(1);
  });

  it('the rule sheet replaces an open peek and never stacks on it', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => void sheets.open({ priority: 'peek', render: () => <div data-test-peek="" /> }));
    act(() => sentence(c).click());
    expect(document.querySelectorAll('[data-sheet], [data-test-peek]').length).toBe(1);
    expect(ruleSheet()).not.toBeNull();
  });

  it('the rule sheet closes when its row goes away', () => {
    seed({ automation: { performed: { train: N } } });
    const c = mount();
    act(() => sentence(c).click());
    expect(ruleSheet()).not.toBeNull();
    // The verb can no longer be automated (an earlier phase, nothing performed): the row is gone.
    act(() => seed({ phase: Phase.COLONY }));
    expect(c.querySelector('[data-automation="train"]')).toBeNull();
    expect(ruleSheet()).toBeNull();
  });

  it('shows holding at N once the target is met', () => {
    seed({ combatSoldiers: 10, automation: { performed: { train: N }, targets: { train: { target: 10, on: true } } } });
    const status = mount().querySelector('[data-automation-status]')!;
    expect(status.getAttribute('data-automation-status')).toBe('holding');
    expect(visibleText(status)).toContain('holding at 10');
  });

  it('shows the warn reason when the colony cannot reach the target', () => {
    seed({
      combatSoldiers: 4,
      resources: { workers: 30, food: soldierBalance.costFood - 1, nestCapacity: 100 },
      automation: { performed: { train: N }, targets: { train: { target: 10, on: true } } },
    });
    const status = mount().querySelector('[data-automation-status]')!;
    expect(status.getAttribute('data-automation-status')).toBe('blocked');
    expect(status.hasAttribute('data-warn')).toBe(true);
    expect(visibleText(status)).toContain('holding at 4');
    expect(visibleText(status)).toContain('food short');
  });

  it('with AUTO off, no status line', () => {
    seed({ automation: { performed: { train: N } } });
    expect(mount().querySelector('[data-automation-status]')).toBeNull();
  });
});
