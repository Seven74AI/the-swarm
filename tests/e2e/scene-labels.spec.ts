import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { PHASES, SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';

/**
 * Story 12.6 (#642, UX-DR57, #491): the nest scene's labels never cover a
 * control. In every phase at 320, 360 and 412 px, at 100 % and 200 % text,
 * with a full nest, larvae waiting and (from Colony on) an intruder: no chamber
 * label overlaps LAY EGG (`#click-egg`), the intruder or the other label, and
 * above 28 columns every label placed on the drawing has its plate inside the
 * scene. A label that doesn't fit is in the line under the scene, never gone.
 */

const INTRUDER = { kind: 'beetle', msLeft: 600_000, carry: 0, taken: 0, chaseMs: 0 };

async function open(page: Page, phase: AuditPhase, width: number, rootPx: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  const gameState = { ...SEEDS[phase], ...(phase === 'egg_laying' ? {} : { intruder: INTRUDER }) };
  await page.addInitScript(
    ([save, hintKey, px]: [string, string, number]) => {
      localStorage.setItem('the_swarm_save', save);
      localStorage.setItem('the_swarm_onboarding', 'done');
      localStorage.setItem(hintKey, 'seen');
      const apply = () => document.documentElement?.style.setProperty('font-size', `${px}px`);
      apply();
      document.addEventListener('readystatechange', apply);
    },
    [JSON.stringify({ version: saveVersion(), timestamp: Date.now(), playTimeMs: 0, gameState }), HOME_HINT_KEY, rootPx] as [string, string, number],
  );
  await page.goto('/');
  await expect(page.locator('[data-scene="nest"]')).toBeVisible();
  // The placer runs after the scene's first draw and on resize: let it settle.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

interface Facts {
  overlaps: string[];
  outside: string[];
  chambers: string[];
  intruder: boolean;
  layEgg: boolean;
}

const facts = (page: Page) =>
  page.evaluate((): Facts => {
    const box = (el: Element) => el.getBoundingClientRect();
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const scene = document.querySelector('[data-scene="nest"]')!;
    const labels = [...scene.querySelectorAll<HTMLElement>('button[data-chamber]')];
    const others = [...scene.querySelectorAll<HTMLElement>('#click-egg, [data-intruder]')];
    const overlaps: string[] = [];
    for (const l of labels) {
      for (const o of others) if (hit(box(l), box(o))) overlaps.push(`${l.dataset.chamber} over ${o.id || o.dataset.intruder}`);
      for (const m of labels) if (m !== l && l.dataset.chamber! < m.dataset.chamber! && hit(box(l), box(m))) overlaps.push(`${l.dataset.chamber} over ${m.dataset.chamber}`);
    }
    const stage = box(scene.querySelector('.nest-stage')!);
    const outside = labels
      .filter((l) => !l.closest('[data-scene-line]'))
      .filter((l) => {
        const p = box(l.querySelector('.nest-chamber__plate')!);
        return p.left < stage.left - 0.5 || p.right > stage.right + 0.5 || p.top < stage.top - 0.5 || p.bottom > stage.bottom + 0.5;
      })
      .map((l) => l.dataset.chamber!);
    return {
      overlaps,
      outside,
      chambers: labels.map((l) => l.dataset.chamber!).sort(),
      intruder: scene.querySelector('[data-intruder]') !== null,
      layEgg: scene.querySelector('#click-egg') !== null,
    };
  });

for (const phase of PHASES) {
  for (const width of [320, 360, 412]) {
    for (const rootPx of [16, 32]) {
      test(`${phase} at ${width} px, ${rootPx === 16 ? 100 : 200} % text: no chamber label covers LAY EGG, the intruder or another label (Story 12.6)`, async ({ page }) => {
        await open(page, phase, width, rootPx);
        const f = await facts(page);
        // The scene under test holds what the check is about.
        expect(f.chambers, 'both chamber labels are there, on the drawing or in the line').toEqual(['brood', 'workers']);
        if (phase !== 'egg_laying') {
          expect(f.intruder, 'the intruder is in the nest').toBe(true);
          expect(f.layEgg, 'LAY EGG is on the queen').toBe(true);
        }
        expect(f.overlaps).toEqual([]);
        expect(f.outside, 'a placed label sits inside the scene').toEqual([]);
      });
    }
  }
}

test('a full nest labels the brood BROOD e·l, and FEED\'s reason is the brood line\'s reason line (Story 12.6)', async ({ page }) => {
  await open(page, 'colony', 360, 16);
  const brood = page.locator('[data-scene="nest"] button[data-chamber="brood"]');
  await expect(brood.locator('.nest-chamber__plate')).toHaveText(/^BROOD \d+\s·\s\d+$/);
  await expect(brood).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('[data-brood-feed] [data-reason][data-feed-reason]')).toHaveText('nest full');
});

test('on the narrow grid the chamber buttons sit in the line under the scene, and FEED works from there (Story 12.6)', async ({ page }) => {
  // 320 px at 200 % text is under 28 columns.
  await open(page, 'combat', 320, 32);
  const line = page.locator('[data-scene="nest"] [data-scene-line]');
  await expect(line.locator('button[data-chamber="brood"]')).toBeVisible();
  await expect(line.locator('button[data-chamber="workers"]')).toBeVisible();
  await expect(page.locator('[data-scene="nest"] .nest-stage button[data-chamber]')).toHaveCount(0);
  const b = await line.locator('button[data-chamber="workers"]').boundingBox();
  expect(b!.height).toBeGreaterThanOrEqual(44);
});
