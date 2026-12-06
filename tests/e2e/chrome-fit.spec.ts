import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { TABS } from '../../src/data/content/tabs';
import { openTab } from '../audit/views';

/**
 * Story 12.7 (#643, UX-DR59): the chrome fits any text size. The tab bar is one
 * row at any width and text size: when the labels don't fit, each tab is its
 * glyph and only the active one adds its 4-letter form; every tab keeps its
 * role, name and 44 px target. A primary is full width and one line: the verb
 * is never cut, and the target shows its short form or whole words of it.
 */

async function open(page: Page, phase: AuditPhase, width: number, height: number, rootPx: number): Promise<void> {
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
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState: SEEDS[phase] }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await expect(page.locator('[data-tab-bar]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height] of [[320, 568], [360, 640], [412, 915]] as const) {
  for (const rootPx of [16, 32]) {
    test(`the tab bar is one row of 44 px tabs at ${width} px, ${rootPx === 16 ? 100 : 200} % text (Story 12.7)`, async ({ page }) => {
      await open(page, 'combat', width, height, rootPx);
      const tabs = page.locator('[data-tab-bar] [role="tab"][data-tab]');
      await expect(tabs).toHaveCount(5);
      const boxes = await tabs.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, w: r.width, h: r.height, right: r.right })));
      for (const b of boxes) {
        expect(Math.abs(b.top - boxes[0].top), 'one row').toBeLessThan(1);
        expect(b.w).toBeGreaterThanOrEqual(44);
        expect(b.h).toBeGreaterThanOrEqual(44);
        expect(b.right).toBeLessThanOrEqual(width + 0.5);
      }
      // Each tab keeps its accessible name, whatever it shows.
      for (const t of TABS) await expect(page.locator(`[data-tab="${t.id}"]`)).toHaveAccessibleName(new RegExp(`^${t.railLabel}`));
      // No label is cut: a tab's visible text is its label in full, its 4-letter form, or nothing beside its glyph.
      // At 100 % text the five labels fit from 320 px; at 200 % they give way to glyphs.
      const compact = rootPx === 32;
      await expect(page.locator('[data-tab-bar]')).toHaveAttribute('data-compact', String(compact));
      const cut = await tabs.evaluateAll((els) => els.filter((e) => [...e.querySelectorAll<HTMLElement>('span')].filter((c) => !c.closest('.visually-hidden') && c.getAttribute('aria-hidden') !== 'true' || c.classList.contains('tab-bar-short')).some((c) => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > e.getBoundingClientRect().right + 0.5)).map((e) => (e as HTMLElement).dataset.tab));
      expect(cut).toEqual([]);
      // Only the active tab shows its 4-letter form, and only in the glyph bar.
      await expect(page.locator('[data-tab][aria-selected="true"] .tab-bar-short')).toHaveCount(compact ? 1 : 0);
      await expect(page.locator('[data-tab][aria-selected="false"] .tab-bar-short')).toHaveCount(0);
    });
  }
}

/** The tabs with a primary in each seed (Colony: DIG, MOVE, BUY; Space: AUTO-DIG, START, FIGHT). */
const PRIMARIES: readonly { phase: AuditPhase; tabs: readonly (readonly [string, string?])[] }[] = [
  { phase: 'colony', tabs: [['nest'], ['wrkr'], ['build']] },
  { phase: 'space', tabs: [['nest'], ['build'], ['front', 'war']] },
];

