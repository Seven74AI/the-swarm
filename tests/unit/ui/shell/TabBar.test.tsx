import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/preact';
import { signal } from '@preact/signals-core';
import { TABS, type TabId } from '../../../../src/data/content/tabs';
import { TAB_GLYPHS } from '../../../../src/ui/glyphs/tabs';
import { TabBar, tabsFit } from '../../../../src/ui/shell/TabBar';
import type { TabShell } from '../../../../src/ui/shell/tabShell';
import { spoken, visibleText } from '../../helpers/a11y';

/**
 * Story 12.7 (UX-DR59): the tab bar is one row at any width and text size.
 * Each tab has a line glyph; when the labels don't fit on one row, each tab
 * shows its glyph and only the active tab adds its 4-letter form, inverse.
 * Every tab keeps `[data-tab]`, `role="tab"`, its name and its 44 px target.
 */

const ALL: TabId[] = ['nest', 'wrkr', 'build', 'front', 'log'];

function shell(active: TabId = 'build'): TabShell {
  return {
    tabs: signal(ALL),
    active: signal(active),
    dots: signal(new Set<TabId>()),
    columns: signal(false),
    showBar: signal(true),
  } as unknown as TabShell;
}

describe('the tab registry (Story 12.7)', () => {
  it('gives every tab a glyph from the line glyph set and a 4-letter form', () => {
    for (const t of TABS) {
      expect(TAB_GLYPHS[t.glyph], t.id).toBeTypeOf('function');
      expect(t.short.length, t.id).toBeLessThanOrEqual(4);
    }
    expect(TABS.map((t) => t.short)).toEqual(['NEST', 'WRKR', 'BLDG', 'FRNT', 'LOG']);
  });
});

describe('tabsFit', () => {
  it('fits when every label has room in its share of the bar, and not when one lacks it', () => {
    expect(tabsFit([40, 40, 45, 45, 30], 360)).toBe(true);
    expect(tabsFit([80, 80, 90, 90, 60], 360)).toBe(false);
    // A share is the bar's width over the tabs: one wide label is enough to not fit.
    expect(tabsFit([10, 10, 10, 10, 75], 360)).toBe(false);
  });
});

describe('TabBar (Story 12.7)', () => {
  afterEach(cleanup);

  it('compact: every tab is its glyph, and only the active tab adds its 4-letter form', () => {
    const c = render(<TabBar shell={shell('build')} onSelect={() => {}} compact />).container;
    const tabs = [...c.querySelectorAll<HTMLElement>('[data-tab]')];
    expect(tabs.map((t) => t.dataset.tab)).toEqual(ALL);
    for (const t of tabs) {
      expect(t.getAttribute('role')).toBe('tab');
      expect(t.querySelector('svg.glyph'), t.dataset.tab).not.toBeNull();
      const def = TABS.find((d) => d.id === t.dataset.tab)!;
      expect(spoken(t)).toContain(def.railLabel);
      expect(visibleText(t).trim()).toBe(t.dataset.tab === 'build' ? 'BLDG' : '');
    }
    expect(c.querySelector('[data-tab-bar]')!.getAttribute('data-compact')).toBe('true');
  });

  it('roomy: every tab keeps its label', () => {
    const c = render(<TabBar shell={shell('nest')} onSelect={() => {}} />).container;
    for (const t of c.querySelectorAll<HTMLElement>('[data-tab]')) {
      const def = TABS.find((d) => d.id === t.dataset.tab)!;
      expect(visibleText(t)).toContain(def.label);
    }
  });
});
