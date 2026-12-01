import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { CONTROL_ROW_SELECTORS, measureLayout, runChecks, type Finding, type SetupFinding } from '../layout/checks';
import { OUT, SCALES, SETUPS, rawFile, type RawResult } from './layout';
import { PHASES, SEEDS } from './seeds';
import { openTab, viewsFor } from './views';

/**
 * Story 12.1 (#637): `pnpm ux:audit`. Every phase, every tab, FRONT view and
 * seedable sheet, at 320×568, 360×640 and 412×915, each at 100 % and 200 % text
 * (root 32 px, as `text-reflow.spec.ts`), in a touch context with game time
 * frozen. Each test writes its raw findings after every view (a timeout loses
 * nothing measured); the teardown (`report.ts`) themes and counts them. Not CI:
 * Story 12.10 turns the checks into a CI spec.
 */

/**
 * The current save version, so the seeds need no migration. Read from the source:
 * importing `SaveManager` pulls in the game's logger, which needs Vite's `import.meta.env`.
 */
const SAVE_VERSION = (() => {
  const m = /SAVE_VERSION\s*=\s*(\d+)/.exec(readFileSync(join(process.cwd(), 'src/persistence/SaveManager.ts'), 'utf8'));
  if (!m) throw new Error('SaveManager.SAVE_VERSION not found in src/persistence/SaveManager.ts');
  return Number(m[1]);
})();

/** The same finding at two scroll stops is one finding; an overlap keeps its partner. */
const keyOf = (f: Finding): string => `${f.check}|${f.hook}|${f.text}|${f.check === 'overlap' ? f.detail.split(' by ')[0] : ''}`;

/** Wait for `fn`; a timeout is noted (the capture may be mid-transition), not swallowed. */
async function settle(page: Page, fn: () => boolean, what: string, notes: string[]): Promise<void> {
  await page.waitForFunction(fn, null, { timeout: 8000 }).catch(() => notes.push(`${what} did not settle`));
}

for (const phase of PHASES) {
  for (const { width, height } of SETUPS) {
    for (const scale of SCALES) {
      test(`${phase} at ${width}×${height}, ${scale} % text`, async ({ browser }) => {
        test.setTimeout(600_000);
        const result: RawResult = { phase, width, scale, captured: [], findings: [], failures: [] };
        const save = () => writeFileSync(rawFile(phase, width, scale), JSON.stringify(result));
        save();
        for (const view of viewsFor(phase)) {
          const id = `${phase}__${view.name}__${width}__${scale}`;
          const notes: string[] = [];
          const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
          try {
            const page = await context.newPage();
            const text = JSON.stringify({ version: SAVE_VERSION, timestamp: Date.now(), playTimeMs: 0, gameState: view.seed ?? SEEDS[phase] });
            await page.addInitScript(
              ([t, hintKey, rootPx]: [string, string, number]) => {
                localStorage.setItem('the_swarm_save', t);
                localStorage.setItem('the_swarm_onboarding', 'done');
                localStorage.setItem('the_swarm_intro_seen', 'seen');
                localStorage.setItem(hintKey, 'seen');
                if (rootPx) {
                  const apply = () => document.documentElement?.style.setProperty('font-size', `${rootPx}px`);
                  apply();
                  document.addEventListener('readystatechange', apply);
                }
              },
              [text, HOME_HINT_KEY, scale === 200 ? 32 : 0] as [string, string, number],
            );
            await page.clock.install();
            await page.clock.pauseAt(Date.now() + 1000);
            await page.goto('/');
            await page.clock.runFor(500);
            await page.locator('[data-shell]').waitFor({ state: 'visible', timeout: 15_000 });
            await settle(page, () => [...document.querySelectorAll('.panel-revealed')].every((el) => el.getAnimations().every((a) => a.playState === 'finished')), 'panel reveals', notes);
            if (view.tab) await openTab(page, view.tab, view.segment);
            if (view.act) await view.act(page);
            if (view.wait) await page.locator(view.wait).first().waitFor({ state: 'visible', timeout: 6000 });
            await page.clock.runFor(400);
            // CSS transitions (a sheet sliding in) run on real time, not the paused clock.
            await settle(page, () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity), 'animations', notes);
            // Measure every screenful: scroll the shell's content pane a screen at a time
            // (content under a band is skipped, so content below the fold must be scrolled in).
            const stops = await page.evaluate(() => {
              const el = document.querySelector('[data-shell-scroll]');
              if (!el) return [0];
              const max = el.scrollHeight - el.clientHeight;
              const step = Math.max(80, el.clientHeight * 0.6);
              const out: number[] = [];
              for (let y = 0; y < max + step; y += step) out.push(Math.min(y, max));
              return [...new Set(out)];
            });
            const seen = new Set<string>();
            for (const [i, y] of stops.entries()) {
              await page.evaluate((top) => document.querySelector('[data-shell-scroll]')?.scrollTo({ top, behavior: 'instant' }), y);
              await page.clock.runFor(50); // a frame for anything that follows the scroll
              await page.screenshot({ path: join(OUT, 'shots', `${id}${i ? `__s${i}` : ''}.png`) });
              const m = await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] });
              for (const f of runChecks(m)) {
                const k = keyOf(f);
                if (seen.has(k)) continue;
                seen.add(k);
                result.findings.push({ ...f, phase, view: view.name, width, scale } satisfies SetupFinding);
              }
            }
            result.captured.push(view.name);
            for (const n of notes) result.failures.push(`${id}: ${n} (captured anyway)`);
          } catch (e) {
            result.failures.push(`${id}: ${String(e).split('\n')[0]}`);
          } finally {
            await context.close().catch(() => result.failures.push(`${id}: the context did not close`));
            save();
          }
        }
      });
    }
  }
}

test.beforeAll(() => {
  mkdirSync(join(OUT, 'shots'), { recursive: true });
  mkdirSync(join(OUT, 'raw'), { recursive: true });
});