for (const { phase, tabs } of PRIMARIES) {
  for (const [width, height] of [[320, 568], [360, 640], [412, 915]] as const) {
    for (const rootPx of [16, 32]) {
      test(`${phase}: each primary is full width and one line, its verb whole, at ${width} px, ${rootPx === 16 ? 100 : 200} % text (Story 12.7)`, async ({ page }) => {
        await open(page, phase, width, height, rootPx);
        for (const [tab, segment] of tabs) {
          await openTab(page, tab, segment);
          const btn = page.locator(`[data-primary-for="${tab}"] .swarm-btn[data-kind="primary"]`).first();
          await expect(btn, tab).toBeVisible();
          const f = await btn.evaluate((b) => {
            const zone = b.closest('[data-primary-for]')!.getBoundingClientRect();
            const line = b.querySelector('.swarm-btn__line') as HTMLElement;
            const verb = b.querySelector('.swarm-btn__verb') as HTMLElement;
            const target = b.querySelector('.swarm-btn__target') as HTMLElement | null;
            const lh = parseFloat(getComputedStyle(line).lineHeight) || parseFloat(getComputedStyle(line).fontSize) * 1.3;
            const br = b.getBoundingClientRect();
            return {
              widthShare: br.width / zone.width,
              lineH: line.getBoundingClientRect().height,
              lh,
              verbCut: verb.scrollWidth > verb.clientWidth + 1 || verb.getBoundingClientRect().right > br.right + 0.5,
              targetCut: target ? target.scrollWidth > target.clientWidth + 1 : false,
              target: target?.textContent ?? '',
            };
          });
          expect(f.widthShare, `${tab}: full width`).toBeGreaterThan(0.9);
          expect(f.lineH, `${tab}: one line`).toBeLessThan(f.lh * 1.6);
          expect(f.verbCut, `${tab}: the verb whole`).toBe(false);
          expect(f.targetCut, `${tab}: the target never clipped (${f.target})`).toBe(false);
        }
      });
    }
  }
}

for (const [phase, tab, segment] of [['combat', 'log'], ['combat', 'wrkr'], ['expansion', 'front', 'map'], ['space', 'front', 'stars']] as const) {
  test(`${phase} ${tab}${segment ? ` ${segment}` : ''}: no primary, so the primary zone takes no height and the content reaches the tab bar (Story 12.7)`, async ({ page }) => {
    await open(page, phase, 360, 640, 16);
    await openTab(page, tab, segment);
    // The tab under test has no primary in this seed (WRKR: no reallocation to suggest).
    await expect(page.locator(`[data-primary-for="${tab}"] .swarm-btn`)).toHaveCount(0);
    const zone = await page.locator('[data-primary-zone]').evaluate((z) => (z as HTMLElement).offsetHeight);
    expect(zone).toBe(0);
    // The scroll area's own room at its bottom: only the tab bar's height, no primary zone.
    // Shell.tsx writes --shell-primary-h on a ResizeObserver → requestAnimationFrame, so the
    // padding settles a frame after the zone collapses; poll until it follows the bar alone.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const scroll = document.querySelector('.shell-scroll') as HTMLElement;
            const bar = document.querySelector('[data-tab-bar]')!.getBoundingClientRect();
            return parseFloat(getComputedStyle(scroll).paddingBottom) - bar.height;
          }),
        { message: 'the bottom padding follows: the tab bar only' },
      )
      .toBeLessThan(2);
  });
}

for (const [width, height] of [[320, 568], [360, 640], [412, 915]] as const) {
  test(`below 28 columns the strip is one row: pause beside the cells, the title only for screen readers, nothing clipped, the goal line one line, at ${width} px, 200 % text (Story 12.7)`, async ({ page }) => {
    await open(page, 'combat', width, height, 32);
    expect(await page.evaluate(() => document.documentElement.dataset.grid), 'the narrow grid').toBe('narrow');
    await openTab(page, 'build');
    const f = await page.evaluate(() => {
      const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
      const pause = r('#pause-button');
      const strip = r('[data-resource-strip]');
      const title = document.querySelector('h1.game-title')!;
      const clipped = [...document.querySelectorAll<HTMLElement>('[data-shell-strip] *')]
        .filter((e) => !e.closest('.visually-hidden') && !(e instanceof SVGElement) && e.getClientRects().length > 0)
        // Hidden on purpose for screen readers only (the title, the place name).
        .filter((e) => getComputedStyle(e).clipPath === 'none')
        .filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible')
        .map((e) => e.className);
      const goal = document.querySelector<HTMLElement>('[data-goal-line] .goal-line')!;
      const lh = parseFloat(getComputedStyle(goal).lineHeight) || parseFloat(getComputedStyle(goal).fontSize) * 1.3;
      return {
        sameRow: pause.top < strip.bottom && strip.top < pause.bottom,
        pause: [pause.width, pause.height],
        titleShown: title.getBoundingClientRect().width > 2 && getComputedStyle(title).clipPath === 'none',
        titleName: title.textContent,
        clipped,
        goalLines: goal.getBoundingClientRect().height / lh,
        stripRight: strip.right,
        stripShare: strip.width / window.innerWidth,
        cellsShown: [...document.querySelectorAll('[data-strip-cell], [data-strip-more]')].every((c) => c.getBoundingClientRect().width > 20),
      };
    });
    expect(f.sameRow, 'pause and the cells on one row').toBe(true);
    expect(f.stripShare, 'the cells take most of the row').toBeGreaterThan(0.6);
    expect(f.cellsShown, 'every cell drawn').toBe(true);
    expect(f.pause[0]).toBeGreaterThanOrEqual(44);
    expect(f.pause[1]).toBeGreaterThanOrEqual(44);
    expect(f.titleShown, 'the title is hidden visually').toBe(false);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('THE SWARM');
    expect(f.clipped).toEqual([]);
    expect(f.stripRight).toBeLessThanOrEqual(width + 0.5);
    expect(f.goalLines, 'the goal line is one line').toBeLessThan(1.6);
    // The rest of the resources sit behind +N ▸, which opens the resource sheet.
    await page.locator('[data-strip-more]').click();
    await expect(page.locator('[data-resource-sheet]')).toBeVisible();
  });
}

