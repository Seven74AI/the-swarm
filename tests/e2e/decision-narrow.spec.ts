import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { VARIANTS } from '../audit/seeds';
import { saveVersion } from '../audit/layout';

/**
 * Story 12.10: a decision on the narrow grid lists its choices' effects in its
 * content and its footer buttons show names only; on a roomy grid the buttons
 * carry their cost lines and the list is not shown. Either way each cost is read
 * once on screen.
 */
async function openDecision(page: Page, width: number, height: number, rootPx: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    ([save, hintKey, px]: [string, string, number]) => {
      localStorage.setItem('the_swarm_save', save);
      localStorage.setItem('the_swarm_onboarding', 'done');
      localStorage.setItem(hintKey, 'seen');
      const apply = () => document.documentElement?.style.setProperty('font-size', `${px}px`);
      apply();
      document.addEventListener('readystatechange', apply);
    },
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: VARIANTS.colony_decision }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await expect(page.locator('#decision-popup')).toBeVisible();
}

test('on the narrow grid (320 px, 200 % text) the effects are listed and the buttons show names only (Story 12.10)', async ({ page }) => {
  await openDecision(page, 320, 568, 32);
  await expect(page.locator('html')).toHaveAttribute('data-grid', 'narrow');
  const popup = page.locator('#decision-popup');
  await expect(popup.locator('[data-decision-choices]')).toBeVisible();
  await expect(popup.locator('[data-decision-choices] li[data-choice-effect]')).toHaveCount(2);
  for (const cost of await popup.locator('[data-sheet-actions] button[data-choice] [data-cost]').all()) await expect(cost).toBeHidden();
  // Every choice is in view while the timer runs.
  for (const b of await popup.locator('[data-sheet-actions] button[data-choice]').all()) await expect(b).toBeInViewport();
});

test('on a roomy grid (360 px, 100 % text) the buttons carry their costs and the list is not shown (Story 12.10)', async ({ page }) => {
  await openDecision(page, 360, 640, 16);
  await expect(page.locator('html')).not.toHaveAttribute('data-grid', 'narrow');
  const popup = page.locator('#decision-popup');
  await expect(popup.locator('[data-decision-choices]')).toBeHidden();
  for (const cost of await popup.locator('[data-sheet-actions] button[data-choice] [data-cost]').all()) await expect(cost).toBeVisible();
});
