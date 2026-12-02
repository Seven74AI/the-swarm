import { TABS, type TabId } from '../../data/content/tabs';
import type { TabShell } from './tabShell';
import { Abbr } from '../primitives/Deco';
import { TAB_GLYPHS } from '../glyphs/tabs';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** A tab's room for its label beyond the label itself (its side padding), in px. */
const TAB_PAD_PX = 8;

/**
 * Whether every label fits in its tab (Story 12.7): each tab gets an equal
 * share of the bar, and a label needs its width plus the tab's padding.
 */
export function tabsFit(labelWidths: readonly number[], barWidth: number, pad = TAB_PAD_PX): boolean {
  if (labelWidths.length === 0) return true;
  const share = barWidth / labelWidths.length;
  return labelWidths.every((w) => w + pad <= share);
}

/** Measures the full labels (drawn hidden) against the bar: true while they don't fit. */
function useCompact(bar: { current: HTMLElement | null }, enabled: boolean, shape: string): boolean {
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el || !enabled) return;
    const measure = () => {
      const widths = [...el.querySelectorAll<HTMLElement>('[data-tab-measure]')].map((m) => m.getBoundingClientRect().width);
      const w = el.clientWidth;
      if (w < 1) return;
      // A tab's own side padding, as drawn (it grows with the text): its roomy face's padding.
      const tab = el.querySelector<HTMLElement>('[data-tab]');
      const cs = tab ? getComputedStyle(tab) : null;
      const pad = Math.max(TAB_PAD_PX, cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0);
      setCompact(!tabsFit(widths, w, pad));
    };
    measure();
    void document.fonts?.ready.then(measure);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const m of el.querySelectorAll('[data-tab-measure]')) ro.observe(m);
    return () => ro.disconnect();
    // Again when a tab unlocks or a dot appears: the bar's size doesn't change then.
  }, [enabled, shape]);
  return compact;
}

/**
 * Bottom tab bar (Story 1.15, UX-DR9): the active tab in inverse video, `•`
 * on a tab where something became affordable since the last visit, no
 * numeric badges. Hidden in Phase 1.
 *
 * On desktop (Story 1.29, `shell.columns`) the same buttons are the left text
 * rail: full tab names and, with `keys`, the key of each tab's shortcut
 * (`keys[i]` for the i-th tab shown; `aria-hidden`, the name stays the
 * accessible name). shell.css lays it out as a column.
 */
export function TabBar({
  shell,
  onSelect,
  keys = null,
  compact: forced,
}: {
  shell: TabShell;
  onSelect: (tab: TabId) => void;
  /** Rail key hints by tab position, or null for the phone bar. */
  keys?: readonly string[] | null;
  /** Glyph-only tabs (Story 12.7); measured from the labels when absent. */
  compact?: boolean;
}) {
  const tabs = shell.tabs.value;
  const active = shell.active.value;
  const dots = shell.dots.value;
  const rail = shell.columns.value;
  const bar = useRef<HTMLElement | null>(null);
  const shown = TABS.filter((t) => tabs.includes(t.id));
  const measured = useCompact(bar, !rail && forced === undefined, `${shown.map((t) => t.id).join(',')}|${[...dots].join(',')}`);
  const compact = !rail && (forced ?? measured);
  return (
    <nav
      class="tab-bar"
      data-tab-bar=""
      data-rail={rail ? 'true' : 'false'}
      data-compact={compact ? 'true' : 'false'}
      aria-label="Tabs"
      hidden={!shell.showBar.value}
      ref={bar}
    >
      <div role="tablist" class="tab-bar-list" aria-orientation={rail ? 'vertical' : 'horizontal'}>
        {shown.map((t, i) => {
          const selected = t.id === active;
          const key = rail ? keys?.[i] : undefined;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              class="tab-bar-tab"
              data-tab={t.id}
              aria-selected={selected ? 'true' : 'false'}
              aria-controls={`tab-panel-${t.id}`}
              title={t.name}
              onClick={() => onSelect(t.id)}
            >
              {rail ? (
                <span class="tab-bar-name" data-tab-name="">{t.railLabel}</span>
              ) : compact ? (
                // Story 12.7 (UX-DR59): the glyph, and the active tab's 4-letter form; the full name is read.
                <span class="tab-bar-label tab-bar-label--glyph">
                  {(() => {
                    const G = TAB_GLYPHS[t.glyph];
                    return <G class="tab-bar-glyph" />;
                  })()}
                  {selected && (
                    <span class="tab-bar-short" aria-hidden="true">
                      {t.short}
                    </span>
                  )}
                  <span class="visually-hidden">{t.railLabel}</span>
                </span>
              ) : (
                // The phone bar's short label is decoration; the full word is read (UX-DR40).
                <span class="tab-bar-label">
                  <Abbr shown={t.label} full={t.railLabel} />
                </span>
              )}
              {dots.has(t.id) && (
                <>
                  <span class="tab-bar-dot" data-tab-dot="" aria-hidden="true">•</span>
                  <span class="visually-hidden">, something new</span>
                </>
              )}
              {key !== undefined && (
                <span class="tab-bar-key" data-tab-key="" aria-hidden="true">{keyLabel(key)}</span>
              )}
            </button>
          );
        })}
      </div>
      {!rail && (
        // The full labels, drawn hidden at the tabs' type, so the bar knows whether they fit (Story 12.7).
        <div class="tab-bar-measures" aria-hidden="true">
          {shown.map((t) => (
            <span key={t.id} class="tab-bar-measure" data-tab-measure="">
              {t.label}
              {dots.has(t.id) && <span class="tab-bar-dot">•</span>}
            </span>
          ))}
        </div>
      )}
    </nav>
  );
}

/** How a bound key reads in the rail: letters upper case, the space bar as SPACE. */
function keyLabel(key: string): string {
  return key === ' ' ? 'SPACE' : key.toUpperCase();
}
