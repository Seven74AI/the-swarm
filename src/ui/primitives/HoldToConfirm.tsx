import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { useSignal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals-core';
import type { ConfirmStyle } from '../../platform/settings';
import { ARM_MS, HOLD_STEPS, cellTimeMs, drainStepMs } from './holdConfirm';
import './Button.css';
import './HoldToConfirm.css';
import { raiseRefused } from './refused';
import { say } from './say';

/** The two settings HoldToConfirm reads (a `Settings` signal from main fits). */
export interface ConfirmSettings {
  readonly confirmStyle: ConfirmStyle;
  /** Hold duration, whole ms. */
  readonly confirmHoldMs: number;
}

export interface HoldToConfirmProps {
  /** The verb. Never truncated; upper-cased in `> TAP AGAIN TO <VERB>`. */
  verb: string;
  /** What the verb acts on. Truncated with an ellipsis when the label would not fit. */
  target?: string;
  /** The irreversible intent. Called once, when the hold completes or on the second tap. */
  onConfirm: () => { readonly ok: boolean } | void;
  /** Confirm style and hold duration, passed in from main (platform settings, Story 1.10). */
  settings: ReadonlySignal<ConfirmSettings>;
  /** Why the action can't be used right now. Shown on the cost line; it never fires. */
  disabled?: string | false;
  /** The cost line under the label (ignored while `disabled` gives a reason). */
  cost?: ComponentChildren;
  /** Extra classes for legacy selectors and styles (`btn-prestige`, …). */
  class?: string;
  title?: string;
  /** Stable E2E hooks (`data-action`, …) go straight onto the `<button>`. */
  [hook: `data-${string}`]: string | undefined;
}

type Source = { kind: 'pointer'; id: number } | { kind: 'key'; key: string };

interface Hold {
  source: Source;
  cells: number;
  holdMs: number;
  timer: ReturnType<typeof setTimeout> | null;
}

const isConfirmKey = (key: string): boolean => key === 'Enter' || key === ' ';

/**
 * `ui/primitives/HoldToConfirm` (Story 1.13, UX-DR21): the one control for
 * irreversible actions (prestige, research cancel, save import).
 *
 * - **Hold** (default): pointer-down, or Enter/Space held on the focused
 *   control, fills a meter over `confirmHoldMs` (Story 12.9: a bar at least
 *   12 px tall, read as `HOLD · 60 %`). The action fires once, when the meter
 *   completes. Release, drag-off, pointer-cancel or blur before that drains the
 *   meter and fires nothing. A plain click never fires. The hold's start and its
 *   end (done, or let go) are said in the live region (`say`).
 * - **Two taps**: the first tap (or keyboard activation) arms the control for
 *   `ARM_MS`: it re-labels `> TAP AGAIN TO <VERB>` in inverse video. A second
 *   tap inside the window fires; otherwise it disarms.
 * - Enter and Space stay with the control (page shortcuts like Space for the primary action,
 *   don't see them).
 * - Disabled uses `aria-disabled`, like `Button`, so it stays focusable.
 * - Looks like a primary `Button` (same CSS), pressed in inverse video.
 */
export function HoldToConfirm(props: HoldToConfirmProps) {
  const { verb, target, onConfirm, settings, disabled = false, cost, class: extraClass, title, ...hooks } = props;
  const { confirmStyle } = settings.value;
  const pressed = useSignal(false);
  const [cells, setCells] = useState(0);
  const [armed, setArmed] = useState(false);
  const hold = useRef<Hold | null>(null);
  const drainTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(0);
  const confirm = useRef(onConfirm);
  confirm.current = onConfirm;
  const self = useRef<HTMLButtonElement>(null);
  const spoken = useRef(verb);
  spoken.current = target ? `${verb} ${target}` : verb;
  const sayLine = (line: string): void => {
    if (self.current) say(self.current, line);
  };
  const costId = useId();

  const isDisabled = disabled !== false && disabled !== '';
  const costLine = isDisabled ? disabled : cost;
  const costText = typeof costLine === 'string' || typeof costLine === 'number' ? String(costLine) : null;
  const holdMode = confirmStyle !== 'twoTaps';

  function show(n: number): void {
    shown.current = n;
    setCells(n);
  }

  function stopDrain(): void {
    if (drainTimer.current != null) clearTimeout(drainTimer.current);
    drainTimer.current = null;
  }

  function disarm(): void {
    if (armTimer.current != null) clearTimeout(armTimer.current);
    armTimer.current = null;
    setArmed(false);
  }

  useEffect(
    () => () => {
      if (hold.current?.timer != null) clearTimeout(hold.current.timer);
      hold.current = null;
      stopDrain();
      if (armTimer.current != null) clearTimeout(armTimer.current);
    },
    [],
  );

  // Changing the confirm style resets any hold or armed tap.
  useEffect(() => {
    abort();
    disarm();
  }, [confirmStyle]);

  function step(): void {
    const h = hold.current;
    if (!h) return;
    h.cells += 1;
    if (h.cells >= HOLD_STEPS) {
      hold.current = null;
      pressed.value = false;
      show(0);
      const result = confirm.current();
      // A refused action says its own reason (Story 12.3); only an accepted one is "done".
      if (!(result && result.ok === false)) sayLine(`${spoken.current}: done.`);
      return;
    }
    show(h.cells);
    h.timer = setTimeout(step, cellTimeMs(h.cells + 1, h.holdMs) - cellTimeMs(h.cells, h.holdMs));
  }

  function start(source: Source): void {
    if (isDisabled || hold.current) return;
    stopDrain();
    const holdMs = settings.peek().confirmHoldMs;
    pressed.value = true;
    show(0);
    hold.current = { source, cells: 0, holdMs, timer: setTimeout(step, cellTimeMs(1, holdMs)) };
    sayLine(`Holding to ${spoken.current}. Keep holding.`);
  }

  function drain(stepMs: number): void {
    if (shown.current <= 0) {
      drainTimer.current = null;
      return;
    }
    show(shown.current - 1);
    drainTimer.current = setTimeout(() => drain(stepMs), stepMs);
  }

  /** End a hold before it completes: nothing fires, the ring drains. */
  function abort(): void {
    const h = hold.current;
    pressed.value = false;
    if (!h) return;
    if (h.timer != null) clearTimeout(h.timer);
    hold.current = null;
    stopDrain();
    sayLine(`Let go. ${spoken.current} not done.`);
    const stepMs = drainStepMs(h.holdMs);
    drainTimer.current = setTimeout(() => drain(stepMs), stepMs);
  }

  const holding = (match: (s: Source) => boolean): boolean => hold.current != null && match(hold.current.source);

  function onPointerDown(e: PointerEvent): void {
    if (isDisabled || e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    // Touch pointers are captured implicitly; release so dragging off is seen.
    if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (holdMode) start({ kind: 'pointer', id: e.pointerId });
    else pressed.value = true;
  }

  /** A tap on a disabled hold says why (Story 12.3): it raises its reason, and confirms nothing. */
  function refuse(e: Event): void {
    if (isDisabled && typeof disabled === 'string') raiseRefused(e.currentTarget as Element, disabled);
  }

  function onPointerEnd(e: PointerEvent): void {
    if (isDisabled) {
      if (e.type === 'pointerup' && e.button === 0) refuse(e);
      return;
    }
    if (!holdMode) {
      pressed.value = false;
      return;
    }
    if (holding((s) => s.kind === 'pointer' && s.id === e.pointerId)) abort();
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (!isConfirmKey(e.key)) return;
    e.stopPropagation();
    if (!holdMode) return;
    // No native click: the hold decides.
    e.preventDefault();
    if (!e.repeat) start({ kind: 'key', key: e.key });
  }

  function onKeyUp(e: KeyboardEvent): void {
    if (!isConfirmKey(e.key)) return;
    e.stopPropagation();
    if (!holdMode) return;
    e.preventDefault();
    if (holding((s) => s.kind === 'key' && s.key === e.key)) abort();
  }

  function onBlur(): void {
    if (holding((s) => s.kind === 'key')) abort();
  }

  function onClick(e: MouseEvent): void {
    e.preventDefault();
    if (isDisabled) {
      if (e.detail === 0) refuse(e);
      return;
    }
    if (holdMode) return;
    if (armTimer.current != null) {
      disarm();
      confirm.current();
      return;
    }
    setArmed(true);
    armTimer.current = setTimeout(() => {
      armTimer.current = null;
      setArmed(false);
    }, ARM_MS);
  }

  const showArmed = armed && !holdMode && !isDisabled;
  const label = target ? `${verb} ${target}` : verb;
  const action = showArmed ? `Tap again to ${label}` : holdMode ? `Hold to ${label}` : label;

  return (
    <button
      ref={self}
      type="button"
      class={`swarm-btn swarm-confirm${extraClass ? ` ${extraClass}` : ''}`}
      data-variant={isDisabled ? 'disabled' : 'primary'}
      data-kind="primary"
      data-confirm-style={holdMode ? 'hold' : 'twoTaps'}
      data-pressed={pressed}
      data-armed={showArmed ? 'true' : undefined}
      data-progress={holdMode ? String(cells) : undefined}
      aria-disabled={isDisabled ? 'true' : undefined}
      // The name holds every word on the face, a text cost line too (WCAG 2.5.3, label in name).
      // A cost line drawn as markup can't go into a string (it read `[object Object]`, #466):
      // it describes the button instead, as on Button.
      aria-label={costText != null ? `${action} ${costText}` : action}
      aria-describedby={costLine != null && costText == null ? costId : undefined}
      title={title}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerLeave={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={onBlur}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      {...hooks}
    >
      <span class="swarm-btn__line">
        {showArmed ? (
          <span class="swarm-btn__label">
            <span class="swarm-btn__verb" data-verb="">
              {`> TAP AGAIN TO ${verb.toUpperCase()}`}
            </span>
          </span>
        ) : (
          <span class="swarm-btn__label">
            <span class="swarm-btn__verb" data-verb="">
              {verb}
            </span>
            {target && (
              <span class="swarm-btn__target" data-target="">
                {target}
              </span>
            )}
          </span>
        )}
      </span>
      {holdMode && !isDisabled && <HoldMeter steps={cells} />}
      {/* A space between the label and the cost line keeps their words apart in the name. */}
      {costLine != null && ' '}
      {costLine != null && (
        <span class="swarm-btn__cost" data-cost="" id={costId}>
          {costLine}
        </span>
      )}
    </button>
  );
}

/**
 * The hold's progress (Story 12.9): a bar at least 12 px tall, empty at rest, and
 * `HOLD · 60 %` beside it while it fills. No words at rest, so the face reads as
 * the button's name (`Hold to PRESTIGE`, WCAG 2.5.3). Hidden from the name: the
 * hold's start and end are said in the live region instead.
 */
function HoldMeter({ steps }: { steps: number }) {
  const pct = Math.floor((steps * 100) / HOLD_STEPS);
  return (
    <span class="swarm-confirm__meter" data-hold-meter="" aria-hidden="true">
      <span class="swarm-confirm__bar">
        <span class="swarm-confirm__fill" data-hold-fill="" style={{ width: `${pct}%` }} />
      </span>
      {steps > 0 && <span class="swarm-confirm__meter-text">{`HOLD · ${pct} %`}</span>}
    </span>
  );
}
