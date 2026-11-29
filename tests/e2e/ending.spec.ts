import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { tapContinue } from './helpers/phase';
import { goalTarget, surfaceWonMap } from './helpers/guards';

/**
 * Story 6.10 (FR51, UX-DR53): winning the surface plays the ending, once. The
 * seed meets Expansion's goal (Story 6.9); CONTINUE commits the victory. The
 * ending holds every sheet, passes axe and reads no typed decoration, can be
 * skipped after its first line, and never replays after a reload.
 */

function save(): string {
  const gameState = {
    phase: 'expansion',
    resources: { eggs: 0, larvae: 0, workers: goalTarget('expansion', 'workers'), food: 10_000, nestCapacity: 10_000, wood: 500, stone: 500, nectar: 100 },
    eggPipeline: { count: 0, progress: 0 },
    larvaPipeline: { count: 0, progress: 0 },
    ...surfaceWonMap(),
    nestsTaken: 3,
  };
  return JSON.stringify({ version: 48, timestamp: Date.now(), playTimeMs: 0, gameState });
}

type Swarm = { manager: { getState(): { phase: string; victoryAchieved: boolean; lifetime: { endingSeen?: boolean } } } };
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

/** Typed decoration that must never be read out (UX-DR40), as the accessibility spec checks. */
const DECORATION = /[·█░▸▼▲→─-╿]|\[ | \]|"> /;

test.describe('the ending (Story 6.10)', () => {
  test('winning the surface plays the ending over everything, accessibly, and once', async ({ page }) => {
    await boot(page);
    await tapContinue(page);
    const ending = page.locator('[data-overlay="ending"]');
    await expect(ending).toBeVisible();
    expect((await state(page)).victoryAchieved).toBe(true);
    expect((await state(page)).lifetime.endingSeen).toBe(true);
    // The overlay holds: no sheet is drawn while it plays.
    await expect(page.locator('[data-sheet]')).toHaveCount(0);

    const axe = await new AxeBuilder({ page }).include('[data-overlay="ending"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['color-contrast']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    const spoken = await ending.ariaSnapshot();
    expect(spoken.split('\n').filter((l) => DECORATION.test(l.replace(/^(\s*- \w+ "[^"]*"(?: \[[^\]]*\])*): .*$/, '$1')))).toEqual([]);

    await expect(ending.locator('[data-ending-line]').first()).toBeVisible();
    await ending.locator('[data-ending-skip]').click();
    await expect(ending).toHaveAttribute('data-stage', 'end');
    await ending.locator('[data-action="end-ending"]').click();
    await expect(ending).toHaveCount(0);
    // Story 6.11: then PRESTIGE NOW or KEEP PLAYING; keeping on leaves the colony in Space.
    const choice = page.locator('[data-victory-choice]');
    await expect(choice).toBeVisible();
    await expect(choice.locator('[data-action="prestige-now"]')).toBeVisible();
    await choice.locator('[data-action="keep-playing"]').click();
    await expect(choice).toHaveCount(0);
    expect((await state(page)).phase).toBe('space');

    // A reload never replays it.
    await page.reload();
    await expect(page.locator('[data-shell]')).toBeVisible();
    await expect(page.locator('[data-overlay="ending"]')).toHaveCount(0);
  });
});
