import { test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { CONTROL_ROW_SELECTORS, measureLayout, runChecks, type SetupFinding } from '../layout/checks';
import { PHASES, SEEDS } from './seeds';
import { openTab, viewsFor } from './views';

/**
 * Story 12.1 (#637): `pnpm ux:audit`. Every phase, every tab, FRONT view and
 * seedable sheet, at 320×568, 360×640 and 412×915, each at 100 % and 200 % text
 * (root 32 px, as `text-reflow.spec.ts`), in a touch context with game time
 * frozen. Each test writes its raw findings; the teardown (`report.ts`) themes
 * and counts them. Not CI: Story 12.10 turns the checks into a CI spec.
 */
export const OUT = 'ux-audit-output';
/**
 * The current save version, so the seeds need no migration. Read from the source:
 * importing `SaveManager` pulls in the game's logger, which needs Vite's `import.meta.env`.
 */
const SAVE_VERSION = (() => {
  const m = /static readonly SAVE_VERSION = (\d+);/.exec(readFileSync('src/persistence/SaveManager.ts', 'utf8'));
  if (!m) throw new Error('SaveManager.SAVE_VERSION not found');
  return Number(m[1]);
})();
const SETUPS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 412, height: 915 },
] as const;
const SCALES = [100, 200] as const;

for (const phase of PHASES) {
  for (const { width, height } of SETUPS) {
    for (const scale of SCALES) {
      test(`${phase} at ${width}×${height}, ${scale} % text`, async ({ browser }) => {
        test.setTimeout(240_000);
        const findings: SetupFinding[] = [];
        const failures: string[] = [];
        for (const view of viewsFor(phase)) {
          const id = `${phase}__${view.name}__${width}__${scale}`;
          const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
          const page = await context.newPage();
          try {
            const save = JSON.stringify({ version: SAVE_VERSION, timestamp: Date.now(), playTimeMs: 0, gameState: view.seed ?? SEEDS[phase] });
            await page.addInitScript(
              ([text, hintKey, rootPx]: [string, string, number]) => {
                localStorage.setItem('the_swarm_save', text);
                localStorage.setItem('the_swarm_onboarding', 'done');
                localStorage.setItem('the_swarm_intro_seen', 'seen');
                localStorage.setItem(hintKey, 'seen');
                if (rootPx) {
                  const apply = () => document.documentElement?.style.setProperty('font-size', `${rootPx}px`);
                  apply();
                  document.addEventListener('readystatechange', apply);
                }
              },
              [save, HOME_HINT_KEY, scale === 200 ? 32 : 0] as [string, string, number],
            );
            await page.clock.install();
            await page.clock.pauseAt(Date.now() + 1000);
            await page.goto('/');
            await page.clock.runFor(500);
            await page.locator('[data-shell]').waitFor({ state: 'visible', timeout: 15_000 });
            await page.waitForFunction(() => [...document.querySelectorAll('.panel-revealed')].every((el) => el.getAnimations().every((a) => a.playState === 'finished')), null, { timeout: 8000 }).catch(() => {});
            if (view.tab) await openTab(page, view.tab, view.segment);
            if (view.act) await view.act(page);
            if (view.wait) await page.locator(view.wait).first().waitFor({ state: 'visible', timeout: 6000 });
            await page.clock.runFor(400);
            // CSS transitions (a sheet sliding in) run on real time, not the paused clock.
            await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
            await page.screenshot({ path: join(OUT, 'shots', `${id}.png`) });
            // Measure every screenful: scroll the shell's content pane a screen at a time
            // (content under a band is skipped, so content below the fold must be scrolled in).
            const seen = new Set<string>();
            const stops = await page.evaluate(() => {
              const el = document.querySelector('[data-shell-scroll]');
              if (!el) return [0];
              const step = Math.max(80, el.clientHeight * 0.6);
              const out: number[] = [];
              for (let y = 0; y < el.scrollHeight - el.clientHeight + step; y += step) out.push(Math.min(y, el.scrollHeight - el.clientHeight));
              return [...new Set(out)];
            });
            for (const y of stops) {
              await page.evaluate((top) => document.querySelector('[data-shell-scroll]')?.scrollTo({ top, behavior: 'instant' }), y);
              const m = await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] });
              for (const f of runChecks(m)) {
                const key = `${f.check}|${f.hook}|${f.text}`;
                if (seen.has(key)) continue;
                seen.add(key);
                findings.push({ ...f, phase, view: view.name, width, scale });
              }
            }
          } catch (e) {
            failures.push(`${id}: ${String(e).split('\n')[0]}`);
          }
          await context.close();
        }
        mkdirSync(join(OUT, 'raw'), { recursive: true });
        writeFileSync(join(OUT, 'raw', `${phase}-${width}-${scale}.json`), JSON.stringify({ findings, failures }));
      });
    }
  }
}

test.beforeAll(() => {
  mkdirSync(join(OUT, 'shots'), { recursive: true });
});
