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
      test.setTimeout(240_000);
      const failures: string[] = [];
      for (const view of viewsFor(phase)) {
        // A view that can't be opened fails the test with its own error (and its phase, view and setup).
        const { findings } = await test.step(`${phase} · ${view.name} · ${name}`, () => captureView(browser, phase, view, setup, SAVE_VERSION));
        for (const f of findings) failures.push(`${phase} · ${view.name} · ${name} · ${f.check} · ${f.hook} · "${f.text.slice(0, 80)}" · ${f.detail}`);
      }
      expect(failures, 'layout checks that failed (phase · view · setup · check · hook · text · detail)').toEqual([]);
    });
  }
}
