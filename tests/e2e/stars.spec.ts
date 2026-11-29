import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createInitialState } from '../../src/state/GameState';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';

/**
 * Story 7.3 (UX-DR45, ADR 0004): FRONT → STARS works one-handed. Each planet
 * is a button named by its name, type and state; a tap selects it and opens
 * its peek without committing; EXPLORE and PROBE are in the peek. Runs on
 * desktop and on the touch project; checked at 360×640 and 320 px wide.
 */

const DECORATION = /[·█░▸▼▲→─-╿]|\[ | \]|"> /;

function spaceSave(): string {
  const base = createInitialState();
  const gameState = {
    ...base,
    phase: 'space',
    resources: { ...base.resources, workers: 80, food: 50_000, nestCapacity: 200, wood: 5_000, stone: 5_000, nectar: 3_000, voidCrystals: 500, antimatter: 99, darkMatter: 49 },
    soldiers: { scouts: 5, warriors: 5, totalKilled: 0 },
    spaceship: { level: 1, fuel: 100, maxFuel: 100 },
    discoveredPlanets: ['MARS', 'SATURN'],
    exploredPlanets: ['SATURN'],
  };
  return JSON.stringify({ version: 55, timestamp: Date.now(), playTimeMs: 0, gameState });
}

type Swarm = { manager: { getState(): { spaceExplorations: { destination: string }[]; spaceProbes: { destination: string }[] } } };
const out = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __swarm: Swarm }).__swarm.manager.getState();
    return { explorations: s.spaceExplorations.map((e) => e.destination), probes: s.spaceProbes.map((p) => p.destination) };
  });

async function openStars(page: Page): Promise<void> {
  await page.addInitScript((save: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'done');
  }, spaceSave());
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
  await openTab(page, 'front', 'stars');
  await expect(page.locator('[data-stars-view]')).toBeVisible();
  await settleReveals(page);
}

/** Tap (touch project) or click (desktop) a control. */
async function press(page: Page, el: ReturnType<Page['locator']>, hasTouch: boolean): Promise<void> {
  await el.scrollIntoViewIfNeeded();
  if (hasTouch) await el.tap();
  else await el.click();
}

test.describe('FRONT → STARS (Story 7.3)', () => {
  test('every planet is a button named by its name, type and state', async ({ page }) => {
    await openStars(page);
    const planets = page.locator('[data-planet]');
    await expect(planets).toHaveCount(4);
    await expect(page.locator('[data-planet="MARS"]')).toHaveAttribute('aria-label', /^MARS, ROCKY, DISCOVERED$/);
    await expect(page.locator('[data-planet="SATURN"]')).toHaveAttribute('data-state', 'explored');
    await expect(page.locator('[data-planet][data-state="unknown"]')).toHaveCount(2);
  });

  test('a tap opens the planet peek without committing; EXPLORE in the peek sends the ship', async ({ page }, testInfo) => {
    const hasTouch = testInfo.project.use.hasTouch ?? false;
    await openStars(page);
    const before = await out(page);
    await press(page, page.locator('[data-planet="EUROPA"]'), hasTouch);
    const peek = page.locator('[data-planet-peek="EUROPA"]');
    await expect(peek).toBeVisible();
    await expect(page.locator('[data-planet="EUROPA"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await out(page)).toEqual(before);
    await expect(peek.locator('[data-planet-fact="risk"]')).toHaveText(/RISK \d+%/);
    await press(page, peek.locator('[data-action="explore"]'), hasTouch);
    await expect.poll(async () => (await out(page)).explorations).toEqual(['EUROPA']);
    await expect(page.locator('[data-stars-out]')).toContainText('TO EUROPA');
  });

  test('PROBE in an unknown planet’s peek sends a scout', async ({ page }, testInfo) => {
    const hasTouch = testInfo.project.use.hasTouch ?? false;
    await openStars(page);
    await press(page, page.locator('[data-planet="KEPLER-442B"]'), hasTouch);
    await press(page, page.locator('[data-planet-peek="KEPLER-442B"] [data-action="probe"]'), hasTouch);
    await expect.poll(async () => (await out(page)).probes).toEqual(['KEPLER-442B']);
  });

  for (const size of [
    { width: 360, height: 640 },
    { width: 320, height: 640 },
  ]) {
    test(`at ${size.width}×${size.height}: no sideways scroll, 44 px planets, every planet reachable`, async ({ page }) => {
      await page.setViewportSize(size);
      await openStars(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const planets = page.locator('[data-planet]');
      for (let i = 0; i < (await planets.count()); i++) {
        const p = planets.nth(i);
        await p.scrollIntoViewIfNeeded();
        await expect(p).toBeInViewport();
        const box = (await p.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
      }
    });
  }

  test('STARS and a planet peek pass axe and the spoken-tree check', async ({ page }, testInfo) => {
    const hasTouch = testInfo.project.use.hasTouch ?? false;
    await openStars(page);
    await press(page, page.locator('[data-planet="MARS"]'), hasTouch);
    await expect(page.locator('[data-planet-peek="MARS"]')).toBeVisible();
    for (const scope of ['[data-stars-view]', '[data-ship-card]', '[data-planet-peek]']) {
      const axe = await new AxeBuilder({ page }).include(scope).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['color-contrast']).analyze();
      expect(axe.violations.map((v) => `${scope}: ${v.id}`)).toEqual([]);
      const spoken = await page.locator(scope).first().ariaSnapshot();
      expect(spoken.split('\n').filter((l) => DECORATION.test(l.replace(/^(\s*- \w+ "[^"]*"(?: \[[^\]]*\])*): .*$/, '$1')))).toEqual([]);
    }
  });
});
