import { test, expect, type Page } from '@playwright/test';
import { settleReveals } from './helpers/reveal';
import { resourceBalance } from '../../src/data/balance/resources';
import { skipGameTime } from './helpers/time';

/**
 * E2E: Prestige Integration — Slice 5.
 *
 * Tests the complete prestige flow. Clicks are done via page.evaluate()
 * to bypass Preact signal reactivity DOM detachment issues. The prestige
 * button itself is held (hold-to-confirm, Story 1.13).
 *
 * KEY MECHANIC: eggPipeline.count represents eggs waiting to hatch.
 * Hatching consumes resources.eggs to produce larvae. The auto-egg-layer
 * fills the pipeline but does NOT add to resources.eggs — clicking does.
 * Tests that verify egg production MUST click first to seed resources.eggs.
 */

// ── Helpers ────────────────────────────────────────────────────────────────

/** The Legacy Points row's value: its label exactly (Story 6.11: the Next Reset row reads `+N LEGACY POINTS` too). */
const legacyPointsValue = (page: import('@playwright/test').Page) =>
  page.locator('#prestige-panel .stat-row').filter({ has: page.locator('.stat-label', { hasText: /^LEGACY POINTS$/ }) }).locator('.stat-value');

function makeMapTiles(): Array<{ x: number; y: number; type: string; discovered: boolean; claimed: boolean }> {
  const tiles: Array<{ x: number; y: number; type: string; discovered: boolean; claimed: boolean }> = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      tiles.push({ x, y, type: 'empty', discovered: false, claimed: false });
    }
  }
  return tiles;
}

function makeBaseState(overrides?: Record<string, unknown>) {
  return {
    phase: 'transcendence',
    resources: {
      eggs: 0, larvae: 0, workers: 50, food: 5000,
      nestCapacity: 50, wood: 1000, stone: 800, nectar: 500,
      voidCrystals: 0, antimatter: 0, darkMatter: 0,
    },
    eggPipeline: { count: 0, progress: 0 },
    larvaPipeline: { count: 0, progress: 0 },
    soldierPipeline: { count: 0, progress: 0 },
    workersAssigned: { gather: 10, tend: 0, dig: 0, guard: 0, researchers: 0 },
    soldiers: { scouts: 0, warriors: 0, totalKilled: 0 },
    buildings: {
      barracks: { level: 5, count: 0 },
      walls: { level: 5 },
      warehouse: { level: 5 },
    },
    territory: { ownedTiles: 0, bonuses: {} },
    mapTiles: makeMapTiles(),
    expeditions: [],
    spaceExplorations: [],
    discoveredPlanets: [],
    spaceships: [],
    upgrades: {},
    stats: { totalEggsLaid: 0, totalClicks: 0, playTimeMs: 0 },
    unlockedPanels: [],
    lastSaveTimestamp: 0,
    combatSoldiers: 0,
    soldierStats: { strength: 1.0, defense: 1.0, speed: 5, maxHp: 10 },
    equipment: { weapon: 0, armor: 0 },
    lastBattle: null,
    combatResources: { chitin: 0, silk: 0, venom: 0 },
    battlesWon: 0,
    battlesLost: 0,
    spaceship: { level: 0, fuel: 0, maxFuel: 100 },
    spaceProbes: [],
    discoveries: [],
    victoryAchieved: false,
    nextIds: { expedition: 1, exploration: 1, spaceship: 1 },
    prestige: { count: 0, legacyPoints: 0, totalFoodProduced: 100_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
    prestigeTree: { purchased: [] as string[] },
    offlineEfficiency: 0.5,
    soldierEquipment: {},
    research: {
      projects: {
        voidCrystalSynthesis: { state: 'available' as const, progress: 0 },
        antimatterContainment: { state: 'locked' as const, progress: 0 },
        darkMatterDetection: { state: 'locked' as const, progress: 0 },
      },
    },
    conversions: { particleLab: 0 },
    entropy: 0,
    entropyDampener: { level: 0 },
    ...overrides,
  };
}

function makeSaveData(state: Record<string, unknown>) {
  return {
    version: 11,
    timestamp: Date.now(),
    playTimeMs: 0,
    gameState: state,
  };
}

async function seedAndGo(page: any, state: Record<string, unknown>) {
  await page.addInitScript((saveStr: string) => {
    localStorage.setItem('the_swarm_save', saveStr);
  }, JSON.stringify(makeSaveData(state)));
  await page.goto('/');
  await page.waitForSelector('#panels', { timeout: 15000 });
  await settleReveals(page);
}

async function evalClick(page: any, selector: string) {
  await page.evaluate((sel: string) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (el) el.click();
  }, selector);
}

