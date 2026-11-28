import { test, expect, type Page } from '@playwright/test';
import { settleReveals } from './helpers/reveal';

/**
 * Story 9.27 (FR71, UX-DR52): the nest close-up fits a phone. At 360×512 and
 * at the 320 px reflow floor nothing scrolls sideways and the facts panel
 * never covers CLOSE.
 */
async function seed(page: Page): Promise<void> {
  const gameState = {
    phase: 'colony',
    resources: { eggs: 3, larvae: 4, workers: 12, food: 500, nestCapacity: 1000, wood: 0, stone: 5000, nectar: 0 },
    eggPipeline: { count: 3, progress: 0 },
    larvaPipeline: { count: 4, progress: 0 },
    workersAssigned: { gather: 6, tend: 0, dig: 2, guard: 1, researchers: 0 },
    dig: { roomsDug: 6, progress: 0, carry: 0, roomsByHand: 6, auto: false },
  };
  await page.addInitScript((save: string) => {
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'complete');
  }, JSON.stringify({ version: 16, timestamp: Date.now(), playTimeMs: 0, gameState }));
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
}

for (const size of [
  { width: 360, height: 512 },
  { width: 320, height: 568 },
]) {
  test(`the nest close-up at ${size.width}×${size.height}: no sideways scroll, CLOSE never covered`, async ({ page }) => {
    await page.setViewportSize(size);
    await seed(page);
    await settleReveals(page);
    await page.locator('[data-action="view-nest"]').click();
    const closeUp = page.locator('[data-nest-closeup]');
    await expect(closeUp).toBeVisible();
    for (const part of ['queen', 'brood', 'workers', 'rooms', 'finds']) {
      await closeUp.locator(`button[data-closeup-part="${part}"]`).click();
      await expect(closeUp.locator(`[data-closeup-panel="${part}"]`)).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, part).toBeLessThanOrEqual(0);
      const panel = await closeUp.locator('[data-closeup-panel]').boundingBox();
      const close = await closeUp.locator('[data-closeup-close]').boundingBox();
      expect(panel && close && panel.y + panel.height <= close.y + 0.5, part).toBe(true);
      expect(close!.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press('Escape');
    await expect(closeUp).toHaveCount(0);
  });
}
