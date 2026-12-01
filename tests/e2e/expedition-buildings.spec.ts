import { visibleText } from './helpers/text';
import { test, expect, type Page } from '@playwright/test';
import { openTab } from './helpers/tabs';
import { buildingBalance } from '../../src/data/balance/buildings';
import { REFUSAL_COPY } from '../../src/data/content/refusals';

/**
 * E2E: Expedition Lifecycle & Building Construction.
 * Covers launching expeditions, verifying rewards, constructing buildings,
 * and edge cases (max expeditions, no soldiers, no resources).
 *
 * IMPORTANT POINTS:
 * - Do NOT include `mapTiles: []` in seed data — MapPanel crashes.
 * - ResourcePanel only has data-stat for eggs, larvae, workers, food.
 * - Food changes during ticks (gatherers produce food). Don't assert exact values.
 * - Building effects (warehouse capacity, etc.) are DISPLAY ONLY, not in game state.
 * - The WAR soldier section (Story 1.25) has no data-stat — use .soldier-count in expedition panel.
 * - Seeds start in EXPANSION directly; the only way in during play is COMBAT→EXPANSION.
 */

function makeSaveData(overrides?: Record<string, unknown>) {
  return {
    version: 11,
    timestamp: Date.now(),
    playTimeMs: 0,
    gameState: {
      phase: 'expansion',
      resources: {
        eggs: 0, larvae: 0, workers: 40, food: 5000,
        nestCapacity: 50, wood: 5000, stone: 5000, nectar: 500,
      },
      eggPipeline: { count: 0, progress: 0 },
      larvaPipeline: { count: 0, progress: 0 },
      workersAssigned: { gather: 12, tend: 4, dig: 3, guard: 0, researchers: 0 },
      soldiers: { scouts: 5, warriors: 3, totalKilled: 0 },
      buildings: {
        barracks: { level: 0, count: 0 },
        walls: { level: 0 },
        warehouse: { level: 0 },
      },
      territory: { ownedTiles: 0, bonuses: {} },
      expeditions: [],
      upgrades: {},
      stats: { totalEggsLaid: 0, totalClicks: 0, playTimeMs: 0 },
      unlockedPanels: [],
      lastSaveTimestamp: 0,
      combatSoldiers: 0,
      soldierStats: { strength: 1.0, defense: 1.0, speed: 5, maxHp: 10 },
      soldierPipeline: { count: 0, progress: 0 },
      equipment: { weapon: 0, armor: 0 },
      lastBattle: null,
      combatResources: { chitin: 0, silk: 0, venom: 0 },
      battlesWon: 0,
      battlesLost: 0,
      spaceExplorations: [],
      discoveredPlanets: [],
      spaceships: [],
      spaceship: { level: 0, fuel: 0, maxFuel: 100 },
      spaceProbes: [],
      discoveries: [],
      victoryAchieved: false,
      nextIds: { expedition: 1, exploration: 1, spaceship: 1 },
      prestige: { count: 0, legacyPoints: 0, totalFoodProduced: 0 },
      autoProduction: {
        enabled: false,
        researches: {},
        buildings: { nursery: 0, hatchery: 0, queens_chamber: 0 },
        progress: 0,
      },
      research: {
        projects: {
          voidCrystalSynthesis: { state: 'available' as const, progress: 0 },
          antimatterContainment: { state: 'locked' as const, progress: 0 },
          darkMatterDetection: { state: 'locked' as const, progress: 0 },
        },
      },
      conversions: { particleLab: 0 },
      offlineEfficiency: 0.5,
      entropy: 0,
      entropyDampener: { level: 0 },
      prestigeTree: { purchased: [] },
      ...overrides,
    },
  };
}

/** Read a nested value from the game state. */
async function readGameState(page: Page, path: string): Promise<unknown> {
  return page.evaluate((p) => {
    // @ts-ignore - runs in browser context
    const swarm = window.__swarm;
    // @ts-ignore
    const state = swarm.manager.getState();
    const keys = p.split('.');
    // @ts-ignore
    let val = state;
    for (const k of keys) val = val[k];
    return val;
  }, path);
}

