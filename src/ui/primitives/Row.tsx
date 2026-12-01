import type { ComponentChildren } from 'preact';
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
  /** Full-width content after the row's two parts (a note, a nested automation row). */
  readonly after?: ComponentChildren;
  /** The row element: `div` (default) or `li` in a list. */
  readonly as?: 'div' | 'li';
  readonly class?: string;
  /** Extra props for the row element (`data-*` hooks, `data-tooltip`). */
  readonly [hook: `data-${string}`]: string | undefined;
}

export function Row({ info, controls, after, as = 'div', class: cls, ...hooks }: RowProps) {
  const className = cls ? `row ${cls}` : 'row';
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
      {after !== undefined && <div class="row__after">{after}</div>}
    </>
  );
  return as === 'li' ? (
    <li class={className} data-row="" {...hooks}>
      {body}
    </li>
  ) : (
    <div class={className} data-row="" {...hooks}>
      {body}
    </div>
  );
}
