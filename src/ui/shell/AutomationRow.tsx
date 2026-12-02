import type { ActionResult } from '../../actions';
import {
  selectAutomationBlock,
  selectAutomationCount,
  selectAutomationOn,
  selectAutomationShown,
  selectAutomationState,
  selectAutomationTarget,
} from '../../state/selectors';
import { AUTOMATION_BLOCK_TEXT, automationVerb, type AutomationVerb } from '../../data/content/automation';
import { automationBalance } from '../../data/balance/automation';
import { formatFull } from '../../utils/format';
import { Stepper } from '../primitives/Stepper';
import { Sep } from '../primitives/Deco';
import { PeekSheet } from './Sheet';
import type { SheetController } from './SheetController';
import './AutomationRow.css';

/** The actions the row calls (a subset of `Actions`). */
export interface AutomationRowActions {
  setAutomationTarget(verb: AutomationVerb, target: number): ActionResult;
  setAutomation(verb: AutomationVerb, on: boolean): ActionResult;
}

/** `holding at 14`, `14 of 20`, or `holding at 14 · food short` (warn). */
function Status({ verb }: { verb: AutomationVerb }) {
  const kind = selectAutomationState(verb).value;
  if (kind === 'off') return null;
  const count = formatFull(selectAutomationCount(verb).value);
  const block = selectAutomationBlock(verb).value;
  return (
    <p
      class="automation-row__status"
      data-automation-status={kind}
      data-warn={kind === 'blocked' ? '' : undefined}
    >
      {kind === 'working' ? (
        <>
          {count} of {formatFull(selectAutomationTarget(verb).value)}
        </>
      ) : (
        <>holding at {count}</>
      )}
      {block && (
        <>
          <Sep />
          {AUTOMATION_BLOCK_TEXT[block]}
        </>
      )}
    </p>
  );
}

/** `[AUTO]`, inverse when on; one tap turns the rule on or off. */
function AutoToggle({ verb, actions }: { verb: AutomationVerb; actions: AutomationRowActions }) {
  const on = selectAutomationOn(verb).value;
  return (
    <button
      type="button"
      class="automation-row__auto"
      aria-pressed={on ? 'true' : 'false'}
      data-action="toggle-automation"
      onClick={() => actions.setAutomation(verb, !selectAutomationOn(verb).peek())}
    >
      <span aria-hidden="true">[</span>AUTO<span aria-hidden="true">]</span>
    </button>
  );
}

/** `KEEP 20 IN THE BROOD`: the rule as words (the verb's `keep` words from its definition). */
const ruleText = (verb: AutomationVerb, target: number): string => `KEEP ${formatFull(target)} ${automationVerb(verb).keep}`;

/**
 * The rule sheet (Story 12.5, UX-DR56): a peek with the target stepper
 * (`[−] N [+]`, ×1 / ×10 / ×MAX, hold-to-repeat), `[AUTO]` and DONE. Each step
 * applies at once. It takes focus to its header and gives it back to the
 * sentence when it closes.
 *
 * Hooks: `[data-automation-sheet=<verb>]`, `[data-automation-target]`, `[data-step]`.
 */
function RuleSheet({ verb, actions }: { verb: AutomationVerb; actions: AutomationRowActions }) {
  const def = automationVerb(verb);
  const target = selectAutomationTarget(verb).value;
  const things = (n: number) => `${n === 1 ? 'one' : n} ${n === 1 ? def.one : def.many}`;
  return (
    <PeekSheet header={ruleText(verb, target)} closeLabel="DONE" focus data-automation-sheet={verb}>
      <div class="automation-sheet__line">
        <Stepper
          value={target}
          available={automationBalance.targets.maxTarget}
          onStep={(delta) => actions.setAutomationTarget(verb, selectAutomationTarget(verb).peek() + delta)}
          addLabel={(n) => `Keep ${things(n)} more`}
          removeLabel={(n) => `Keep ${things(n)} fewer`}
          addDisabled="at the most"
          removeDisabled="at none"
          data-automation-target=""
        />
        <AutoToggle verb={verb} actions={actions} />
      </div>
      <Status verb={verb} />
    </PeekSheet>
  );
}

/** Open a verb's rule sheet; returns its sheet id. */
export function openRuleSheet(sheets: SheetController, verb: AutomationVerb, actions: AutomationRowActions): number {
  return sheets.open({ priority: 'peek', render: () => <RuleSheet verb={verb} actions={actions} /> });
}

/**
 * The automation target row (Story 4.10, UX-DR16; DESIGN.md "Automation
 * target row"). It renders nothing until the verb can be automated
 * (`selectAutomationShown`), and goes under the verb it automates.
 *
 * Story 12.5 (UX-DR56, #493): the rule reads as one sentence button,
 * `KEEP 20 IN THE BROOD ▸`, then `[AUTO]` at the row's end. The sentence wraps
 * at spaces only; `[AUTO]` never sits between its words. A tap on the sentence
 * opens the rule sheet (the stepper lives there). With AUTO on, the line under
 * it says how the colony is doing.
 *
 * Hooks: `[data-automation=<verb>][data-auto=on|off]`,
 * `button[data-action="edit-automation"]`,
 * `button[data-action="toggle-automation"][aria-pressed]`,
 * `[data-automation-status=holding|working|blocked][data-warn]`.
 *
 * `compact` (NEST's brood line, Story 9.7): the same sentence, with no margin
 * of its own; the brood line puts it on its own line under the counts.
 */
export function AutomationRow({
  verb,
  actions,
  sheets,
  compact = false,
}: {
  verb: AutomationVerb;
  actions: AutomationRowActions;
  sheets: SheetController;
  compact?: boolean;
}) {
  if (!selectAutomationShown(verb).value) return null;
  const target = selectAutomationTarget(verb).value;
  const on = selectAutomationOn(verb).value;
  return (
    <div class={compact ? 'automation-row automation-row--compact' : 'automation-row'} data-automation={verb} data-auto={on ? 'on' : 'off'}>
      <div class="automation-row__line">
        <button
          type="button"
          class="automation-row__rule"
          aria-haspopup="dialog"
          data-action="edit-automation"
          onClick={() => openRuleSheet(sheets, verb, actions)}
        >
          <span class="automation-row__room" aria-hidden="true" />
          {ruleText(verb, target)} <span aria-hidden="true">▸</span>
        </button>
        <AutoToggle verb={verb} actions={actions} />
      </div>
      <Status verb={verb} />
    </div>
  );
}
