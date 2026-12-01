import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { SEEDS } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { openTab } from './helpers/tabs';

/**
 * Story 12.3 (#639, #489): a disabled control in a row shows only its face, and
 * the row says why on one line, in whole words. WRKR in Colony with a full nest
 * and every worker assigned (#489's state), at 320, 360 and 412 px, at 100 % and
 * 200 % text: no word of any reason line is broken across lines, and no reason
 * shows inside a row's disabled control. A tap on a disabled control says its
 * reason in the live region.
 */
async function seed(page: Page, width: number, height: number, rootPx: number): Promise<void> {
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
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: SEEDS.colony }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
  await openTab(page, 'wrkr');
  await expect(page.locator('li[data-role] [data-reason]').first()).toBeVisible();
}

/** Words of the reason lines broken across line boxes, and reasons drawn inside a row's disabled control. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const broken: string[] = [];
    for (const line of document.querySelectorAll('li[data-role] [data-reason]')) {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const re = /\S{2,}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(n.nodeValue ?? ''))) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const tops: number[] = [];
          for (const b of r.getClientRects()) if (b.width > 0.5 && !tops.some((t) => Math.abs(t - b.top) < b.height / 2)) tops.push(b.top);
          if (tops.length > 1) broken.push(m[0]);
        }
      }
    }
    const drawnInside = [...document.querySelectorAll('li[data-role] [data-row-controls] [aria-disabled="true"] [data-cost]')]
      .filter((el) => el.getBoundingClientRect().width > 1)
      .map((el) => el.textContent);
    return { broken, drawnInside };
  });

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [412, 915],
] as const) {
  for (const rootPx of [16, 32]) {
    test(`WRKR reasons read in whole words at ${width} px, ${rootPx === 16 ? 100 : 200} % text (Story 12.3, #489)`, async ({ page }) => {
      await seed(page, width, height, rootPx);
      const p = await problems(page);
      expect(p.broken, 'no word of a reason line broken across lines').toEqual([]);
      expect(p.drawnInside, 'no reason drawn inside a row’s disabled control').toEqual([]);
    });
  }
}

test('a tap on a disabled [+] says its reason, and its row’s line shows it (Story 12.3)', async ({ page }) => {
  await seed(page, 360, 640, 16);
  const row = page.locator('li[data-role="gather"]');
  const plus = row.locator('[data-step="add"]');
  await expect(plus).toHaveAttribute('aria-disabled', 'true');
  // Not drawn inside the button, but still what a screen reader hears with it.
  await expect(plus).toHaveAccessibleDescription(/no free workers/);
  // Centre the row, clear of the fixed primary zone and tab bar.
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  // Playwright won't click an aria-disabled control by itself; tapping one is what is tested here.
  await plus.click({ force: true });
  await expect(page.locator('[data-announcer]')).toContainText('no free workers');
  await expect(row.locator('[data-reason]')).toHaveText('no free workers');
});