/** The content area between the chrome bands, as a share of the viewport: from the strip (or goal line) down to the primary zone (or tab bar). */
const contentShare = (page: Page) =>
  page.evaluate(() => {
    const visible = (sel: string) => {
      const e = document.querySelector<HTMLElement>(sel);
      return e && !e.hidden && e.getBoundingClientRect().height > 0 ? e.getBoundingClientRect() : null;
    };
    const top = Math.max(visible('[data-shell-strip]')?.bottom ?? 0, visible('[data-goal-line]')?.bottom ?? 0);
    const bottom = Math.min(visible('[data-primary-zone]')?.top ?? innerHeight, visible('[data-tab-bar]')?.top ?? innerHeight);
    return (bottom - top) / innerHeight;
  });

for (const phase of ['colony', 'combat', 'expansion', 'space', 'transcendence'] as const) {
  test(`${phase} at 320×568, 200 % text: BUILD, WRKR, LOG and FRONT leave at least half the screen to the content (Story 12.7)`, async ({ page }) => {
    await open(page, phase, 320, 568, 32);
    const tabs: (readonly [string, string?])[] = [['build'], ['wrkr'], ['log']];
    if (phase !== 'colony') tabs.push(['front', 'war']);
    for (const [tab, segment] of tabs) {
      await openTab(page, tab, segment);
      expect(await contentShare(page), `${tab}`).toBeGreaterThanOrEqual(0.5);
    }
  });
}

test('a long target at 320 px, 200 % text shows its short form or whole words of it, never a cut word or an ellipsis, and its full name is read (Story 12.7)', async ({ page }) => {
  // Space's BUILD suggests VOID CRYSTAL SYNTHESIS: too long for the line.
  await open(page, 'space', 320, 568, 32);
  await openTab(page, 'build');
  const btn = page.locator('[data-primary-for="build"] .swarm-btn[data-kind="primary"]');
  const target = btn.locator('[data-target]');
  await expect(target).not.toHaveAttribute('data-target-form', 'full');
  const shown = ((await target.textContent()) ?? '').trim();
  expect(shown).not.toContain('…');
  for (const word of shown.split(' ').filter(Boolean)) expect(['VOID', 'SYNTHESIS', 'CRYSTAL']).toContain(word);
  await expect(btn).toHaveAccessibleName(/VOID CRYSTAL SYNTHESIS/);
});

test('a tab unlocking while the game runs keeps the bar one row on screen (Story 12.7)', async ({ page }) => {
  // 412 px at 150 % text: four labels fit, five may not; FRONT arrives with Combat.
  await open(page, 'colony', 412, 915, 24);
  await expect(page.locator('[data-tab]')).toHaveCount(4);
  await page.evaluate(() => (window as unknown as { __swarm: { cheats: { setPhase(p: string): void } } }).__swarm.cheats.setPhase('combat'));
  await expect(page.locator('[data-tab="front"]')).toBeVisible();
  const boxes = await page.locator('[data-tab-bar] [data-tab]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, right: r.right })));
  for (const b of boxes) {
    expect(Math.abs(b.top - boxes[0].top)).toBeLessThan(1);
    expect(b.right).toBeLessThanOrEqual(412.5);
  }
});
