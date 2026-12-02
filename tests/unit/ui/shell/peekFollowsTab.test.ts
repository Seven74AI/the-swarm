/**
 * Story 12.4: a peek is about something on the current tab (a tile, a planet, a
 * chamber), so switching tabs closes it: a peek left open would sit over the
 * new tab's content. A modal sheet is left alone.
 */
import { describe, it, expect } from 'vitest';
import { signal } from '@preact/signals-core';
import { createSheetController } from '../../../../src/ui/shell/SheetController';
import { bindPeekToTab } from '../../../../src/ui/shell/peekFollowsTab';

describe('a peek follows its tab (Story 12.4)', () => {
  it('switching tabs closes an open peek', () => {
    const active = signal('front');
    const sheets = createSheetController();
    const stop = bindPeekToTab(active, sheets);
    sheets.open({ priority: 'peek', render: () => null });
    expect(sheets.state.value.open?.priority).toBe('peek');
    active.value = 'wrkr';
    expect(sheets.state.value.open).toBeNull();
    stop();
  });

  it('a modal sheet stays open across a tab switch', () => {
    const active = signal('front');
    const sheets = createSheetController();
    const stop = bindPeekToTab(active, sheets);
    sheets.open({ priority: 'modal', render: () => null });
    active.value = 'wrkr';
    expect(sheets.state.value.open?.priority).toBe('modal');
    stop();
  });

  it('a peek opened after the switch stays', () => {
    const active = signal('front');
    const sheets = createSheetController();
    const stop = bindPeekToTab(active, sheets);
    active.value = 'wrkr';
    sheets.open({ priority: 'peek', render: () => null });
    expect(sheets.state.value.open?.priority).toBe('peek');
    stop();
  });

  it('a FRONT segment change (MAP → WAR) closes a peek too', () => {
    const active = signal('front');
    const segment = signal<string | null>('map');
    const sheets = createSheetController();
    const stop = bindPeekToTab(active, sheets, segment);
    sheets.open({ priority: 'peek', render: () => null });
    segment.value = 'war';
    expect(sheets.state.value.open).toBeNull();
    stop();
  });
});
