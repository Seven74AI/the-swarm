import { test, expect, type Page } from '@playwright/test';
import { createInitialState } from '../../src/state/GameState';
import { openTab } from './helpers/tabs';
import { settleReveals } from './helpers/reveal';
import { REFUSAL_COPY } from '../../src/data/content/refusals';

/**
 * #370, Story 6.4: claiming a map tile through the real MapView → FrontSegments wiring.
 * A tap on a tile only selects it and opens its peek (it never commits); CLAIM in the
 * peek claims it. Runs on desktop and on the touch project; the narrow layouts pan.
 *
 * The seed owns the top-left tile; the tile right of it is discovered and free, so
 * claimable. A discovered tile far from any owned one is not.
 */

const GRID = 8;
const ADJACENT = { x: 1, y: 0 };
const FAR = { x: 5, y: 5 };

type Tile = { x: number; y: number; type: string; discovered: boolean; claimed: boolean };

function expansionSave(): string {
  const base = createInitialState();
  const mapTiles: Tile[] = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const owned = x === 0 && y === 0;
      const open = (x === ADJACENT.x && y === ADJACENT.y) || (x === FAR.x && y === FAR.y);
      mapTiles.push({ x, y, type: open ? 'forest' : 'empty', discovered: owned || open, claimed: owned });
    }
  }
  const gameState = {
    ...base,
    phase: 'expansion',
    // Story 6.2: a claim costs food and wood, so the seed holds plenty of both.
    resources: { ...base.resources, workers: 60, food: 1_000_000, nestCapacity: 100, wood: 1_000_000, stone: 500, nectar: 100 },
    soldiers: { scouts: 5, warriors: 3, totalKilled: 0 },
    battlesWon: 5,
    mapTiles,
    territory: { ownedTiles: 1, bonuses: {} },
  };
  return JSON.stringify({ version: 18, timestamp: Date.now(), playTimeMs: 0, gameState });
}

type Swarm = { manager: { getState(): { mapTiles: Tile[]; territory: { ownedTiles: number } } } };
const territory = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __swarm: Swarm }).__swarm.manager.getState();
    return { owned: s.territory.ownedTiles, claimed: s.mapTiles.filter((t) => t.claimed).map((t) => `${t.x},${t.y}`) };
  });

async function openMap(page: Page): Promise<void> {
  await page.addInitScript((save: string) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('the_swarm_save', save);
    localStorage.setItem('the_swarm_onboarding', 'done');
  }, expansionSave());
  await page.goto('/');
  await expect(page.locator('[data-shell]')).toBeVisible();
  await openTab(page, 'front', 'map');
  await expect(page.locator('[data-map-view]')).toBeVisible();
  await settleReveals(page);
}

const tileAt = (page: Page, t: { x: number; y: number }) => page.locator(`[data-tile][data-x="${t.x}"][data-y="${t.y}"]`);

/** Tap (touch project) or click (desktop) a control. */
async function press(page: Page, el: ReturnType<Page['locator']>, hasTouch: boolean): Promise<void> {
  await el.scrollIntoViewIfNeeded();
  if (hasTouch) await el.tap();
  else await el.click();
}

test.describe('Map territory (#370, Story 6.4)', () => {
  test('a tap opens the tile peek without claiming; CLAIM in the peek claims it', async ({ page }, testInfo) => {
    const touch = !!testInfo.project.use.hasTouch;
    await openMap(page);
    const before = await territory(page);
    expect(before.claimed).toEqual(['0,0']);

    await press(page, tileAt(page, ADJACENT), touch);
    const peek = page.locator(`[data-tile-peek="${ADJACENT.y * GRID + ADJACENT.x}"]`);
    await expect(peek).toBeVisible();
    await expect(tileAt(page, ADJACENT)).toHaveAttribute('aria-pressed', 'true');
    expect((await territory(page)).claimed).toEqual(['0,0']);

    await press(page, peek.locator('[data-action="claim-tile"]'), touch);
    await expect.poll(async () => (await territory(page)).claimed).toContain(`${ADJACENT.x},${ADJACENT.y}`);
    expect((await territory(page)).owned).toBeGreaterThan(before.owned);
  });

  test('a tile far from owned territory says why it cannot be claimed', async ({ page }, testInfo) => {
    const touch = !!testInfo.project.use.hasTouch;
    await openMap(page);
    await press(page, tileAt(page, FAR), touch);
    const claim = page.locator(`[data-tile-peek="${FAR.y * GRID + FAR.x}"] [data-action="claim-tile"]`);
    await expect(claim).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('[data-tile-peek]')).toContainText(REFUSAL_COPY.not_adjacent({}));
    expect((await territory(page)).claimed).not.toContain(`${FAR.x},${FAR.y}`);
  });

  test('the selected tile sits at least 16 px above the peek', async ({ page }, testInfo) => {
    await openMap(page);
    // The last tile drawn (the bottom-right of the window the screen fits).
    const t = page.locator('[data-tile]').last();
    await press(page, t, !!testInfo.project.use.hasTouch);
    const sheet = page.locator('[data-tile-peek]');
    await expect(sheet).toBeVisible();
    await expect
      .poll(async () => {
        const tile = (await t.boundingBox())!;
        const top = (await sheet.boundingBox())!.y;
        return top - (tile.y + tile.height);
      })
      .toBeGreaterThanOrEqual(16);
  });
});

for (const size of [{ width: 360, height: 512 }, { width: 320, height: 568 }]) {
  test.describe(`Map at ${size.width}×${size.height} (Story 6.4)`, () => {
    test.use({ viewport: size });

    test('no horizontal page scroll, 44 px tiles, and every tile reachable with the pan control', async ({ page }) => {
      await openMap(page);
      const noSideways = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      expect(await noSideways()).toBe(true);
      const box = (await page.locator('[data-tile]').first().boundingBox())!;
      expect(Math.round(box.width)).toBe(44);
      const pan = page.locator('[data-map-pan]');
      await expect(pan).toBeVisible();
      // Every drawn tile is on screen; the pan control alone (no drag) brings each corner in.
      const onScreen = () =>
        page.evaluate(() => [...document.querySelectorAll('[data-tile]')].every((t) => {
          const r = t.getBoundingClientRect();
          return r.left >= 0 && r.right <= document.documentElement.clientWidth;
        }));
      const reach = async (t: { x: number; y: number }, h: string, v: string) => {
        // A pan button at its edge is aria-disabled: press only the ones that can still move.
        const step = async (name: string) => {
          const b = pan.getByRole('button', { name });
          if ((await b.getAttribute('aria-disabled')) !== 'true') await b.click();
        };
        for (let i = 0; i < 8 && (await tileAt(page, t).count()) === 0; i++) {
          await step(h);
          await step(v);
        }
        await expect(tileAt(page, t)).toBeVisible();
        expect(await onScreen()).toBe(true);
      };
      await reach({ x: 7, y: 7 }, 'Pan right', 'Pan down');
      await reach({ x: 0, y: 0 }, 'Pan left', 'Pan up');
      await reach({ x: 7, y: 0 }, 'Pan right', 'Pan up');
      expect(await noSideways()).toBe(true);
    });
  });
}
