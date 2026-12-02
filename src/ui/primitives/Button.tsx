import type { ComponentChildren } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fitTarget } from './fitTarget';
import { useComputed, useSignal } from '@preact/signals';
import { HOLD_DELAY_MS, repeatDelay } from './holdRepeat';
import { decorate } from './Deco';
import { Floats, useFloats } from './floats';
import { raiseRefused } from './refused';
import './Button.css';

export type ButtonVariant = 'primary' | 'secondary';

export interface ButtonProps {
  /** `primary`: the one verb of a screen (`> ` prefix, cursor, accent border). Default `secondary`. */
  variant?: ButtonVariant;
  /** The verb. Never truncated. Typed text, or text with an inline glyph (`[ SETTINGS gear ]`, then give `label`). */
  verb: ComponentChildren;
  /** What the verb acts on. Truncated with an ellipsis when the label would not fit. */
  target?: string;
  /**
   * The target's short form (Story 12.7, `data/content/shortNames.ts`): when the
   * full target doesn't fit on the line, it shows this, then this with whole
   * words dropped (`fitTarget`), never cut inside a word.
   */
  shortTarget?: string;
  /** Accessible name, only when the visible label is typed decoration (a stepper's `[+]`): the face is then hidden and this is read. Default: the visible verb and target (WCAG 2.5.3); the cost line is the description. */
  label?: string;
  /**
   * The intent. Called on release (a tap), or repeatedly while held when `repeat`
   * is set. Returning a refusal (an `ActionResult` with `ok: false`) stops the repeat.
   */
  onPress: () => { readonly ok: boolean } | void;
  /** Hold repeats the action (buy, assign, lay). Such a button takes the press haptic (`data-feel="press"`, Story 8.9). */
  repeat?: boolean;
  /** What one accepted press gains, floated as `+N UNIT` (at most 8 a second, Story 8.9). */
  gain?: { readonly amount?: number; readonly unit: string };
  /** Why the button can't be used right now. Shown on the cost line; the button never fires. */
  disabled?: string | false;
  /** The cost line under the label (ignored while `disabled` gives a reason). */
  cost?: ComponentChildren;
  /** An id kept from a legacy control (`#click-egg`, Story 1.22). */
  id?: string;
  /** Extra classes kept from a legacy control as hooks (`click-button-at-capacity`). */
  className?: string;
  /** Stable E2E hooks (`data-action`, …) go straight onto the `<button>`. */
  [hook: `data-${string}`]: string | undefined;
}

interface Hold {
  pointerId: number;
  /** Removes the window listeners that end the hold wherever the pointer is released. */
  unlisten: () => void;
  timer: ReturnType<typeof setTimeout> | null;
  heldMs: number;
  fired: boolean;
  stopped: boolean;
}

/**
 * `ui/primitives/Button` (Story 1.11; UX-DR11, UX-DR20, UX-DR38; FR45; NFR1).
 *
 * - Pointer-down shows the pressed (inverse) state at once, through a signal
 *   bound straight to `data-pressed`: no re-render, no state write first.
 *   It stays inverse until release and never toggles on a repeat.
 * - The action fires on pointer-up over the button. Leaving the button or a
 *   pointer-cancel (the page scrolls) cancels the press.
 * - With `repeat`, a held press fires after `HOLD_DELAY_MS`, then at about
 *   8/s, faster after 1 s (`holdRepeat.ts`), each time through `onPress`, and
 *   stops at the first refusal. A release after repeats fires nothing more.
 * - Disabled uses `aria-disabled`, so the button stays focusable and its
 *   reason (on the cost line) is announced with it.
 * - The cursor of a primary action blinks (CSS, 1 Hz, 5 cycles) after mount and
 *   after each release, holds steady while pressed, and never blinks while
 *   reduced motion is in effect (`:root[data-reduced-motion="true"]`).
 *   With the single inversion per press, this keeps a held button under
 *   3 luminance changes per second (flash rule, UX-DR38).
 * - Game feel (Story 8.9): a `repeat` button is `data-feel="press"`, which main
 *   answers with one light haptic at pointer-down (`bindPressHaptics`); with
 *   `gain`, each accepted press floats `+N UNIT` (`floats.tsx`, at most 8 a second).
 */
