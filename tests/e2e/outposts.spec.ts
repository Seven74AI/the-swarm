import { test, expect, type Page } from '@playwright/test';
import { createInitialState } from '../../src/state/GameState';
import { territoryBalance } from '../../src/data/balance/territory';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';

/**
 * Story 6.3: outposts put workers on the land. The seed is in Expansion with
 * home and the forest beside it claimed; MAP posts a worker
 * there through the forest's peek (Story 6.4), and WRKR's outposts line counts it and opens MAP.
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
      mapTiles.push({ x, y, type: forest ? 'forest' : 'empty', discovered: home || forest, claimed: home || forest, posted: 0 });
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
  return JSON.stringify({ version: 48, timestamp: Date.now(), playTimeMs: 0, gameState });
}

type Swarm = { manager: { getState(): { mapTiles: { x: number; y: number; posted?: number }[] } } };
const postedOnForest = (page: Page) =>
  page.evaluate((f) => {
    const s = (window as unknown as { __swarm: Swarm }).__swarm.manager.getState();
    return s.mapTiles.find((t) => t.x === f.x && t.y === f.y)?.posted ?? 0;
  }, FOREST);

async function boot(page: Page): Promise<void> {
  await page.addInitScript((save: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'done');
  }, expansionSave());
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
}

test.describe('Outposts (Story 6.3)', () => {
  test('MAP posts a worker to a claimed forest, and WRKR counts it and opens MAP', async ({ page }) => {
    await boot(page);
    await openTab(page, 'front', 'map');
    // Story 6.4: the outpost stepper is in the tile's peek.
    const tile = page.locator(`[data-tile][data-x="${FOREST.x}"][data-y="${FOREST.y}"]`);
    await expect(tile).toBeVisible();
    await settleReveals(page);
    await tile.click();
    const row = page.locator('[data-tile-action="outpost"]');
    await row.locator('[data-step="add"]').click();
    await expect.poll(() => postedOnForest(page)).toBeGreaterThan(0);

    await openTab(page, 'wrkr');
    const line = page.locator('[data-outposts]');
    await expect(line).toBeVisible();
    await expect(line).toHaveText(/^OUTPOSTS [1-9]\d* WORKERS ON 1 TILES$/);
    await line.locator('[data-action="open-map"]').click();
    await expect(tile).toBeVisible();
  });
});