/**
 * Prestige is irreversible, so it is a hold-to-confirm (Story 1.13): press,
 * hold past the hold duration (1 s by default), release.
 */
async function holdPrestige(page: any) {
  const btn = page.locator('#prestige-panel .btn-prestige');
  await expect(btn).toBeAttached({ timeout: 10000 });
  await btn.dispatchEvent('pointerdown', { pointerId: 1, button: 0, isPrimary: true });
  await expect(btn).toHaveAttribute('data-pressed', 'true');
  // A completed hold fires and lets go by itself (`data-pressed` back to false) while the pointer is still down.
  await expect(btn).toHaveAttribute('data-pressed', 'false', { timeout: 10000 });
  await btn.dispatchEvent('pointerup', { pointerId: 1, button: 0, isPrimary: true });
}

/** The prestige panel's `LEGACY … N` count reads `n` (Story 12.9: the shell's register). */
async function expectPrestigeCount(page: Page, n: number) {
  await expect(page.locator('#prestige-panel')).toContainText(new RegExp(`LEGACY[\\s\\S]*?${n}`), { timeout: 10000 });
}

/** A critical stat (`resources.eggs`, `resources.food`, …) as a number. */
async function stat(page: Page, key: string): Promise<number> {
  return parseInt((await page.locator(`[data-stat="${key}"] .critical-value`).textContent()) || '0', 10);
}

async function openPrestigeTree(page: any) {
  await expect(page.locator('#prestige-panel .btn-tree')).toBeAttached({ timeout: 15000 });
  await evalClick(page, '#prestige-panel .btn-tree');
  await expect(page.locator('#prestige-tree-panel')).toBeAttached({ timeout: 15000 });
}

async function purchaseUpgrade(page: any, upgradeName: string) {
  await page.evaluate((name: string) => {
    const cards = Array.from(document.querySelectorAll('.prestige-tree-card'));
    for (const card of cards) {
      const nameEl = card.querySelector('.prestige-tree-card-name');
      // Story 12.9: names in the shell's register (upper case); BUY is a Button (aria-disabled).
      if (nameEl && nameEl.textContent === name.toUpperCase()) {
        const btn = card.querySelector('.btn-tree-purchase') as HTMLButtonElement | null;
        if (btn && btn.getAttribute('aria-disabled') !== 'true') {
          btn.click();
          return;
        }
      }
    }
  }, upgradeName);
  const card = page.locator('.prestige-tree-card', { hasText: upgradeName });
  await expect(card.locator('.prestige-tree-purchased-badge')).toBeAttached({ timeout: 10000 });
}

const totalClicks = (page: Page): Promise<number> =>
  page.evaluate(() => (window as any).__swarm.manager.getState().stats.totalClicks as number);

/** Lay `n` eggs by hand, each one counted before the next. */
async function clickTimes(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    const before = await totalClicks(page);
    await evalClick(page, '#click-egg');
    await expect.poll(() => totalClicks(page)).toBeGreaterThan(before);
  }
}

// ── Tests ──────────────────────────────────────────────────────────────────