export function Button(props: ButtonProps) {
  const { variant = 'secondary', verb, target, shortTarget, label, onPress, repeat = false, gain, disabled = false, cost, id, className, ...hooks } = props;
  const shownTarget = useFittedTarget(target, shortTarget, typeof verb === 'string' ? verb : '');
  const floats = useFloats();
  const pressed = useSignal(false);
  const blink = useComputed(() => String(!pressed.value));
  const [blinkRun, setBlinkRun] = useState(0);
  const hold = useRef<Hold | null>(null);
  const press = useRef(onPress);
  press.current = onPress;
  const costId = useId();

  const primary = variant === 'primary';
  const isDisabled = disabled !== false && disabled !== '';
  const costLine = isDisabled ? disabled : cost;

  function clear(): void {
    const h = hold.current;
    if (h?.timer != null) clearTimeout(h.timer);
    h?.unlisten();
    hold.current = null;
    pressed.value = false;
  }

  useEffect(() => clear, []);

  /** Run the action once; true while it is accepted. */
  function fire(): boolean {
    const result = press.current();
    const ok = !(result && result.ok === false);
    if (ok && gain) floats.spawn(gain.amount ?? 1);
    return ok;
  }

  function step(): void {
    const h = hold.current;
    if (!h || h.stopped) return;
    h.fired = true;
    if (!fire()) {
      h.stopped = true;
      h.timer = null;
      return;
    }
    const delay = repeatDelay(h.heldMs);
    h.heldMs += delay;
    h.timer = setTimeout(step, delay);
  }

  /** A tap on a disabled button says why (Story 12.3): it raises its reason, and fires nothing. */
  function refuse(e: Event): void {
    if (isDisabled && typeof disabled === 'string') raiseRefused(e.currentTarget as Element, disabled);
  }

  function onPointerDown(e: PointerEvent): void {
    if (isDisabled || e.button !== 0 || hold.current) return;
    const el = e.currentTarget as HTMLElement;
    // Touch pointers are captured implicitly; release so dragging off is seen.
    if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
    pressed.value = true;
    // The release may land elsewhere: a sheet can slide up over the held button (the
    // room-opened choice over DIG) and take it. Any release or cancel of this pointer,
    // or the window losing focus, ends the hold; a release over the button is its own.
    const pointerId = e.pointerId;
    const away = (ev: Event): void => {
      if (ev instanceof PointerEvent && (ev.pointerId !== pointerId || el.contains(ev.target as Node))) return;
      if (hold.current?.pointerId === pointerId) clear();
    };
    window.addEventListener('pointerup', away, true);
    window.addEventListener('pointercancel', away, true);
    window.addEventListener('blur', away);
    const unlisten = (): void => {
      window.removeEventListener('pointerup', away, true);
      window.removeEventListener('pointercancel', away, true);
      window.removeEventListener('blur', away);
    };
    hold.current = {
      pointerId,
      unlisten,
      timer: repeat ? setTimeout(step, HOLD_DELAY_MS) : null,
      heldMs: HOLD_DELAY_MS,
      fired: false,
      stopped: false,
    };
  }

  function onPointerUp(e: PointerEvent): void {
    if (isDisabled && e.button === 0) {
      refuse(e);
      return;
    }
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    const tapped = !h.fired;
    clear();
    if (tapped) fire();
    setBlinkRun((n) => n + 1);
  }

  function onPointerAway(e: PointerEvent): void {
    const h = hold.current;
    if (!h || h.pointerId !== e.pointerId) return;
    clear();
  }

  function onClick(e: MouseEvent): void {
    // Pointer presses fire on pointer-up; only keyboard activation (detail 0) acts here.
    if (e.detail !== 0) return;
    if (isDisabled) {
      refuse(e);
      return;
    }
    fire();
    setBlinkRun((n) => n + 1);
  }

  return (
    <button
      type="button"
      id={id}
      class={className ? `swarm-btn ${className}` : 'swarm-btn'}
      data-variant={isDisabled ? 'disabled' : variant}
      data-kind={variant}
      data-pressed={pressed}
      data-feel={repeat ? 'press' : undefined}
      aria-disabled={isDisabled ? 'true' : undefined}
      aria-describedby={costLine != null ? costId : undefined}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerAway}
      onPointerCancel={onPointerAway}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      {...hooks}
    >
      <span class="swarm-btn__line">
        {primary && (
          <span class="swarm-btn__prefix" data-prefix="" aria-hidden="true">
            {'> '}
          </span>
        )}
        {/* A face of typed decoration (`[+]`) is hidden; its full name is read instead (Story 1.32). */}
        {label !== undefined && <span class="visually-hidden">{label}</span>}
        <span class="swarm-btn__label" aria-hidden={label !== undefined ? 'true' : undefined}>
          <span class="swarm-btn__verb" data-verb="">
            {verb}
          </span>
          {target && ' '}
          {target && (
            <span
              class="swarm-btn__target"
              data-target=""
              data-target-form={shownTarget.form}
              ref={shownTarget.ref}
              aria-hidden={shownTarget.form !== 'full' ? 'true' : undefined}
            >
              {decorate(shownTarget.text)}
            </span>
          )}
          {/* A shortened face is drawn; the full target is read (Story 12.7). */}
          {target && shownTarget.form !== 'full' && <span class="visually-hidden">{target}</span>}
        </span>
        {primary && !isDisabled && (
          <span key={blinkRun} class="swarm-btn__cursor" data-cursor="" data-blink={blink} aria-hidden="true">
            █
          </span>
        )}
      </span>
      {costLine != null && (
        <span class="swarm-btn__cost" data-cost="" id={costId} aria-hidden="true">
          {decorate(costLine)}
        </span>
      )}
      {gain && <Floats floats={floats.list} unit={gain.unit} />}
    </button>
  );
}

