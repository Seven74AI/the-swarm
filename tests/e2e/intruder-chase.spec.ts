import { test, expect, type Page } from '@playwright/test';
import { intruderBalance } from '../../src/data/balance/intruders';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';

/**
 * Story 11.5 (#436): on a 360×640 phone, tapping the intruder in the nest
 * chases it; the tap that ends its stay drives it out and the log says so,
 * with its reward. No balance numbers: the stay is seeded as a share of one
 * chase cut, read from the balance.
 */

const COLONY = {
  phase: 'colony',
  resources: { eggs: 0, larvae: 0, workers: 8, food: 500, nestCapacity: 1000, wood: 0, stone: 0, nectar: 0 },
  eggPipeline: { count: 0, progress: 0 },
  larvaPipeline: { count: 0, progress: 0 },
  workersAssigned: { gather: 3, tend: 0, dig: 0, guard: 0, researchers: 0 },
  // Less than two cuts of stay left: two taps drive it out.
  intruder: { kind: 'beetle', msLeft: Math.floor(intruderBalance.chaseCutMs * 1.5), carry: 0, taken: 0 },
};

async function seed(page: Page): Promise<void> {
  await page.setViewportSize({ width: 360, height: 640 });
  // Deterministic time: the chase cooldown runs only when the test moves the clock.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  await page.addInitScript((save: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'complete');
  }, JSON.stringify({ version: 59, timestamp: Date.now(), playTimeMs: 0, gameState: COLONY }));
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
  await settleReveals(page);
}

test('tapping the intruder chases it out, and the log names the reward (Story 11.5)', async ({ page }) => {
  await seed(page);
  const intruder = page.locator('button[data-intruder="beetle"][data-intruder-chase]');
  await expect(intruder).toBeVisible();
  // The first tap hurries it; after the cooldown, the second drives it out.
  await intruder.click();
  await expect(intruder).toBeVisible();
  await page.clock.runFor(intruderBalance.chaseCooldownMs + 100);
  await intruder.click();
  await expect(intruder).toHaveCount(0);
  await openTab(page, 'log');
  await expect(page.locator('[data-log-line]').filter({ hasText: /IS CHASED OUT\.( IT ATE \d+ FOOD\.)? \+\d+ FOOD\./ })).toHaveCount(1);
});