test.describe('Prestige Integration — Slice 5', () => {
  /** ─── Test 1: Phase 5 → Prestige → Full Wipe + Points + Phase 1 ─── */
  test('prestige from Phase 5 resets game and awards legacy points', async ({ page }) => {
    await seedAndGo(page, makeBaseState());

    // Pre-prestige verification
    const panelBefore = page.locator('#prestige-panel');
    await expect(panelBefore).toBeAttached({ timeout: 10000 });
    const beforeText = await panelBefore.textContent();
    expect(beforeText).toMatch(/LEGACY[\s\S]*?0/);

    // Execute prestige
    await holdPrestige(page);

    // ── Full Wipe: resources reset ──
    await expect(page.locator('[data-stat="resources.eggs"] .critical-value')).toHaveText('0', { timeout: 10000 });
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).toHaveText('0', { timeout: 10000 });

    // ── Prestige count incremented ──
    await expectPrestigeCount(page, 1);

    // ── Legacy points earned ──
    const ptsText = await legacyPointsValue(page).textContent();
    expect(parseInt(ptsText || '0', 10)).toBeGreaterThan(0);
  });

  /** ─── Test 2: Purchase egg-laying bonus → Prestige → Bonus persists ─── */
  test('egg-laying bonus persists through prestige and boosts egg production', async ({ page }) => {
    await seedAndGo(page, makeBaseState({
      prestige: { count: 0, legacyPoints: 15, totalFoodProduced: 100_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
    }));

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Fertile Queen');

    // 15 - 3 = 12 LP
    await expect(
      legacyPointsValue(page)
    ).toHaveText('12', { timeout: 5000 });

    // Prestige
    await holdPrestige(page);

    // Bonus persists
    await openPrestigeTree(page);
    await expect(
      page.locator('.prestige-tree-card', { hasText: 'Fertile Queen' }).locator('.prestige-tree-purchased-badge')
    ).toBeAttached({ timeout: 10000 });

    // Egg production works
    await clickTimes(page, 5);
    await expect.poll(() => stat(page, 'resources.eggs')).toBeGreaterThan(0);
  });

  /** ─── Test 3: Auto-egg-layer → Prestige → Auto-eggs sustain production ─── */
  test('auto-egg-layer sustains egg production in new run after prestige', async ({ page }) => {
    await seedAndGo(page, makeBaseState({
      prestige: { count: 0, legacyPoints: 20, totalFoodProduced: 100_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
    }));

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Autonomous Queen');

    // 20 - 10 = 10 LP
    await expect(
      legacyPointsValue(page)
    ).toHaveText('10', { timeout: 5000 });

    // Prestige
    await holdPrestige(page);

    // Verify prestige executed
    await expectPrestigeCount(page, 1);

    // Seed resources by clicking (pipeline eggs need resources.eggs to hatch)
    await clickTimes(page, 10);

    // After clicks + auto-egg pipeline, eggs should accumulate
    await expect.poll(() => stat(page, 'resources.eggs'), { timeout: 15000 }).toBeGreaterThan(0);
  });

  /** ─── Test 4: Starting resources + Phase skip → Phase 2 with resources ─── */
  test('starting resources and phase skip apply after prestige', async ({ page }) => {
    await seedAndGo(page, makeBaseState({
      prestige: { count: 0, legacyPoints: 30, totalFoodProduced: 100_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
    }));

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Autonomous Queen');  // 10 LP (prerequisite for phase_skip)

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Royal Cache');      // 8 LP

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Ancestral Memory');  // 12 LP

    // 30 - 10 - 8 - 12 = 0 LP
    await expect(
      legacyPointsValue(page)
    ).toHaveText('0', { timeout: 5000 });

    // Prestige
    await holdPrestige(page);

    // ── Starting resources: food = 25 ──
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).toHaveText('25', { timeout: 10000 });

    // ── Phase 2 (colony): worker-assignment panel visible ──
    await expect(page.locator('#worker-assignment')).toBeAttached({ timeout: 10000 });

    // Verify clicks work and production runs (eggs hatch fast with 50-pipeline from Royal Cache)
    // clickTimes waits for each click to count (Story 1.22 removed the "Clicks:" counter: it reads state).
    await clickTimes(page, 3);

    // The pipeline produces workers, then food: let the mean hatch and mature time pass (read from the balance).
    await skipGameTime(page, resourceBalance.hatchMs + resourceBalance.matureMs);
    await expect.poll(() => stat(page, 'resources.food'), { timeout: 30000 }).toBeGreaterThan(25);
  });

  /** ─── Test 5: Double prestige — compound bonuses ─── */
  test('multiple prestiges compound bonuses correctly', async ({ page }) => {
    await seedAndGo(page, makeBaseState({
      prestige: { count: 0, legacyPoints: 40, totalFoodProduced: 1_000_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
    }));

    await openPrestigeTree(page);
    await purchaseUpgrade(page, 'Fertile Queen');

    // First prestige
    await holdPrestige(page);

    await expectPrestigeCount(page, 1);

    // Reload with count=1 + first bonus purchased
    await page.evaluate(() => localStorage.clear());
    await page.addInitScript((saveStr: string) => {
      localStorage.setItem('the_swarm_save', saveStr);
    }, JSON.stringify(makeSaveData(makeBaseState({
      prestige: { count: 1, legacyPoints: 30, totalFoodProduced: 2_000_000, totalWoodProduced: 50_000, totalStoneProduced: 50_000, totalNectarProduced: 25_000 },
      prestigeTree: { purchased: ['egg_laying_bonus'] },
    }))));
    await page.goto('/');
    await page.waitForSelector('#panels', { timeout: 15000 });
    await settleReveals(page);

    // First bonus still purchased
    await openPrestigeTree(page);
    await expect(
      page.locator('.prestige-tree-card', { hasText: 'Fertile Queen' }).locator('.prestige-tree-purchased-badge')
    ).toBeAttached({ timeout: 10000 });

    // Purchase second bonus
    await purchaseUpgrade(page, 'Efficient Foragers');

    // Second prestige
    await holdPrestige(page);

    await expectPrestigeCount(page, 2);

    // Both bonuses persist
    await openPrestigeTree(page);
    await expect(
      page.locator('.prestige-tree-card', { hasText: 'Fertile Queen' }).locator('.prestige-tree-purchased-badge')
    ).toBeAttached({ timeout: 10000 });
    await expect(
      page.locator('.prestige-tree-card', { hasText: 'Efficient Foragers' }).locator('.prestige-tree-purchased-badge')
    ).toBeAttached({ timeout: 10000 });

    // Production bonus display present
    await expect(page.locator('#prestige-panel')).toContainText('PRODUCTION BONUS', { timeout: 10000 });

    // Game functional
    await clickTimes(page, 3);
    await expect.poll(() => stat(page, 'resources.eggs')).toBeGreaterThan(0);
  });

  /** ─── Story 1.13: prestige needs a deliberate confirm ─── */
  test('a click alone does not prestige; a hold does', async ({ page }) => {
    // Fast-forward past a full hold deterministically instead of sleeping through it.
    await page.clock.install();
    await seedAndGo(page, makeBaseState());
    const btn = page.locator('#prestige-panel .btn-prestige');
    await expect(btn).toBeAttached({ timeout: 10000 });
    await evalClick(page, '#prestige-panel .btn-prestige');
    await btn.dispatchEvent('pointerdown', { pointerId: 1, button: 0, isPrimary: true });
    await btn.dispatchEvent('pointerup', { pointerId: 1, button: 0, isPrimary: true });
    await page.clock.runFor(1500);
    await expectPrestigeCount(page, 0);
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).not.toHaveText('0');

    await holdPrestige(page);
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).toHaveText('0', { timeout: 10000 });
  });

  test('two-tap setting: the first tap arms, the second prestiges', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('the_swarm_settings', JSON.stringify({ version: 2, settings: { confirmStyle: 'twoTaps' } }));
    });
    await seedAndGo(page, makeBaseState());
    const btn = page.locator('#prestige-panel .btn-prestige');
    await expect(btn).toBeAttached({ timeout: 10000 });

    await evalClick(page, '#prestige-panel .btn-prestige');
    await expect(btn).toHaveAttribute('data-armed', 'true');
    await expect(btn).toContainText('> TAP AGAIN TO PRESTIGE');
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).not.toHaveText('0');

    await evalClick(page, '#prestige-panel .btn-prestige');
    await expect(page.locator('[data-stat="resources.food"] .critical-value')).toHaveText('0', { timeout: 10000 });
  });
});