/**
 * Story 12.7: the target a one-line button shows. Without a short form, the
 * target as given (CSS truncates it). With one, the room left on the line is
 * measured with a hidden probe at the target's type, and `fitTarget` picks the
 * longest form that fits; again on resize and once the web font is in.
 */
function useFittedTarget(target: string | undefined, short: string | undefined, verbText: string) {
  const ref = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(target ?? '');
  useLayoutEffect(() => {
    setText(target ?? '');
    const el = ref.current;
    if (!target || short === undefined || !el) return;
    const label = el.parentElement;
    const verb = label?.querySelector<HTMLElement>('.swarm-btn__verb');
    const btn = label?.closest<HTMLElement>('.swarm-btn');
    if (!label || !verb || !btn) return;
    let cancelled = false;
    const width = (e: Element) => e.getBoundingClientRect().width;
    const measure = () => {
      if (cancelled) return;
      // The line's room: the button's content box, less the prefix, the cursor, the verb and the gap
      // after it; a pixel kept back, so rounding never clips the last letter.
      const bs = getComputedStyle(btn);
      const inner = width(btn) - (parseFloat(bs.paddingLeft) || 0) - (parseFloat(bs.paddingRight) || 0) - (parseFloat(bs.borderLeftWidth) || 0) - (parseFloat(bs.borderRightWidth) || 0);
      const beside = [...btn.querySelectorAll('.swarm-btn__prefix, .swarm-btn__cursor')].reduce((w, e) => w + width(e), 0);
      const room = inner - beside - width(verb) - (parseFloat(getComputedStyle(label).columnGap) || 0) - 1;
      if (inner < 1) return;
      const probe = document.createElement('span');
      probe.className = 'swarm-btn__target';
      probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;overflow:visible;max-width:none;width:auto';
      label.append(probe);
      const fits = (t: string) => {
        probe.textContent = t;
        return width(probe) <= room;
      };
      setText(fitTarget(target, short, fits));
      probe.remove();
    };
    measure();
    void document.fonts?.ready.then(measure);
    if (typeof ResizeObserver === 'undefined') {
      return () => {
        cancelled = true;
      };
    }
    const ro = new ResizeObserver(measure);
    ro.observe(btn);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [target, short, verbText]);
  const form = !target || text === target ? 'full' : text === short ? 'short' : text === '' ? 'none' : 'cut';
  return { ref, text: target ? text : '', form };
}
