import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createInitialState } from '../../src/state/GameState';
import { SPACE_TO_TRANSCENDENCE } from '../../src/phases/transitions';
import { tapContinue } from './helpers/phase';

/**
 * Story 7.8 (FR51, UX-DR46): reaching Transcendence plays its own ending. The
 * seed meets Space's goal; `> TRANSCEND` commits it. The ending holds every
 * sheet, passes axe and reads no typed decoration, can be skipped after its
 * first line, never records a victory, and closes onto LOG → LEGACY with
 * prestige offered; a prestige from there opens the new run on
 * `A QUEEN, AGAIN.` with no cinematic.
 */

const DECORATION = /[·█░▸▼▲→─-╿]|\[ | \]|"> /;

function save(): string {
  const base = createInitialState();
  const goal = Object.fromEntries(SPACE_TO_TRANSCENDENCE.conditions.map((c) => [c.id, c.target(base)]));
  const gameState = {
    ...base,
    phase: 'space',
    victoryAchieved: true,
    lifetime: { ...base.lifetime, endingSeen: true },
    resources: { ...base.resources, workers: 200, food: 50_000, nestCapacity: 1_000, wood: 5_000, stone: 5_000, nectar: 1_000, ...goal },
  };
  return JSON.stringify({ version: 56, timestamp: Date.now(), playTimeMs: 0, gameState });
}

type Swarm = {
  manager: { getState(): { phase: string; victoryAchieved: boolean; prestige: { count: number } } };
  actions: { prestige(): { ok: boolean } };
};
const state = (page: Page) => page.evaluate(() => (window as unknown as { __swarm: Swarm }).__swarm.manager.getState());

async function boot(page: Page): Promise<void> {
  await page.addInitScript((s: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', s);
    localStorage.setItem('the_swarm_onboarding', 'done');
  }, save());
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
}

test.describe('the Transcendence ending (Story 7.8)', () => {
  test('> TRANSCEND plays the ending over everything, accessibly, then LEGACY opens with prestige offered', async ({ page }) => {
    await boot(page);
    await expect(page.locator('[data-action="continue"]')).toContainText('TRANSCEND');
    await tapContinue(page);
    const ending = page.locator('[data-overlay="transcendence"]');
    await expect(ending).toBeVisible({ timeout: 15_000 });
    expect((await state(page)).phase).toBe('transcendence');
    // It never replays the Expansion victory, and writes none.
    await expect(page.locator('[data-overlay="ending"]')).toHaveCount(0);
    expect((await state(page)).victoryAchieved).toBe(true);
    // The overlay holds: no sheet is drawn while it plays.
    await expect(page.locator('[data-sheet]')).toHaveCount(0);

    const axe = await new AxeBuilder({ page }).include('[data-overlay="transcendence"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['color-contrast']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    const spoken = await ending.ariaSnapshot();
    expect(spoken.split('\n').filter((l) => DECORATION.test(l.replace(/^(\s*- \w+ "[^"]*"(?: \[[^\]]*\])*): .*$/, '$1')))).toEqual([]);

    await expect(ending.locator('[data-transcend-line]').first()).toBeVisible();
    await ending.locator('[data-transcend-skip]').click();
    await expect(ending).toHaveAttribute('data-stage', 'end');
    await expect(ending).toContainText('THE SWARM IS EVERYWHERE NOW.');
    await ending.locator('[data-action="end-transcendence"]').click();
    await expect(ending).toHaveCount(0);

    // LOG → LEGACY, with prestige offered.
    const panel = page.locator('#prestige-panel');
    await expect(panel).toBeInViewport({ timeout: 5_000 });
    await expect(panel.locator('.btn-prestige')).toBeVisible();

    // A prestige from Transcendence opens the new run on A QUEEN, AGAIN., with no cinematic.
    const before = (await state(page)).prestige.count;
    expect(await page.evaluate(() => (window as unknown as { __swarm: Swarm }).__swarm.actions.prestige().ok)).toBe(true);
    await expect.poll(async () => (await state(page)).prestige.count).toBe(before + 1);
    expect((await state(page)).phase).toBe('egg_laying');
    await expect(page.locator('#activity-log')).toContainText('A QUEEN, AGAIN.');
    await expect(page.locator('[data-overlay="title-cinematic"]')).toHaveCount(0);
    await expect(page.locator('[data-overlay="transcendence"]')).toHaveCount(0);
  });

  test('under reduced motion it is one still frame of every line', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page);
    await tapContinue(page);
    const ending = page.locator('[data-overlay="transcendence"]');
    await expect(ending).toBeVisible({ timeout: 15_000 });
    await expect(ending).toHaveAttribute('data-stage', 'end');
    await expect(ending).toHaveAttribute('data-reduced', '');
    await expect(ending.locator('[data-transcend-line]')).toHaveCount(3);
  });
});
