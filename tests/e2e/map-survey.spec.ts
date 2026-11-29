import { test, expect } from '@playwright/test';
import { createInitialState } from '../../src/state/GameState';
import { MAP_COPY } from '../../src/data/content/territory';
import { territoryBalance } from '../../src/data/balance/territory';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';

/**
 * Story 11.3: a hidden tile's peek on FRONT → MAP shows how far its survey got
 * (`SURVEYED n OF m`, Story 11.2), one-handed on a 360×640 phone screen.
 * The seed owns the top-left tile and has one good trip on the hidden tile next to it.
 */

const GRID = 8;
// Next to the owned corner, so inside the window a 360 px screen first shows.
const SURVEYED = { x: 1, y: 0 };
const POINTS = 1;
/** The depth the peek shows: the tile's ring from home (Story 11.3: never the rival trail). */
const RING = Math.max(Math.abs(SURVEYED.x - territoryBalance.home.x), Math.abs(SURVEYED.y - territoryBalance.home.y));
const SHOWN = territoryBalance.survey.depthByRing[Math.min(RING, territoryBalance.survey.depthByRing.length - 1)];

function expansionSave(): string {
  const base = createInitialState();
  const mapTiles = base.mapTiles.map((t) => {
    const owned = t.x === 0 && t.y === 0;
    const far = t.x === SURVEYED.x && t.y === SURVEYED.y;
    return { ...t, type: owned ? 'empty' : 'forest', discovered: owned, claimed: owned, surveyed: far ? POINTS : 0 };
  });
  const gameState = {
    ...base,
    phase: 'expansion',
    resources: { ...base.resources, workers: 60, food: 1_000_000, nestCapacity: 100, wood: 1_000_000, stone: 500, nectar: 100 },
    soldiers: { scouts: 5, warriors: 3, totalKilled: 0 },
    battlesWon: 5,
    mapTiles,
    territory: { ownedTiles: 1, bonuses: {} },
  };
  // An old save version: it migrates through v59, which keeps the survey points a save carries.
  return JSON.stringify({ version: 18, timestamp: Date.now(), playTimeMs: 0, gameState });
}

test.describe('Map survey (Story 11.3)', () => {
  test('a hidden tile with survey points shows SURVEYED n OF m in its peek at 360×640', async ({ page }, testInfo) => {
    const save = expansionSave();
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((s: string) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('the_swarm_save', s);
      localStorage.setItem('the_swarm_onboarding', 'done');
    }, save);
    await page.goto('/');
    await expect(page.locator('[data-shell]')).toBeVisible();
    await openTab(page, 'front', 'map');
    await expect(page.locator('[data-map-view]')).toBeVisible();
    await settleReveals(page);

    const tile = page.locator(`[data-tile][data-x="${SURVEYED.x}"][data-y="${SURVEYED.y}"]`);
    await tile.scrollIntoViewIfNeeded();
    if (testInfo.project.use.hasTouch) await tile.tap();
    else await tile.click();
    const peek = page.locator(`[data-tile-peek="${SURVEYED.y * GRID + SURVEYED.x}"]`);
    await expect(peek).toBeVisible();
    const fact = peek.locator('[data-tile-fact="survey"]');
    await expect(fact).toBeVisible();
    // The seed only makes sense while the tile's depth is more than its points (else it would be seen).
    expect(SHOWN).toBeGreaterThan(POINTS);
    await expect(fact).toHaveText(MAP_COPY.surveyed(POINTS, SHOWN));
    // The fog stays: the peek still names the tile UNKNOWN and still offers EXPEDITION.
    await expect(peek).toContainText(MAP_COPY.hiddenName);
    await expect(peek.locator('[data-tile-action="expedition"]')).toBeVisible();
    // Thumb-reachable: once the peek has slid in, the line sits inside the 640 px screen.
    await expect
      .poll(async () => {
        const box = await fact.boundingBox();
        return box ? box.y + box.height : Infinity;
      })
      .toBeLessThanOrEqual(640);
  });
});
