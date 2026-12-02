import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { CONTROL_ROW_SELECTORS, checkSheetButtons, measureLayout } from '../layout/checks';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { openTab, viewsFor, type View } from '../audit/views';

/**
 * Story 12.4 (#640, UX-DR58): every seedable sheet shows its actions. At 320, 360
 * and 412 px, at 100 % and 200 % text: each of a sheet's buttons is in the
 * viewport or brought into it by scrolling the sheet's own content (never the
 * page, never the footer); a peek sits above the primary zone and the tab bar;
 * DIG stays tappable under the room choice; a timed decision's choices are in
 * view from the moment it opens; the nest close-up keeps every part tab on
 * screen in whole words (at most two rows at 100 % text) and CLOSE in view. The views are the audit's (`tests/audit/views.ts`).
 */
const SHEETS = new Set(['brood-peek', 'room-choice', 'room-jobs-sheet', 'decision', 'intruder-part', 'nest-closeup', 'battle-summary', 'tile-peek', 'planet-peek', 'resource-sheet', 'settings']);
const SETUPS = [
  [320, 568],
  [360, 640],
  [412, 915],
] as const;

async function open(page: Page, phase: AuditPhase, view: View, width: number, height: number, rootPx: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  await page.addInitScript(
    ([save, hintKey, px]: [string, string, number]) => {
      localStorage.setItem('the_swarm_save', save);
      localStorage.setItem('the_swarm_onboarding', 'done');
      localStorage.setItem(hintKey, 'seen');
      const apply = () => document.documentElement?.style.setProperty('font-size', `${px}px`);
      apply();
      document.addEventListener('readystatechange', apply);
    },
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: view.seed ?? SEEDS[phase] }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await page.clock.runFor(500);
  await expect(page.locator('[data-shell]')).toBeVisible();
  if (view.tab) await openTab(page, view.tab, view.segment);
  if (view.act) await view.act(page);
  if (view.wait) await expect(page.locator(view.wait).first()).toBeVisible();
  await page.clock.runFor(400);
  // The sheet's rise is a CSS animation on real time.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
}

/** Facts about the open sheet: peek clear of the bands, DIG tappable, close-up tabs and CLOSE. */
const facts = (page: Page) =>
  page.evaluate(() => {
    const peek = document.querySelector('[data-sheet="peek"]');
    const zone = document.querySelector('[data-primary-zone]');
    const tabBar = document.querySelector('[data-tab-bar]');
    const top = (el: Element | null) => (el && el.getBoundingClientRect().height > 0 ? el.getBoundingClientRect().top : Infinity);
    const bandTop = Math.min(top(zone), top(tabBar));
    const dig = document.querySelector('[data-nest-primary="dig"] button');
    let digTappable: boolean | null = null;
    if (dig) {
      const r = dig.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      digTappable = !!hit && dig.contains(hit);
    }
    const tabEls = [...document.querySelectorAll('[data-nest-closeup] .nest-closeup__part')];
    const tabs = tabEls.map((t) => t.getBoundingClientRect().top);
    const tabsOnScreen = tabEls.every((t) => {
      const r = t.getBoundingClientRect();
      return r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5;
    });
    const close = document.querySelector('[data-nest-closeup] [data-closeup-close]');
    const closeRect = close?.getBoundingClientRect();
    return {
      peekBottom: peek ? peek.getBoundingClientRect().bottom : null,
      bandTop: Number.isFinite(bandTop) ? bandTop : null,
      digTappable,
      closeupTabRows: new Set(tabs.map((t) => Math.round(t))).size,
      tabsOnScreen,
      closeInView: closeRect ? closeRect.top >= 0 && closeRect.bottom <= innerHeight + 0.5 : null,
    };
  });

const PHASES: AuditPhase[] = ['egg_laying', 'colony', 'combat', 'expansion', 'space'];
for (const phase of PHASES) {
  for (const view of viewsFor(phase).filter((v) => SHEETS.has(v.name))) {
    for (const [width, height] of SETUPS) {
      for (const rootPx of [16, 32]) {
        test(`${phase} ${view.name} shows its actions at ${width} px, ${rootPx === 16 ? 100 : 200} % text (Story 12.4)`, async ({ page }) => {
          await open(page, phase, view, width, height, rootPx);
          const m = await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] });
          expect(checkSheetButtons(m).map((f) => `${f.hook} "${f.text}"`), 'every sheet button in view or reachable in its content').toEqual([]);
          const f = await facts(page);
          if (f.peekBottom !== null && f.bandTop !== null) expect(f.peekBottom, 'a peek sits above the primary zone and tab bar').toBeLessThanOrEqual(f.bandTop + 1);
          if (view.name === 'room-choice') expect(f.digTappable, 'DIG stays tappable under the room choice').toBe(true);
          if (view.name === 'nest-closeup') {
            expect(f.tabsOnScreen, 'every close-up part tab is on screen').toBe(true);
            if (rootPx === 16) expect(f.closeupTabRows, 'the close-up part tabs take at most two rows').toBeLessThanOrEqual(2);
            expect(f.closeInView, 'CLOSE in view').toBe(true);
          }
        });
      }
    }
  }
}
