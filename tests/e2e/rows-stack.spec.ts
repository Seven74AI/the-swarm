import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { SEEDS } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { openTab } from './helpers/tabs';

/**
 * Story 12.2 (#638): a row's controls stack under its info when they don't fit
 * beside it. On WRKR at 320 and 360 px with 200 % text, in Colony, Combat and
 * Transcendence: no role name or value has a word broken across lines, the
 * `[−]` / `[+]` stay at least 44 × 44 px, the role bar never runs under a
 * control, and the value column lines up across rows. (The audit saw role names
 * one letter per line: `G/A/T/H/E/R`.)
 */
async function seed(page: Page, phase: keyof typeof SEEDS, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.addInitScript(
    ([save, hintKey]: [string, string]) => {
      localStorage.setItem('the_swarm_save', save);
      localStorage.setItem('the_swarm_onboarding', 'done');
      localStorage.setItem(hintKey, 'seen');
      const apply = () => document.documentElement?.style.setProperty('font-size', '32px');
      apply();
      document.addEventListener('readystatechange', apply);
    },
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: SEEDS[phase] }), HOME_HINT_KEY] as [string, string],
  );
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
  await openTab(page, 'wrkr');
  await expect(page.locator('[data-role]').first()).toBeVisible();
}

interface RowFacts {
  role: string;
  brokenWords: string[];
  smallButtons: string[];
  barUnderControl: boolean;
  valueCenter: number;
}

/** Each role row's facts, measured in the page (words broken across line boxes, button sizes, overlaps). */
const rowFacts = (page: Page): Promise<RowFacts[]> =>
  page.evaluate(() => {
    const broken = (el: Element | null): string[] => {
      if (!el) return [];
      const out: string[] = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const re = /\S{2,}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(n.nodeValue ?? ''))) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          const tops: number[] = [];
          for (const b of r.getClientRects()) if (b.width > 0.5 && !tops.some((t) => Math.abs(t - b.top) < b.height / 2)) tops.push(b.top);
          if (tops.length > 1) out.push(m[0]);
        }
      }
      return out;
    };
    const overlaps = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    return [...document.querySelectorAll('li[data-role]')].map((row) => {
      const buttons = [...row.querySelectorAll('[data-role-stepper] button')];
      const bar = row.querySelector('[data-role-bar]')!.getBoundingClientRect();
      const value = row.querySelector('.role-count')!.getBoundingClientRect();
      return {
        role: row.getAttribute('data-role')!,
        brokenWords: [...broken(row.querySelector('.wrkr-role__label')), ...broken(row.querySelector('.role-count'))],
        smallButtons: buttons.filter((b) => b.getBoundingClientRect().width < 43.5 || b.getBoundingClientRect().height < 43.5).map((b) => b.getAttribute('aria-label') ?? ''),
        barUnderControl: buttons.some((b) => overlaps(b.getBoundingClientRect(), bar)),
        valueCenter: (value.left + value.right) / 2,
      };
    });
  });

for (const phase of ['colony', 'combat', 'transcendence'] as const) {
  for (const [width, height] of [
    [320, 568],
    [360, 640],
  ] as const) {
    test(`WRKR role rows stack at ${width} px with 200 % text, in ${phase} (Story 12.2)`, async ({ page }) => {
      await seed(page, phase, width, height);
      const rows = await rowFacts(page);
      expect(rows.length).toBeGreaterThan(1);
      for (const r of rows) {
        expect(r.brokenWords, `${r.role}: no word of its name or value broken across lines`).toEqual([]);
        expect(r.smallButtons, `${r.role}: [−] and [+] at least 44 × 44 px`).toEqual([]);
        expect(r.barUnderControl, `${r.role}: the role bar never runs under a control`).toBe(false);
      }
      const centers = rows.map((r) => r.valueCenter);
      expect(Math.max(...centers) - Math.min(...centers), 'the value column lines up across rows').toBeLessThanOrEqual(1);
    });
  }
}
