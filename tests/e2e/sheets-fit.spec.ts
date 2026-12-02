import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { CONTROL_ROW_SELECTORS, checkSheetButtons, measureLayout } from '../layout/checks';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { openTab, viewsFor, type View } from '../audit/views';
import { ROOM_JOBS } from '../../src/data/content/roomJobs';

/**
 * Story 12.4 (#640, UX-DR58): every seedable sheet shows its actions. At 320, 360
 * and 412 px, at 100 % and 200 % text: each of a sheet's buttons is in the
 * viewport or brought into it by scrolling the sheet's own content (never the
 * page, never the footer); a peek sits above the primary zone and the tab bar;
 * DIG stays tappable under the room choice; a timed decision's choices are in
 * view from the moment it opens; the nest close-up keeps every part tab on
 * screen in whole words (at most two rows at 100 % text) and CLOSE in view. The views are the audit's (`tests/audit/views.ts`).
 */
/** The peeks among them: each must sit above the primary zone and tab bar. */
const PEEKS = new Set(['brood-peek', 'room-choice', 'room-jobs-sheet', 'tile-peek', 'planet-peek']);
/** What each peek was opened from: it must stay visible above the peek. */
const TAPPED: Record<string, string> = {
  'brood-peek': '[data-scene="nest"] [data-chamber="brood"]',
  'tile-peek': '[data-tile][data-x="1"][data-y="0"]',
  'planet-peek': '[data-planet="MARS"]',
};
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

/** Facts about the open sheet: peek clear of the bands, DIG and the tab bar tappable, the tapped thing visible, footer size, close-up tabs and CLOSE. */
const facts = (page: Page, tappedSelector: string | null) =>
  page.evaluate((tapped) => {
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
    const tab = [...document.querySelectorAll<HTMLElement>('[data-tab]')].find((t) => t.getBoundingClientRect().height > 0) ?? null;
    let tabTappable: boolean | null = null;
    if (tab) {
      const r = tab.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      tabTappable = !!hit && tab.contains(hit);
    }
    const target = tapped ? document.querySelector(tapped) : null;
    const sheet = document.querySelector('[data-sheet]');
    const footer = sheet?.querySelector('[data-sheet-actions]') ?? null;
    const footerButtons = footer ? [...footer.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top)) : [];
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
      tabTappable,
      targetBottom: target ? target.getBoundingClientRect().bottom : null,
      peekTop: peek ? peek.getBoundingClientRect().top : null,
      footerHeight: footer ? footer.getBoundingClientRect().height : null,
      undismissible: sheet?.getAttribute('data-dismissible') === 'false',
      footerRows: new Set(footerButtons).size,
      hints: document.querySelectorAll('[data-room-job-hint]').length,
      vh: innerHeight,
      closeInView: closeRect ? closeRect.top >= 0 && closeRect.bottom <= innerHeight + 0.5 : null,
    };
  }, tappedSelector);

const PHASES: AuditPhase[] = ['egg_laying', 'colony', 'combat', 'expansion', 'space'];
for (const phase of PHASES) {
  for (const view of viewsFor(phase).filter((v) => SHEETS.has(v.name))) {
    for (const [width, height] of SETUPS) {
      for (const rootPx of [16, 32]) {
        test(`${phase} ${view.name} shows its actions at ${width} px, ${rootPx === 16 ? 100 : 200} % text (Story 12.4)`, async ({ page }) => {
          await open(page, phase, view, width, height, rootPx);
          const m = await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] });
          expect(checkSheetButtons(m).map((f) => `${f.hook} "${f.text}"`), 'every sheet button in view or reachable in its content').toEqual([]);
          // The sheet clips nothing: what doesn't fit scrolls in its body (positioned labels included), or the sheet scrolls.
          const spill = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-sheet]')].map((s) => (['auto', 'scroll'].includes(getComputedStyle(s).overflowY) ? 0 : s.scrollHeight - s.clientHeight)));
          for (const px of spill) expect(px, 'the sheet itself clips nothing').toBeLessThanOrEqual(2);
          const f = await facts(page, TAPPED[view.name] ?? null);
          if (PEEKS.has(view.name)) {
            expect(f.peekBottom, 'the peek is open').not.toBeNull();
            expect(f.bandTop, 'the bands are measured').not.toBeNull();
            expect(f.peekBottom!, 'a peek sits above the primary zone and tab bar').toBeLessThanOrEqual(f.bandTop! + 1);
            if (phase !== 'egg_laying') expect(f.tabTappable, 'the tab bar stays tappable under a peek').toBe(true);
          }
          if (TAPPED[view.name]) expect(f.targetBottom!, 'what was tapped stays visible above its peek').toBeLessThanOrEqual(f.peekTop! + 1);
          if (f.footerHeight !== null && !f.undismissible) expect(f.footerHeight, 'a footer takes at most a third of the screen').toBeLessThanOrEqual(f.vh / 3 + 1);
          if (view.name === 'room-choice') {
            expect(f.hints, 'every pick’s hint is listed').toBe(ROOM_JOBS.length + 1);
            expect(f.footerRows, 'the picks and CLOSE take at most 3 rows').toBeLessThanOrEqual(3);
          }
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

test('a far tile and the last planet stay above their peeks (Story 12.4)', async ({ page }) => {
  for (const [phase, view, selector] of [
    ['expansion', { name: 'far-tile', tab: 'front', segment: 'map' } as View, '[data-map-view] [data-tile]'],
    ['space', { name: 'last-planet', tab: 'front', segment: 'stars' } as View, '[data-planet]:last-of-type'],
  ] as const) {
    await open(page, phase, view, 320, 568, 32);
    const target = page.locator(selector).last();
    await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await target.click();
    await expect(page.locator('[data-sheet="peek"]')).toBeVisible();
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity));
    await page.clock.runFor(200); // the clock is paused: rAF (followPeek) runs only as it moves
    const gap = await page.evaluate((sel) => {
      const t = [...document.querySelectorAll(sel)].at(-1)!.getBoundingClientRect();
      const p = document.querySelector('[data-sheet="peek"]')!.getBoundingClientRect();
      return p.top - t.bottom;
    }, selector);
    expect(gap, `${view.name} stays above its peek`).toBeGreaterThanOrEqual(0);
    await page.goto('about:blank');
  }
});

test('a footer primary keeps its "> " (Story 12.4)', async ({ page }) => {
  // On the button harness: a sheet footer's primary, whose label may wrap there.
  await page.goto('/the-swarm/tests/e2e/harness/button.html');
  const btn = page.locator('[data-action="footer-primary"]');
  await expect(btn).toBeVisible();
  expect(await btn.evaluate((el) => (el as HTMLElement).innerText.trimStart().startsWith('> '))).toBe(true);
});

test('in landscape a peek sits on the tab bar and never runs off the top (Story 12.4)', async ({ page }) => {
  const view = viewsFor('expansion').find((v) => v.name === 'tile-peek')!;
  await open(page, 'expansion', view, 740, 360, 16);
  const box = await page.locator('[data-sheet="peek"]').boundingBox();
  expect(box!.y, 'the peek header is on screen').toBeGreaterThanOrEqual(0);
  const bar = await page.locator('[data-tab-bar]').boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y + 1);
});
