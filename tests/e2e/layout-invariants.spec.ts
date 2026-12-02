import { test, expect } from '@playwright/test';
import { captureView } from '../layout/capture';
import { saveVersion } from '../audit/layout';
import { PHASES } from '../audit/seeds';
import { viewsFor } from '../audit/views';

/**
 * Story 12.10 (#646): the layout invariants guard CI. The audit's checks
 * (`tests/layout/checks.ts`, Story 12.1) run on every phase, every tab, FRONT
 * view and seedable sheet (Epic 12's list, `tests/audit/views.ts`), at the three
 * setups below, checks only (no screenshots). Every check passes on every
 * capture, with no allow-list.
 *
 * One test per phase × setup, so `--shard` splits it. A touch device, as the
 * audit: `hasTouch` and `isMobile` here, while each capture opens its own touch
 * context at its setup's size. Not in the `mobile` project's `testMatch`, so it
 * runs once (in `chromium`).
 */
test.use({ hasTouch: true, isMobile: true });

const SETUPS = [
  { width: 320, height: 568, scale: 200 },
  { width: 360, height: 640, scale: 100 },
  { width: 412, height: 915, scale: 100 },
] as const;

const SAVE_VERSION = saveVersion();

for (const phase of PHASES) {
  for (const setup of SETUPS) {
    const name = `${setup.width}×${setup.height} @${setup.scale} %`;
    test(`${phase} at ${name}: every layout check passes on every view (Story 12.10)`, async ({ browser }) => {
      test.setTimeout(420_000);
      const failures: string[] = [];
      for (const view of viewsFor(phase)) {
        const where = `${phase} · ${view.name} · ${name}`;
        // A view that can't be opened, or didn't settle before it was measured, is a failure too;
        // the phase's other views are still checked.
        try {
          const { findings, notes } = await test.step(where, () => captureView(browser, phase, view, setup, SAVE_VERSION));
          for (const n of notes) failures.push(`${where} · ${n}`);
          for (const f of findings) failures.push(`${where} · ${f.check} · ${f.hook} · "${f.text.slice(0, 80)}" · ${f.detail}`);
        } catch (e) {
          failures.push(`${where} · could not be opened: ${String(e).split('\n')[0]}`);
        }
      }
      expect(failures, 'layout checks that failed (phase · view · setup · check · hook · text · detail)').toEqual([]);
    });
  }
}
