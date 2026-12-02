import { effect, type ReadonlySignal } from '@preact/signals-core';
import type { SheetController } from './SheetController';

/**
 * Story 12.4 (UX-DR58): a peek is about something on the current tab (a tile,
 * a planet, a chamber), so switching tabs closes it; left open, it would sit
 * over the new tab's content. Modal sheets are left alone. Returns the unbind.
 */
export function bindPeekToTab(active: ReadonlySignal<string>, sheets: SheetController): () => void {
  let was = active.peek();
  return effect(() => {
    const now = active.value;
    if (now === was) return;
    was = now;
    const open = sheets.state.peek().open;
    if (open && open.priority === 'peek') sheets.close(open.id);
  });
}
