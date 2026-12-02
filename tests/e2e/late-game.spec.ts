import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { settleReveals } from './helpers/reveal';
import { groupOfItem } from '../../src/data/content/buildGroups';

/**
 * Story 12.8 (#644): the late-game screens fit too. NEST in Transcendence puts
 * its panel under the goal meter, and entropy shows once.
 */

async function open(page: Page, phase: AuditPhase, width: number, height: number, rootPx: number, over: Record<string, unknown> = {}): Promise<void> {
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
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: { ...SEEDS[phase], ...over } }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await expect(page.locator('[data-scene="nest"]')).toBeVisible();
  // Positions are read after the panels' staggered reveal and the web font.
  await page.evaluate(() => document.fonts.ready);
  await settleReveals(page);
}

test('NEST in Transcendence: the Transcendence panel sits under the phase line (no goal is left), and entropy shows once (Story 12.8)', async ({ page }) => {
  await open(page, 'transcendence', 360, 640, 16);
  // Transcendence is the last phase: no next goal, so its phase line (and entropy) heads NEST.
  const above = (await page.locator('[data-tab-panel="nest"] [data-entropy-meter="nest"]').boundingBox())!;
  const panel = (await page.locator('#transcendence-panel').boundingBox())!;
  const scene = (await page.locator('[data-tab-panel="nest"] [data-scene="nest"]').boundingBox())!;
  expect(panel.y, 'under the phase line and its entropy').toBeGreaterThanOrEqual(above.y + above.height - 1);
  expect(panel.y, 'above the scene, not at the bottom of the page').toBeLessThan(scene.y);
  // One entropy reading on screen: NEST's meter, not the strip's line as well.
  const shown = await page.locator('[data-entropy-meter]').evaluateAll((els) => els.filter((e) => e.checkVisibility()).map((e) => e.getAttribute('data-entropy-meter')));
  expect(shown).toEqual(['nest']);
});

for (const phase of ['egg_laying', 'colony', 'combat', 'expansion', 'space', 'transcendence'] as const) {
  for (const rootPx of [16, 32]) {
    test(`${phase} at 320×568, ${rootPx === 16 ? 100 : 200} % text: the top of the nest scene is on the first screen (Story 12.8)`, async ({ page }) => {
      await open(page, phase, 320, 568, rootPx);
      const top = await page.evaluate(() => {
        const scene = document.querySelector('[data-tab-panel="nest"] [data-scene="nest"]')!.getBoundingClientRect();
        const zone = document.querySelector('[data-primary-zone]')!.getBoundingClientRect();
        const bar = document.querySelector<HTMLElement>('[data-tab-bar]');
        const floor = Math.min(zone.height > 0 ? zone.top : innerHeight, bar && !bar.hidden && bar.offsetHeight > 0 ? bar.getBoundingClientRect().top : innerHeight);
        return { sceneTop: scene.top, floor };
      });
      // Above the pinned bands, without scrolling: some of the scene shows on the first screen.
      expect(top.sceneTop).toBeLessThan(top.floor - 20);
    });
  }
}

test('BUILD in Space: grouped, collapsible, the suggested item\'s group open, and the choice outlives a reload (Story 12.8)', async ({ page }) => {
  await open(page, 'space', 360, 640, 16);
  await page.locator('[data-tab="build"]').click();
  const groups = page.locator('[data-tab-panel="build"] [data-build-group]');
  await expect(groups.first()).toBeVisible();
  expect(await groups.evaluateAll((els) => els.map((e) => e.getAttribute('data-build-group')))).toEqual(['rooms', 'war', 'reach', 'stars', 'research', 'conversion']);
  // The primary's item sits in an open group: BUILD's suggestion is never hidden.
  const suggested = await page.locator('[data-next-key]').first().getAttribute('data-next-key');
  expect(suggested).not.toBeNull();
  const home = groupOfItem(suggested!);
  expect(home, `${suggested} belongs to a group`).not.toBeNull();
  await expect(page.locator(`[data-build-group="${home}"]`)).toHaveAttribute('data-open', 'true');
  // The player closes WAR (or opens it): the choice is kept in the settings store and survives a reload.
  const war = page.locator('[data-build-group="war"]');
  const before = await war.getAttribute('data-open');
  await war.locator('button[aria-expanded]').click();
  const after = before === 'true' ? 'false' : 'true';
  await expect(war).toHaveAttribute('data-open', after);
  await page.reload();
  await page.locator('[data-tab="build"]').click();
  await expect(page.locator('[data-build-group="war"]')).toHaveAttribute('data-open', after);
});
