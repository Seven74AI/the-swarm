import type { Browser, Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { CONTROL_ROW_SELECTORS, measureLayout, runChecks, type Finding } from './checks';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { openTab, type View } from '../audit/views';

/**
 * One view captured for the layout checks (Story 12.1's audit, Story 12.10's CI
 * spec): a fresh touch context seeded with the phase's save, the view opened,
 * then every screenful of the shell's content pane measured and checked. Game time
 * is frozen (`page.clock`), so a capture doesn't drift while it is measured.
 */

export interface CaptureSetup {
  readonly width: number;
  readonly height: number;
  /** Text size, in % of the default (200 % is a 32 px root, as `text-reflow.spec.ts`). */
  readonly scale: 100 | 200;
}

export interface Capture {
  /** Findings at every scroll stop, one per finding (the same finding at two stops is one). */
  readonly findings: Finding[];
  /** What didn't settle before measuring (the capture still counts). */
  readonly notes: string[];
}

/** The same finding at two scroll stops is one finding; an overlap keeps its partner. */
export const findingKey = (f: Finding): string => `${f.check}|${f.hook}|${f.text}|${f.check === 'overlap' ? f.detail.split(' by ')[0] : ''}`;

/** Wait for `fn`; a timeout is noted (the capture may be mid-transition), not swallowed. */
async function settle(page: Page, fn: () => boolean, what: string, notes: string[]): Promise<void> {
  await page.waitForFunction(fn, null, { timeout: 8000 }).catch(() => notes.push(`${what} did not settle`));
}

/**
 * Capture `view` of `phase` at `setup`. `onStop` runs at each scroll stop before
 * measuring (the audit takes its screenshot there). Throws when the view can't be
 * opened: a view that can't be reached is itself a failure.
 */
export async function captureView(
  browser: Browser,
  phase: AuditPhase,
  view: View,
  setup: CaptureSetup,
  saveVersion: number,
  onStop?: (page: Page, stop: number) => Promise<void>,
): Promise<Capture> {
  const notes: string[] = [];
  const context = await browser.newContext({ viewport: { width: setup.width, height: setup.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    const text = JSON.stringify({ version: saveVersion, timestamp: Date.now(), playTimeMs: 0, gameState: view.seed ?? SEEDS[phase] });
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
      [text, HOME_HINT_KEY, setup.scale === 200 ? 32 : 0] as [string, string, number],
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
    const findings: Finding[] = [];
    for (const [i, y] of stops.entries()) {
      await page.evaluate((top) => document.querySelector('[data-shell-scroll]')?.scrollTo({ top, behavior: 'instant' }), y);
      await page.clock.runFor(50); // a frame for anything that follows the scroll
      await onStop?.(page, i);
      const m = await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] });
      for (const f of runChecks(m)) {
        const k = findingKey(f);
        if (seen.has(k)) continue;
        seen.add(k);
        findings.push(f);
      }
    }
    return { findings, notes };
  } finally {
    // A close that fails must not hide why the capture failed.
    await context.close().catch(() => undefined);
  }
}
