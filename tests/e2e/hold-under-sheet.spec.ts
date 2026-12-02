import { test, expect, type Page } from '@playwright/test';
import { settleReveals } from './helpers/reveal';
import { HOLD_DELAY_MS, REPEAT_INTERVAL_MS } from '../../src/ui/primitives/holdRepeat';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';

/**
 * A held DIG stops when the finger lifts, even when the room-opened choice
 * slid up over DIG mid-hold and took the release. A held button used to end
 * its hold only on events at itself: on a phone, a sheet appearing under a
 * still finger sends the button no pointer-leave, so the release landed on the
 * sheet, DIG kept digging, and went on after a pick.
 *
 * The touch is sent as the phone sends it (pointer-down on DIG, pointer-up on
 * whatever covers DIG then, nothing in between): desktop Chromium adds a
 * pointer-leave of its own that hides the bug. Seeded as in
 * `nest-room-jobs.spec.ts`: Colony, the current room's dig points already in,
 * so the hold's first press opens it.
 */
const COLONY = {
  phase: 'colony',
  resources: { eggs: 4, larvae: 2, workers: 30, food: 5_000, nestCapacity: 40, wood: 100, stone: 0, nectar: 0 },
  eggPipeline: { count: 4, progress: 0 },
  larvaPipeline: { count: 2, progress: 0 },
  // Nobody on DIG, so only presses move the next room.
  workersAssigned: { gather: 20, forage: 0, tend: 0, dig: 0, guard: 1, researchers: 0 },
  dig: { roomsDug: 3, progress: 999_999, carry: 0, roomsByHand: 3, auto: false },
  roomJobs: { jobs: { gallery: 0 }, fresh: 0 },
};

// A phone: the touch is sent as a phone sends it.
test.use({ hasTouch: true, isMobile: true });

async function seed(page: Page): Promise<void> {
  await page.setViewportSize({ width: 360, height: 640 });
  // Deterministic time: the hold repeats only when the test moves the clock.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  await page.addInitScript(
    ([save, hintKey]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('the_swarm_onboarding', 'done');
      // A mobile browser would open the one-time home-screen hint over DIG.
      localStorage.setItem(hintKey, 'seen');
      localStorage.setItem('the_swarm_save', save);
    },
    [JSON.stringify({ version: 38, timestamp: Date.now(), playTimeMs: 0, gameState: COLONY }), HOME_HINT_KEY] as const,
  );
  await page.goto('/');
  await expect(page.locator('[data-tab-panel="nest"]')).toBeVisible();
  await settleReveals(page);
}

/** A touch pointer event at (x, y), on whatever element is there now. */
async function touchAt(page: Page, type: 'pointerdown' | 'pointerup', x: number, y: number): Promise<string> {
  return page.evaluate(
    ([t, px, py]) => {
      const el = document.elementFromPoint(px, py)!;
      el.dispatchEvent(new PointerEvent(t, { pointerId: 41, pointerType: 'touch', isPrimary: true, button: 0, clientX: px, clientY: py, bubbles: true, composed: true }));
      return el.closest('[data-room-job-choice]') ? 'choice' : el.closest('[data-action="dig"]') ? 'dig' : el.tagName;
    },
    [type, x, y] as const,
  );
}

test('a held DIG stops when released over the room choice that opened mid-hold, and stays stopped after a pick', async ({ page }) => {
  await seed(page);
  const dig = page.locator('[data-nest-primary="dig"] button');
  const choice = page.locator('[data-room-job-choice]');
  const digsLeft = page.locator('[data-next-room-digs]');
  const box = (await dig.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  expect(await touchAt(page, 'pointerdown', x, y)).toBe('dig');
  await page.clock.runFor(HOLD_DELAY_MS + REPEAT_INTERVAL_MS);
  await expect(choice).toBeVisible();
  // The finger lifts on the choice, not on DIG: the release reaches another element, as when a sheet
  // slides under a still finger. (Since Story 12.4 a peek sits above the primary zone, so the choice no
  // longer covers DIG; what matters here is that a release elsewhere still ends the hold.)
  await choice.evaluate((el, [px, py]) => {
    el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 41, pointerType: 'touch', isPrimary: true, button: 0, clientX: px, clientY: py, bubbles: true, composed: true }));
  }, [x, y] as const);
  await expect(dig).not.toHaveAttribute('data-pressed', 'true');

  // Let the readout catch up with the presses made before the release, then read it.
  await page.clock.runFor(REPEAT_INTERVAL_MS * 2);
  const settled = (await digsLeft.textContent()) ?? '';
  await page.clock.runFor(REPEAT_INTERVAL_MS * 10);
  await expect(digsLeft).toHaveText(settled);

  await page.locator('[data-room-job-pick="gallery"]').tap();
  await expect(choice).toHaveCount(0);
  await page.clock.runFor(REPEAT_INTERVAL_MS * 10);
  await expect(digsLeft).toHaveText(settled);
});
