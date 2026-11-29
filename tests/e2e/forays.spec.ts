import { test, expect, type Page } from '@playwright/test';
import { createInitialState } from '../../src/state/GameState';
import { territoryBalance } from '../../src/data/balance/territory';
import { forayBalance } from '../../src/data/balance/forays';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';

/**
 * Story 10.3: FORAY on FRONT → MAP, one-handed. The seed is in Expansion with
 * home and a worked forest beside it claimed; the forest's peek sends a foray
 * on a 360×640 touch viewport, the pool's line counts the charge spent, and
 * once the trip is over (time moved only by `page.clock`) LOG has its return line.
 */

const GRID = 8;
const HOME = territoryBalance.home;
const FOREST = { x: HOME.x + 1, y: HOME.y };

function expansionSave(): string {
  const base = createInitialState();
  const mapTiles = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const home = x === HOME.x && y === HOME.y;
      const forest = x === FOREST.x && y === FOREST.y;
      mapTiles.push({ x, y, type: forest ? 'forest' : 'empty', discovered: home || forest, claimed: home || forest, posted: forest ? 10 : 0 });
    }
  }
  const gameState = {
    ...base,
    phase: 'expansion',
    resources: { ...base.resources, workers: 60, food: 1_000_000, nestCapacity: 100, wood: 1_000, stone: 500, nectar: 100 },
    soldiers: { scouts: 5, warriors: 3, totalKilled: 0 },
    battlesWon: 5,
    mapTiles,
    territory: { ownedTiles: 2, bonuses: {} },
  };
  // An older save: its migration gives it a full foray pool.
  return JSON.stringify({ version: 48, timestamp: Date.now(), playTimeMs: 0, gameState });
}

/** Space (Story 10.4): the ship built, the forest still worked. */
function spaceSave(): string {
  const save = JSON.parse(expansionSave());
  save.gameState = { ...save.gameState, phase: 'space', spaceship: { level: 1, fuel: 100, maxFuel: 100 }, discoveredPlanets: ['MARS'], exploredPlanets: [] };
  return JSON.stringify(save);
}

async function boot(page: Page, save: string = expansionSave()): Promise<void> {
  await page.addInitScript((save: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'done');
    // The add-to-home-screen hint is its own story (2.12): seen, so it never covers the map.
    localStorage.setItem('the_swarm_home_hint', 'seen');
  }, save);
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  await page.goto('/');
  await page.clock.runFor(500);
  await expect(page.locator('[data-shell]')).toBeVisible();
}

test.describe('Forays on MAP (Story 10.3)', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('a forest peek sends a foray: the charge count falls, and its return line reaches LOG', async ({ page }, testInfo) => {
    // Tap on the touch project, click elsewhere (as map-territory.spec does).
    const press = async (el: ReturnType<Page['locator']>) => {
      await el.scrollIntoViewIfNeeded();
      if (testInfo.project.use.hasTouch) await el.tap();
      else await el.click();
    };
    await boot(page);
    await openTab(page, 'front', 'map');
    const pool = page.locator('[data-foray-pool]');
    await expect(pool).toContainText(`FORAYS ${forayBalance.maxCharges} OF ${forayBalance.maxCharges}`);
    const tile = page.locator(`[data-tile][data-x="${FOREST.x}"][data-y="${FOREST.y}"]`);
    await page.clock.runFor(4000);
    await settleReveals(page);
    await press(tile);
    const action = page.locator('[data-tile-action="foray"]');
    await expect(action).toBeVisible();
    await press(action.locator('[data-action="send-foray"]'));
    await expect(pool).toContainText(`FORAYS ${forayBalance.maxCharges - 1} OF ${forayBalance.maxCharges}`);
    await expect(tile).toHaveAttribute('data-foray-out', '');

    await page.clock.runFor(forayBalance.tripMs + 2000);
    await expect(tile).not.toHaveAttribute('data-foray-out', /.*/);
    await openTab(page, 'log');
    await expect(page.locator('[data-log-section="chronicle"] [data-log-line]').filter({ hasText: /THE FORAY COMES HOME/ })).toHaveCount(1);
  });

  test('a planet peek on STARS sends a crew to near space from the same pool, and its return line reaches LOG (Story 10.4)', async ({ page }, testInfo) => {
    const press = async (el: ReturnType<Page['locator']>) => {
      await el.scrollIntoViewIfNeeded();
      if (testInfo.project.use.hasTouch) await el.tap();
      else await el.click();
    };
    await boot(page, spaceSave());
    await openTab(page, 'front', 'stars');
    await expect(page.locator('[data-stars-view]')).toBeVisible();
    await page.clock.runFor(4000);
    await settleReveals(page);
    await press(page.locator('[data-planet="MARS"]'));
    const action = page.locator('[data-planet-action="foray"]');
    await expect(action).toBeVisible();
    await press(action.locator('[data-action="send-space-foray"]'));
    const out = () => page.evaluate(() => (window as unknown as { __swarm: { manager: { getState(): { forays: { charges: number; out: { planet?: string } | null } } } } }).__swarm.manager.getState().forays);
    await expect.poll(async () => (await out()).out?.planet).toBe('MARS');
    expect((await out()).charges).toBe(forayBalance.maxCharges - 1);
    await page.clock.runFor(forayBalance.spaceTripMs + 2000);
    await expect.poll(async () => (await out()).out).toBeNull();
    await openTab(page, 'log');
    await expect(page.locator('[data-log-section="chronicle"] [data-log-line]').filter({ hasText: /FROM ORBIT OVER MARS/ })).toHaveCount(1);
  });
});
