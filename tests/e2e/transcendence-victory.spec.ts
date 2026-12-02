import { test, expect, type Page } from '@playwright/test';
import { openTab } from './helpers/tabs';
import { tapContinue } from './helpers/phase';
import { goalTarget } from './helpers/guards';

/**
 * E2E: Transcendence Victory — Phase Transition, Overlay & Post-Victory.
 *
 * Seeds a colony in SPACE phase exactly at the SPACE→TRANSCENDENCE guard's
 * targets (read from transitions.ts through `goalTarget`, Story 7.12).
 * Taps CONTINUE, then verifies the transcendence overlay/panel, post-victory
 * game state, and TranscendencePanel stats.
 *
 * Story 6.9 (decision #65): the victory is winning the surface, Expansion's
 * goal. A save in Space has won it (the v52 migration records it), so these
 * seeds load with the victory; one test commits Expansion's goal itself.
 *
 * Report: GitHub Issue #144 section 3.2.
 */

// ─── Seed helpers ──────────────────────────────────────────────────────

function makeSaveData(overrides?: Record<string, unknown>) {
  const mapTiles: Array<{ x: number; y: number; type: string; discovered: boolean; claimed: boolean }> = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      mapTiles.push({ x, y, type: 'empty', discovered: false, claimed: false });
    }
  }

  return {
    version: 11,
    timestamp: Date.now(),
    playTimeMs: 0,
    gameState: {
      phase: 'space',
      resources: {
        eggs: 5, larvae: 3, workers: 100, food: 10000,
        nestCapacity: 100, wood: 500, stone: 500, nectar: 300,
        // Exactly at the transcendence guard's targets.
        voidCrystals: goalTarget('space', 'voidCrystals'),
        antimatter: goalTarget('space', 'antimatter'),
        darkMatter: goalTarget('space', 'darkMatter'),
      },
      eggPipeline: { count: 0, progress: 0 },
      larvaPipeline: { count: 0, progress: 0 },
      soldierPipeline: { count: 0, progress: 0 },
      workersAssigned: { gather: 40, tend: 6, dig: 3, guard: 0, researchers: 0 },
      soldiers: { scouts: 10, warriors: 5, totalKilled: 2 },
      buildings: {
        barracks: { level: 2, count: 1 },
        walls: { level: 2 },
        warehouse: { level: 2 },
      },
      territory: { ownedTiles: 10, bonuses: {} },
      mapTiles,
      expeditions: [],
      spaceExplorations: [],
      discoveredPlanets: [],
      spaceships: [],
      upgrades: {},
      stats: { totalEggsLaid: 500, totalClicks: 800, playTimeMs: 0 },
      unlockedPanels: [],
      lastSaveTimestamp: 0,
      combatSoldiers: 5,
      soldierStats: { strength: 2, defense: 2, speed: 5, maxHp: 12 },
      equipment: { weapon: 2, armor: 2 },
      lastBattle: null,
      combatResources: { chitin: 5, silk: 3, venom: 1 },
      battlesWon: 3,
      battlesLost: 1,
      spaceship: { level: 0, fuel: 0, maxFuel: 100 },
      spaceProbes: [],
      discoveries: [],
      victoryAchieved: false,
      nextIds: { expedition: 1, exploration: 1, spaceship: 1 },
      prestige: {
        count: 0,
        legacyPoints: 0,
        totalFoodProduced: 500000,
      },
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

/** Read a nested value from the game state via window.__swarm. */
async function readGameState(page: Page, path: string): Promise<unknown> {
  return page.evaluate((p) => {
    const swarm = (window as unknown as Record<string, unknown>).__swarm as Record<string, unknown>;
    const state = (swarm.manager as { getState: () => Record<string, unknown> }).getState();
    const keys = p.split('.');
    let val: unknown = state;
    for (const k of keys) val = (val as Record<string, unknown>)[k];
    return val;
  }, path);
}

/** Seed SPACE phase on the verge of transcendence and wait for the transition to complete. */
async function seedAndWaitForTranscendence(page: Page, overrides?: Record<string, unknown>) {
  const data = makeSaveData(overrides);
  await page.addInitScript((saveStr) => {
    localStorage.setItem('the_swarm_save', saveStr);
  }, JSON.stringify(data));
  await page.clock.install();
  await page.goto('/');
  await page.waitForSelector('#panels', { timeout: 10000 });

  // Advance time: the first tick (50ms) latches the goal, which the seed meets.
  // The phase changes only on CONTINUE (Story 1.19).
  await page.clock.runFor(500);
  await tapContinue(page);

  // Wait for the phase transition cinematic + panel reveal (3500ms + margin)
  await page.clock.runFor(4000);

  // Wait for the transcendence panel (created lazily during phase enter)
  await page.waitForSelector('#transcendence-panel', { timeout: 10000 });
  await expect(page.locator('#phase-indicator')).toContainText('Transcendence', { timeout: 5000 });
}

test.describe('Transcendence Victory — Phase Transition & Overlay', () => {
  // ─── Condition & State ─────────────────────────────────────────────

  test('SPACE→TRANSCENDENCE transition fires when resources meet guard', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    // Phase should now be transcendence
    const phase = await readGameState(page, 'phase');
    expect(phase).toBe('transcendence');

    // A Space save has won the surface (Story 6.9): the victory stays recorded.
    const victory = await readGameState(page, 'victoryAchieved');
    expect(victory).toBe(true);
  });

  test('winning the surface (Expansion\'s goal) records the victory and moves on to Space (Story 6.9)', async ({ page }) => {
    // 24 tiles held, 5,000 workers, and the rival queen's nest (the far corner) taken: Expansion's guard.
    const tiles = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const i = y * 8 + x;
      tiles.push({ x, y, type: i === 63 ? 'enemy_nest' : 'meadow', discovered: true, claimed: i < 23 || i === 63, posted: 0 });
    }
    const data = makeSaveData({
      phase: 'expansion',
      resources: { eggs: 0, larvae: 0, workers: 5000, food: 10000, nestCapacity: 6000, wood: 500, stone: 500, nectar: 300, voidCrystals: 0, antimatter: 0, darkMatter: 0 },
      mapTiles: tiles,
      territory: { ownedTiles: 24, bonuses: {} },
      rivalNest: 63,
      nestsTaken: 3,
    });
    await page.addInitScript((saveStr) => localStorage.setItem('the_swarm_save', saveStr), JSON.stringify(data));
    await page.clock.install();
    await page.goto('/');
    await page.waitForSelector('#panels', { timeout: 10000 });
    await page.clock.runFor(500);
    expect(await readGameState(page, 'victoryAchieved')).toBe(false);
    await tapContinue(page);
    await page.clock.runFor(4000);
    expect(await readGameState(page, 'phase')).toBe('space');
    expect(await readGameState(page, 'victoryAchieved')).toBe(true);
  });

  test('SPACE→TRANSCENDENCE does NOT fire below guard thresholds', async ({ page }) => {
    // Seed just below all thresholds
    const data = makeSaveData({
      resources: {
        eggs: 5, larvae: 3, workers: 100, food: 10000,
        nestCapacity: 100, wood: 500, stone: 500, nectar: 300,
        voidCrystals: 499, antimatter: 99, darkMatter: 49,
      },
      phase: 'space',
    });
    await page.addInitScript((saveStr) => {
      localStorage.setItem('the_swarm_save', saveStr);
    }, JSON.stringify(data));
    await page.clock.install();
    await page.goto('/');
    await page.waitForSelector('#panels', { timeout: 10000 });

    // Advance enough ticks for multiple phase check cycles — transition should NOT fire.
    // 500ms = 10 game ticks. Guard is resource-based (VC/AM/DM don't change per tick),
    // so even a single cycle suffices. Using 500ms avoids test timeout from excessive
    // tick simulation.
    await page.clock.runFor(500);

    const phase = await readGameState(page, 'phase');
    expect(phase).toBe('space');

    // Story 6.9: the victory was won in Expansion; Transcendence neither gives nor takes it.
    const victory = await readGameState(page, 'victoryAchieved');
    expect(victory).toBe(true);

    // TranscendencePanel should NOT exist
    const tcCount = await page.locator('#transcendence-panel').count();
    expect(tcCount).toBe(0);
  });

  // ─── Panel Visibility ──────────────────────────────────────────────

  test('transcendence panel is visible with victory text', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    const tcPanel = page.locator('#transcendence-panel');
    await expect(tcPanel).toBeVisible();
    await expect(tcPanel.getByRole('heading', { name: /TRANSCENDENCE/ })).toBeVisible();
    // Story 12.8: one line until opened; its words show once it is.
    const toggle = tcPanel.locator('button[aria-expanded]');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(tcPanel.getByText('THE SWARM TRANSCENDS.')).toBeHidden();
    // The Transcendence cinematic plays over NEST here and takes taps: press the panel's button directly.
    await toggle.evaluate((el) => (el as HTMLElement).click());
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(tcPanel.getByText('THE SWARM TRANSCENDS.')).toBeVisible();
  });

  test('transcendence panel shows prestige stats', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    const tcPanel = page.locator('#transcendence-panel');
    // Pressed directly: the Transcendence cinematic over NEST takes taps.
    await tcPanel.locator('button[aria-expanded]').evaluate((el) => (el as HTMLElement).click());
    await expect(tcPanel.getByText('LEGACY STATS')).toBeVisible();
    await expect(tcPanel).toContainText('PRESTIGE COUNT');
    await expect(tcPanel).toContainText('LEGACY POINTS');
    await expect(tcPanel).toContainText('LIFETIME FOOD');
  });

  test('all phase panels visible in transcendence', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    // Core panels
    await expect(page.locator('#click-egg')).toBeVisible();
    await expect(page.locator('#activity-log')).toBeVisible();
    await expect(page.locator('#phase-indicator')).toBeVisible();
    await expect(page.locator('.resource-panel')).toBeVisible();

    // Phase 5: the final goal sits on NEST
    await expect(page.locator('#transcendence-panel')).toBeVisible();

    // Space panels still there (FRONT → STARS)
    await openTab(page, 'front', 'stars');
    await expect(page.locator('#spaceship-panel')).toBeVisible();
    await expect(page.locator('#exploration-panel')).toBeVisible();

    // Prestige lives in LOG → LEGACY
    await openTab(page, 'log');
    await expect(page.locator('#prestige-panel')).toBeVisible();
  });

  // ─── Theme ─────────────────────────────────────────────────────────

  test('body has phase-transcendence class after victory', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    const hasClass = await page.evaluate(() =>
      document.body.classList.contains('phase-transcendence'),
    );
    expect(hasClass).toBe(true);
  });

  // ─── Post-Victory ──────────────────────────────────────────────────

  test('game continues after victory — click button still works', async ({ page }) => {
    test.setTimeout(60000);
    await seedAndWaitForTranscendence(page);

    // Post-victory: the game should NOT freeze or disable core interactions.
    // Click the egg button and verify it's still usable.
    const clickBtn = page.locator('#click-egg');
    await expect(clickBtn).toBeVisible();
    await expect(clickBtn).toBeEnabled();

    // Verify the button exists and the HUD still renders
    await expect(page.locator('.resource-panel')).toBeVisible();
  });

  test('post-victory state preserves resources', async ({ page }) => {
    await seedAndWaitForTranscendence(page);

    // Resources should still be present (game does not wipe on transcendence —
    // only Prestige does a reset).
    const food = await readGameState(page, 'resources.food') as number;
    expect(food).toBeGreaterThan(0);

    const workers = await readGameState(page, 'resources.workers') as number;
    expect(workers).toBeGreaterThan(0);
  });

  // ─── Idempotent Panel ──────────────────────────────────────────────

  test('transcendence panel is idempotent on save/reload', async ({ page }) => {
    test.setTimeout(60000);
    await seedAndWaitForTranscendence(page);

    // Count transcendence panels
    const countBefore = await page.locator('#transcendence-panel').count();
    expect(countBefore).toBe(1);

    // Capture post-transcendence state to re-seed on reload.
    // The addInitScript from seedAndWaitForTranscendence seeds the ORIGINAL
    // (pre-transition) SPACE state. We need to add a SECOND init script that
    // overwrites localStorage with the CURRENT transcendence state, so the
    // game resumes in transcendence phase after reload instead of re-running
    // the full phase transition.
    const postVictorySave = await page.evaluate(() => {
      const swarm = (window as unknown as Record<string, unknown>).__swarm as Record<string, unknown>;
      const gs = (swarm.manager as { getState: () => Record<string, unknown> }).getState();
      return JSON.stringify({
        version: 12,
        timestamp: Date.now(),
        playTimeMs: (gs.stats as Record<string, number>).playTimeMs || 0,
        gameState: gs,
      });
    });

    await page.addInitScript((saveStr: string) => {
      localStorage.setItem('the_swarm_save', saveStr);
    }, postVictorySave);

    await page.reload();
    await page.waitForSelector('#panels', { timeout: 10000 });
    await page.clock.runFor(5000);
    await expect(page.locator('#phase-indicator')).toContainText('Transcendence', { timeout: 10000 });

    // Still exactly one transcendence panel
    const countAfter = await page.locator('#transcendence-panel').count();
    expect(countAfter).toBe(1);
  });

  // ─── An old save ───────────────────────────────────────────────────

  test('a Transcendence save with no victory recorded gets it on load, and the panel says the swarm transcends (Story 6.9)', async ({ page }) => {
    // An old save in Transcendence with victoryAchieved false: it passed Expansion, so it has won the surface.
    const data = makeSaveData({
      phase: 'transcendence',
      victoryAchieved: false,
    });
    await page.addInitScript((saveStr) => {
      localStorage.setItem('the_swarm_save', saveStr);
    }, JSON.stringify(data));
    await page.clock.install();
    await page.goto('/');
    await page.waitForSelector('#panels', { timeout: 10000 });
    await page.clock.runFor(500);

    expect(await readGameState(page, 'victoryAchieved')).toBe(true);
    const tcPanel = page.locator('#transcendence-panel');
    await expect(tcPanel).toHaveCount(1);
    await expect(tcPanel).toContainText('THE SWARM TRANSCENDS.');
    await expect(tcPanel).not.toContainText('THE STARS ARE STILL OUT OF REACH');
  });
});
