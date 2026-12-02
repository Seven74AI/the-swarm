import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { settleReveals } from './helpers/reveal';
import { openTab } from './helpers/tabs';

/**
 * Story 12.9 (#645): one visual language. Measured in a real browser: the hold
 * meter's height, WRKR's 44 px toggle, and Settings on a touch screen (no
 * shortcut rows, inverse selection, one line per option row at 360 px).
 */

async function open(page: Page, phase: AuditPhase, width: number, rootPx = 16, over: Record<string, unknown> = {}): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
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
  await page.evaluate(() => document.fonts.ready);
  await settleReveals(page);
}

async function openSettings(page: Page): Promise<void> {
  await page.locator('[data-resource-strip]').click();
  await expect(page.locator('[data-resource-sheet]')).toBeVisible();
  await page.locator('[data-resource-sheet] [data-action="settings"]').click();
  await expect(page.locator('[data-settings-sheet]')).toBeVisible();
}

test('PRESTIGE\'s hold meter is at least 12 px tall and reads HOLD · n % while held (Story 12.9)', async ({ page }) => {
  // The longest hold, so the check reads the meter and lets go well before it completes.
  await page.addInitScript(() => localStorage.setItem('the_swarm_settings', JSON.stringify({ version: 5, settings: { confirmHoldMs: 3000 } })));
  // Every prestige requirement met (prestigeBalance.unlock), so PRESTIGE can be held.
  const seed = SEEDS.space as { buildings: Record<string, unknown>; prestige?: Record<string, unknown> };
  await open(page, 'space', 360, 16, {
    buildings: { ...seed.buildings, barracks: { level: 5, count: 1 }, walls: { level: 5 }, warehouse: { level: 5 } },
    prestige: { ...seed.prestige, totalFoodProduced: 1_000_000, totalWoodProduced: 500_000, totalStoneProduced: 500_000, totalNectarProduced: 250_000 },
  });
  await openTab(page, 'log');
  const hold = page.locator('#prestige-panel [data-action="prestige"]');
  await hold.scrollIntoViewIfNeeded();
  await expect(hold).not.toHaveAttribute('aria-disabled', 'true');
  const meter = hold.locator('[data-hold-meter]');
  await expect(meter).toHaveText('');
  const bar = (await hold.locator('.swarm-confirm__bar').boundingBox())!;
  expect(bar.height).toBeGreaterThanOrEqual(12);
  expect(bar.width).toBeGreaterThan(bar.height);
  // Hold part of the way: the meter reads its progress, then let go before it completes.
  const box = (await hold.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(meter).toHaveText(/^HOLD · \d+ %$/);
  await page.mouse.up();
  await expect(meter).toHaveText('');
  // Let go early: nothing was reset.
  expect(await page.evaluate(() => (window as unknown as { __swarm: { manager: { getState(): { phase: string } } } }).__swarm.manager.getState().phase)).toBe('space');
});

test('Transcendence WRKR\'s auto-production toggle is a 44 × 44 px toggle button (Story 12.9)', async ({ page }) => {
  await open(page, 'transcendence', 360);
  await openTab(page, 'wrkr');
  const toggle = page.locator('#automation-panel .auto-toggle');
  await toggle.scrollIntoViewIfNeeded();
  await expect(toggle).toHaveAttribute('aria-pressed', /^(true|false)$/);
  const box = (await toggle.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  const before = await toggle.getAttribute('aria-pressed');
  await toggle.click();
  await expect(toggle).not.toHaveAttribute('aria-pressed', before!);
});

/** Each option row: whether its title and all its options sit on one line. */
const optionRowLines = (page: Page) =>
  page.locator('[data-settings-sheet] .settings-row:not([data-setting="keyBindings"])').evaluateAll((rows) =>
    rows
      .filter((r) => (r as HTMLElement).checkVisibility())
      .map((r) => {
        const title = r.querySelector('.settings-row__title')!.getBoundingClientRect();
        const opts = [...r.querySelectorAll('.settings-option')].map((o) => o.getBoundingClientRect());
        const top = Math.min(...opts.map((o) => o.top));
        const bottom = Math.max(...opts.map((o) => o.bottom));
        const oneRowOfOptions = opts.every((o) => Math.abs(o.top - opts[0].top) < 1);
        const titleBeside = title.top >= top - 1 && title.bottom <= bottom + 1;
        // The title itself on one line: its text's line boxes share one top.
        const range = document.createRange();
        range.selectNodeContents(r.querySelector('.settings-row__title')!);
        const titleOneLine = new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size === 1;
        return { row: (r as HTMLElement).dataset.setting, oneLine: oneRowOfOptions && titleBeside && titleOneLine };
      }),
  );

test.describe('Settings on a touch screen (Story 12.9)', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('hides the keyboard shortcut rows and keeps the stored key bindings', async ({ page }) => {
    const bindings = { primary: 'x' };
    await page.addInitScript((kb) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('the_swarm_settings', JSON.stringify({ version: 5, settings: { keyBindings: kb } }));
    }, bindings);
    await open(page, 'colony', 360);
    expect(await page.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches), 'the device has no hover and a coarse pointer').toBe(true);
    await openSettings(page);
    await expect(page.locator('[data-settings-sheet] [data-setting="sound"]')).toBeVisible();
    await expect(page.locator('[data-settings-sheet] [data-setting="keyboardShortcuts"]')).toBeHidden();
    await expect(page.locator('[data-settings-sheet] [data-setting="keyBindings"]')).toBeHidden();
    // A change elsewhere keeps the bindings the player set on a keyboard.
    await page.locator('[data-setting="sound"] [data-option="true"]').click();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('the_swarm_settings') ?? '{}').settings?.keyBindings ?? {});
    expect(stored).toMatchObject(bindings);
  });

  test('every option row is one line at 360 px, 100 % text', async ({ page }) => {
    await open(page, 'colony', 360);
    await openSettings(page);
    const rows = await optionRowLines(page);
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.filter((r) => !r.oneLine)).toEqual([]);
  });
});

test('Settings with a mouse keeps the keyboard rows; a selected option is inverse video (Story 12.9)', async ({ page }) => {
  await open(page, 'colony', 360);
  await openSettings(page);
  await expect(page.locator('[data-settings-sheet] [data-setting="keyBindings"]')).toBeVisible();
  const look = (sel: string) =>
    page.locator(sel).evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, fg: cs.color };
    });
  const on = await look('[data-setting="sound"] [aria-pressed="true"]');
  const off = await look('[data-setting="sound"] [aria-pressed="false"]');
  const accent = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--color-accent)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  // Inverse video: the selected option is filled with the accent, its text in another color.
  expect(on.bg).toBe(accent);
  expect(on.fg).not.toBe(on.bg);
  expect(off.bg).not.toBe(on.bg);
});