/** Seed with expansion phase (workers=40, food=5000 — meets the expansion threshold immediately). */
async function seedAndWaitForExpansion(page: Page, overrides?: Record<string, unknown>) {
  const data = makeSaveData(overrides);
  await page.addInitScript((saveStr) => {
    localStorage.setItem('the_swarm_save', saveStr);
  }, JSON.stringify(data));
  await page.goto('/');
  await page.waitForSelector('#panels', { timeout: 10000 });
  await expect(page.locator('#phase-indicator')).toContainText('The Expansion', { timeout: 15000 });
}

/** Seed with expansion phase using fake timers. */
async function seedWithFakeTimers(page: Page, overrides?: Record<string, unknown>) {
  const data = makeSaveData(overrides);
  await page.addInitScript((saveStr) => {
    localStorage.setItem('the_swarm_save', saveStr);
  }, JSON.stringify(data));
  await page.clock.install();
  await page.goto('/');

  // Wait for the app to mount before advancing time
  await page.waitForSelector('#panels', { timeout: 10000 });

  // Advance a few ticks: map generation + expansion panel initialization
  await page.clock.runFor(5000);

  // Now wait for expansion panels (expeditions live in FRONT → MAP, Story 1.15)
  await openTab(page, 'front', 'map');
  await page.waitForSelector('#expedition-panel', { timeout: 5000 });
  await expect(page.locator('#phase-indicator')).toContainText('The Expansion', { timeout: 5000 });
}

// ── Expeditions (Story 6.5: sent from a tile's peek, to a tile) ─────────

/** The first hidden tile on the map (the seed's map is drawn on the first tick; only home's ring is seen). */
async function hiddenTile(page: Page): Promise<number> {
  const i = await page.locator('[data-tile][data-state="hidden"]').first().getAttribute('data-tile');
  return Number(i);
}

/** Open a hidden tile's peek and SEND its default party (one scout), plus `warriors` more warriors. */
async function sendFromPeek(page: Page, warriors = 0): Promise<void> {
  const tile = page.locator(`[data-tile="${await hiddenTile(page)}"]`);
  await tile.click();
  const action = page.locator('[data-tile-action="expedition"]');
  await expect(action).toBeVisible();
  for (let i = 0; i < warriors; i++) await action.locator('[data-party="warriors"] [data-step="add"]').click();
  await action.locator('[data-action="send-expedition"]').click();
  await page.clock.runFor(100);
  await page.keyboard.press('Escape');
}

test.describe('Expeditions', () => {
  test('SEND in a hidden tile\'s peek sends a party there: a row with its risk and when it is back', async ({ page }) => {
    await seedWithFakeTimers(page, { soldiers: { scouts: 5, warriors: 3, totalKilled: 0 } });
    const target = await hiddenTile(page);
    await sendFromPeek(page, 1);

    const row = page.locator('.expedition-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(/BACK IN/);
    await expect(row).toContainText(/RISK \d+%/);
    await expect(page.locator('[data-expeditions-home]')).toContainText('AT HOME: 4 SCOUTS');
    expect(await readGameState(page, 'expeditions.0.target')).toBe(target);
  });

  test('a party back during play opens its result sheet, brings its soldiers home and writes the log', async ({ page }) => {
    await seedWithFakeTimers(page, {
      soldiers: { scouts: 0, warriors: 0, totalKilled: 0 },
      // In flight, 10 s from home (the v11 seed counts timers in 50 ms ticks); its target is a tile next to home.
      expeditions: [{ id: 'exp_1', scouts: 2, warriors: 1, target: 2 * 8 + 2, destination: 'UNKNOWN 3,3', ticksRemaining: 200, risk: 0.1 }],
      nextIds: { battle: 1, expedition: 2, exploration: 1, probe: 1 },
    });
    await expect(page.locator('.expedition-row')).toHaveCount(1);
    await page.clock.runFor(6000);
    const sheet = page.locator('[data-expedition-result]');
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('[data-expedition-fact="losses"]')).toBeVisible();
    await expect(sheet.locator('[data-expedition-fact="revealed"]')).toContainText(/TILES SEEN \d+/);
    expect(await readGameState(page, 'expeditions.length')).toBe(0);
    await expect(page.locator('.log-entry').first()).toContainText(/EXPEDITION/);
  });

  test("with every slot out, SEND says so and MAP's line reads 3 of 3 out", async ({ page }) => {
    await seedWithFakeTimers(page, { soldiers: { scouts: 10, warriors: 10, totalKilled: 0 } });
    for (let i = 0; i < 3; i++) await sendFromPeek(page);
    await expect(page.locator('.expedition-row')).toHaveCount(3);
    await expect(page.locator('[data-map-primary]')).toContainText(/^3 of 3 out · back in /);
    await page.locator(`[data-tile="${await hiddenTile(page)}"]`).click();
    const send = page.locator('[data-action="send-expedition"]');
    await expect(send).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('[data-tile-action="expedition"]')).toContainText(REFUSAL_COPY.slots_full({}));
  });

  test('with no scouts or warriors at home, SEND says why and nothing leaves', async ({ page }) => {
    await seedWithFakeTimers(page, { soldiers: { scouts: 0, warriors: 0, totalKilled: 0 } });
    await page.locator(`[data-tile="${await hiddenTile(page)}"]`).click();
    await expect(page.locator('[data-action="send-expedition"]')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('[data-tile-action="expedition"]')).toContainText(/no soldiers/);
    await expect(page.locator('.expedition-row')).toHaveCount(0);
    await expect(page.locator('[data-expeditions-home]')).toContainText('AT HOME: 0 SCOUTS');
  });
});

