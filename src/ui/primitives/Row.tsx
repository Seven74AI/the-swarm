import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { REFUSED_EVENT, type RefusedDetail } from './refused';
import { decorate } from './Deco';
import './Row.css';

/**
 * `ui/primitives/Row` (Story 12.2; UX-DR54; ADR 0054): a row with an info part
 * and a controls part. When the controls don't fit beside the info, or the
 * character grid is narrow (< 28 columns), the controls move onto their own line
 * under the info, at full width: DESIGN.md's "below 28 columns, aligned rows
 * become label-over-value stacks". The info part is never narrower than its
 * longest word. Every row with controls uses it, so the rule lives once (Row.css).
 *
 * Hooks: `[data-row]`, `[data-row-info]`, `[data-row-controls]`; other `data-*`
 * props go on the row element.
 */
export interface RowProps {
  readonly info: ComponentChildren;
  readonly controls?: ComponentChildren;
  /**
   * Why the row's main control is disabled (Story 12.3, UX-DR55): shown on one
   * full-width line under the row (`[data-reason]`); absent (`false`) while it is enabled.
   */
  readonly reason?: string | false;
  /** Full-width content after the row's two parts (a note, a nested automation row). */
  readonly after?: ComponentChildren;
  /** The row element: `div` (default) or `li` in a list. */
  readonly as?: 'div' | 'li';
  readonly class?: string;
  /** Extra props for the row element (`data-*` hooks, `data-tooltip`). */
  readonly [hook: `data-${string}`]: string | undefined;
}

/** How long a tapped control's reason stays on the line before the row's own comes back. */
export const TAPPED_REASON_MS = 4000;

export function Row({ info, controls, after, reason, as = 'div', class: cls, ...hooks }: RowProps) {
  const className = cls ? `row ${cls}` : 'row';
  const ref = useRef<HTMLElement>(null);
  // A tap on a disabled control in this row: its reason, and a counter that restarts the flash.
  const [tapped, setTapped] = useState<{ reason: string; n: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const on = (e: Event) => {
      // Only this row's own controls: a nested row (in `after`) keeps its taps to itself.
      const controls = (e.target as Element).closest?.('[data-row-controls]');
      if (!controls || controls.closest('[data-row]') !== el) return;
      setTapped((t) => ({ reason: (e as CustomEvent<RefusedDetail>).detail.reason, n: (t?.n ?? 0) + 1 }));
    };
    el.addEventListener(REFUSED_EVENT, on);
    return () => el.removeEventListener(REFUSED_EVENT, on);
  }, []);
  // Once the main control is enabled again, a tapped reason no longer holds.
  useEffect(() => {
    if (!reason) setTapped(null);
  }, [!reason]);
  useEffect(() => {
    if (!tapped) return;
    const t = setTimeout(() => setTapped(null), TAPPED_REASON_MS);
    return () => clearTimeout(t);
  }, [tapped]);
  const line = tapped?.reason ?? (reason || null);
  const body = (
    <>
      <div class="row__info" data-row-info="">
        {info}
      </div>
      {controls !== undefined && (
        <div class="row__controls" data-row-controls="">
          {controls}
        </div>
      )}
      {line !== null && (
        <p key={tapped?.n ?? 0} class="row__reason" data-reason="" data-flash={tapped ? '' : undefined}>
          {decorate(line)}
        </p>
      )}
      {after !== undefined && <div class="row__after">{after}</div>}
    </>
  );
  return as === 'li' ? (
    <li ref={ref as never} class={className} data-row="" {...hooks}>
      {body}
    </li>
  ) : (
    <div ref={ref as never} class={className} data-row="" {...hooks}>
      {body}
    </div>
  );
}