// ── Buildings ────────────────────────────────────────────────────────────

test.describe('Buildings', () => {
  test('build Barracks Lv.1 — cost deduction + effect display', async ({ page }) => {
    await seedAndWaitForExpansion(page);

    // Verify initial state: LV.0, effect line starts at SCOUTS 0 (Story 1.24 cards)
    await expect.poll(() => visibleText(page.locator('[data-building="barracks"]'))).toContain('LV.0 →');
    await expect(page.locator('[data-building="barracks"] .card__effect')).toContainText('SCOUTS 0 →', { timeout: 3000 });

    // Tap BUY. Read resources immediately before and after the click in one
    // synchronous evaluate, so no tick's production lands between the two reads.
    const buildBtn = page.locator('[data-building="barracks"] [data-action="buy-building"]');
    await expect(buildBtn).toBeEnabled({ timeout: 3000 });
    const { before, after } = await buildBtn.evaluate((el) => {
      // @ts-ignore - runs in browser context
      const read = () => window.__swarm.manager.getState().resources as { food: number; wood: number };
      const b = { ...read() };
      (el as HTMLElement).click();
      return { before: b, after: { ...read() } };
    });
    expect(before.food).toBeGreaterThan(0);

    // Verify level updated to Lv.1
    await expect.poll(() => visibleText(page.locator('[data-building="barracks"]')), { timeout: 3000 }).toContain('LV.1 →');

    // Effect shows "Scouts cap: 2" (Lv.1 Barracks: scoutsCap=2, warriorsCap=0)
    await expect(page.locator('[data-building="barracks"] .card__effect')).toContainText('SCOUTS 2 →', { timeout: 3000 });

    // Building paid its cost: food and wood both went down.
    expect(after.food).toBeLessThan(before.food);
    expect(after.wood).toBeLessThan(before.wood);

    // Activity log should show the construction line (first unlock)
    await expect(page.locator('#activity-log')).toContainText('STANDS.', { timeout: 3000 });
  });

  test('build Walls — verify defense bonus displayed', async ({ page }) => {
    await seedAndWaitForExpansion(page);

    // Initial: Lv.0, defense +0%
    await expect.poll(() => visibleText(page.locator('[data-building="walls"]'))).toContain('LV.0 →');
    await expect(page.locator('[data-building="walls"] .card__effect')).toContainText('DEFENSE +0% →', { timeout: 3000 });

    // Click Build, reading stone just before and after in the same task, so the
    // diggers' stone (Story 3.4) can't land in between.
    const buildBtn = page.locator('[data-building="walls"] [data-action="buy-building"]');
    await expect(buildBtn).toBeEnabled({ timeout: 3000 });
    const { stoneBefore, stoneAfter } = await buildBtn.evaluate((el) => {
      // @ts-ignore - runs in browser context
      const read = () => (window.__swarm.manager.getState().resources as { stone: number }).stone;
      const b = read();
      (el as HTMLElement).click();
      return { stoneBefore: b, stoneAfter: read() };
    });
    await page.clock.runFor(100); // Let signals settle DOM

    // Level updated to Lv.1, defense +5%
    await expect.poll(() => visibleText(page.locator('[data-building="walls"]')), { timeout: 3000 }).toContain('LV.1 →');
    await expect(page.locator('[data-building="walls"] .card__effect')).toContainText('DEFENSE +5% →', { timeout: 3000 });

    // Stone paid for the walls.
    expect(stoneAfter).toBeLessThan(stoneBefore);
  });

  test('build Warehouse — verify capacity effect displayed + resources deducted', async ({ page }) => {
    await seedAndWaitForExpansion(page);

    // Initial: Lv.0, capacity +0
    await expect.poll(() => visibleText(page.locator('[data-building="warehouse"]'))).toContain('LV.0 →');
    await expect(page.locator('[data-building="warehouse"] .card__effect')).toContainText('NEST CAPACITY +0 →', { timeout: 3000 });

    // Click Build, reading the stocks just before and after in the same task, so
    // the roles' income (Story 3.4: gatherers bring in wood, diggers stone) can't land in between.
    const buildBtn = page.locator('[data-building="warehouse"] [data-action="buy-building"]');
    await expect(buildBtn).toBeEnabled({ timeout: 3000 });
    const { before, after } = await buildBtn.evaluate((el) => {
      // @ts-ignore - runs in browser context
      const read = () => window.__swarm.manager.getState().resources as { wood: number; stone: number };
      const b = { ...read() };
      (el as HTMLElement).click();
      return { before: b, after: { ...read() } };
    });
    await page.clock.runFor(100); // Let signals settle DOM

    // Level updated to Lv.1, capacity display shows one level's room (read from the balance, Story 3.11)
    await expect.poll(() => visibleText(page.locator('[data-building="warehouse"]')), { timeout: 3000 }).toContain('LV.1 →');
    await expect(page.locator('[data-building="warehouse"] .card__effect')).toContainText(`NEST CAPACITY +${buildingBalance.warehouseNestCapacityPerLevel} →`, { timeout: 3000 });

    // Building paid its cost: wood and stone both went down.
    expect(after.wood).toBeLessThan(before.wood);
    expect(after.stone).toBeLessThan(before.stone);
  });

  test('cannot build without resources — buttons disabled', async ({ page }) => {
    // Already in EXPANSION; 0 wood/stone so no building is affordable
    const data = makeSaveData({
      resources: {
        eggs: 0, larvae: 0, workers: 40, food: 1000,
        nestCapacity: 50, wood: 0, stone: 0, nectar: 0,
      },
      // Nobody on a role that brings in wood or stone (Story 3.4), so nothing becomes affordable.
      workersAssigned: { gather: 0, forage: 0, tend: 40, dig: 0, guard: 0, researchers: 0 },
    });
    await page.addInitScript((saveStr) => {
      localStorage.setItem('the_swarm_save', saveStr);
    }, JSON.stringify(data));
    await page.goto('/');
    await openTab(page, 'build');
    await page.waitForSelector('#building-panel', { timeout: 10000 });
    await expect(page.locator('#phase-indicator')).toContainText('The Expansion', { timeout: 15000 });

    // All BUY buttons are disabled (no wood or stone), and each card shows its shortfall
    await expect(
      page.locator('[data-building="barracks"] [data-action="buy-building"]'),
    ).toBeDisabled({ timeout: 3000 });
    await expect(
      page.locator('[data-building="walls"] [data-action="buy-building"]'),
    ).toBeDisabled({ timeout: 3000 });
    await expect(
      page.locator('[data-building="warehouse"] [data-action="buy-building"]'),
    ).toBeDisabled({ timeout: 3000 });
    await expect(page.locator('[data-building="walls"] [data-shortfall]')).toContainText('needs');
  });
});
