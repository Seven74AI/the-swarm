import { test, expect, type Page } from '@playwright/test';
import { HOME_HINT_KEY } from '../../src/platform/storage/durability';
import { automationBalance } from '../../src/data/balance/automation';
import { SEEDS, type AuditPhase } from '../audit/seeds';
import { saveVersion } from '../audit/layout';
import { openTab } from '../audit/views';

/**
 * Story 12.5 (#641, UX-DR56, #493): an automation rule reads as one sentence
 * button, `KEEP 20 IN THE BROOD ▸`, then `[AUTO]` at the row's end, with the
 * status line dim under it while AUTO is on. At 360 and 412 px at 100 % text
 * the row is one line plus the status line, whatever the target; at 320 px and
 * at 200 % text the sentence wraps at spaces only and `[AUTO]` stays at the end
 * of the first line; at 320 px the row is at most 3 lines with its status line,
 * and at 200 % text the sentence is at most 3 lines (2 from 412 px). The
 * sentence opens the rule sheet, a peek with the stepper, `[AUTO]` and DONE.
 */

const MAX = automationBalance.targets.maxTarget;
const ON_AT_MAX = {
  performed: { lay: 999, train: 999, scout: 999, warrior: 999 },
  targets: { lay: { target: MAX, on: true }, train: { target: MAX, on: true }, scout: { target: MAX, on: true }, warrior: { target: MAX, on: true } },
};

/** Where each row lives, by phase: Phase 1's lay row, the brood line's, train, scout and warrior. */
const PLACES: readonly { phase: AuditPhase; tab: string; segment?: string; verbs: readonly string[] }[] = [
  { phase: 'egg_laying', tab: 'nest', verbs: ['lay'] },
  { phase: 'colony', tab: 'nest', verbs: ['lay'] },
  { phase: 'combat', tab: 'front', segment: 'war', verbs: ['train'] },
  { phase: 'expansion', tab: 'front', segment: 'map', verbs: ['scout', 'warrior'] },
];

async function open(page: Page, phase: AuditPhase, width: number, rootPx: number, automation: object = ON_AT_MAX): Promise<void> {
  await page.setViewportSize({ width, height: 800 });
  const gameState = { ...SEEDS[phase], automation: { ...(SEEDS[phase].automation as object), ...automation } };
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
  await expect(page.locator('[data-shell]')).toBeVisible();
}

/** Phase 1 has no tab bar: NEST is the whole screen. */
async function go(page: Page, place: { phase: AuditPhase; tab: string; segment?: string }): Promise<void> {
  if (place.phase !== 'egg_laying') await openTab(page, place.tab, place.segment);
}

interface RowFacts {
  sentenceLines: number;
  statusLines: number;
  brokenWords: string[];
  lineHeight: number;
  autoTopGap: number;
  autoAfterSentence: boolean;
  overflowPx: number;
  text: string;
}

/** The row's sentence and status, measured as drawn: lines from text rects, words split across lines, where [AUTO] sits. */
const measureRow = (row: Element): RowFacts => {
  // Lines from the drawn text only: not the visually hidden separators (1 px) nor the room left for [AUTO].
  const linesOf = (el: Element | null): number => {
    if (!el) return 0;
    const tops: number[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement?.closest('.visually-hidden')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 0.5 && r.height >= 2 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
    }
    return tops.length;
  };
  const rule = row.querySelector('button[data-action="edit-automation"]')!;
  const auto = row.querySelector('button[data-action="toggle-automation"]')!;
  const brokenWords: string[] = [];
  const walker = document.createTreeWalker(rule, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(n.nodeValue ?? ''))) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const tops: number[] = [];
      for (const r of range.getClientRects()) if (r.width > 0.5 && !tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
      if (tops.length > 1) brokenWords.push(m[0]);
    }
  }
  const rr = rule.getBoundingClientRect();
  const ar = auto.getBoundingClientRect();
  // Text beside [AUTO]: a line whose middle is within [AUTO]'s height.
  let textRight = 0;
  const tw = document.createTreeWalker(rule, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) if (r.width > 0.5 && r.height >= 2 && (r.top + r.bottom) / 2 < ar.bottom) textRight = Math.max(textRight, r.right);
  }
  return {
    sentenceLines: linesOf(rule),
    statusLines: linesOf(row.querySelector('[data-automation-status]')),
    brokenWords,
    lineHeight: row.querySelector('.automation-row__line')!.getBoundingClientRect().height,
    autoTopGap: Math.abs(ar.top - rr.top),
    autoAfterSentence: ar.left >= textRight - 0.5 && ar.left >= rr.right - 0.5,
    overflowPx: (rule as HTMLElement).scrollWidth - (rule as HTMLElement).clientWidth,
    text: (rule as HTMLElement).innerText,
  };
};

async function facts(page: Page, verb: string): Promise<RowFacts> {
  const row = page.locator(`[data-automation="${verb}"]`);
  await row.scrollIntoViewIfNeeded();
  await expect(row.locator('[data-automation-status]')).toBeVisible();
  return row.evaluate(measureRow);
}

for (const place of PLACES) {
  for (const width of [360, 412]) {
    test(`${place.phase} ${place.verbs.join('+')}: one line plus the status line at ${width} px, 100 % text, target ${MAX} (Story 12.5)`, async ({ page }) => {
      await open(page, place.phase, width, 16);
      await go(page, place);
      for (const verb of place.verbs) {
        const f = await facts(page, verb);
        expect(f.text, verb).toContain(`KEEP ${MAX} `);
        expect(f.sentenceLines, `${verb}: the sentence is one line`).toBe(1);
        expect(f.lineHeight, `${verb}: the row is one 44 px line`).toBeLessThanOrEqual(44.5);
        expect(f.statusLines, `${verb}: one status line under it`).toBe(1);
        expect(f.overflowPx, `${verb}: the words stay inside the button`).toBeLessThanOrEqual(1);
      }
    });
  }
  for (const [width, rootPx] of [[320, 16], [320, 32], [360, 32], [412, 32]] as const) {
    test(`${place.phase} ${place.verbs.join('+')}: at ${width} px, ${rootPx === 16 ? 100 : 200} % text the sentence wraps at spaces, [AUTO] ends the first line, bounded lines (Story 12.5)`, async ({ page }) => {
      await open(page, place.phase, width, rootPx);
      await go(page, place);
      for (const verb of place.verbs) {
        const f = await facts(page, verb);
        expect(f.brokenWords, `${verb}: no word split across lines`).toEqual([]);
        expect(f.overflowPx, `${verb}: no word runs out of the button`).toBeLessThanOrEqual(1);
        expect(f.autoTopGap, `${verb}: [AUTO] on the sentence's first line`).toBeLessThan(2);
        expect(f.autoAfterSentence, `${verb}: [AUTO] after the sentence, never between its words`).toBe(true);
        if (rootPx === 16) expect(f.sentenceLines + f.statusLines, `${verb}: at most 3 lines with the status line`).toBeLessThanOrEqual(3);
        // Amended in the build: at 200 % text a block reason alone takes two lines, so the sentence is bounded on its own.
        else expect(f.sentenceLines, `${verb}: the sentence takes at most ${width >= 412 ? 2 : 3} lines`).toBeLessThanOrEqual(width >= 412 ? 2 : 3);
      }
    });
  }
}

test('Phase 1 at 360 px (#493): the brood automation row is one 44 px line plus its status line (Story 12.5)', async ({ page }) => {
  await open(page, 'egg_laying', 360, 16, { targets: { lay: { target: 20, on: true } } });
  const f = await facts(page, 'lay');
  expect(f.text).toMatch(/^KEEP 20 IN THE BROOD\s*▸$/);
  expect(f.lineHeight).toBeLessThanOrEqual(44.5);
  expect(f.statusLines).toBe(1);
});

test('on the brood line the rule sits on its own line under BROOD n EGGS · n LARVAE (Story 12.5)', async ({ page }) => {
  await open(page, 'colony', 360, 16);
  await openTab(page, 'nest');
  const counts = (await page.locator('[data-brood-feed] [data-brood-counts]').boundingBox())!;
  const row = (await page.locator('[data-brood-feed] [data-automation="lay"]').boundingBox())!;
  expect(row.y).toBeGreaterThanOrEqual(counts.y + counts.height - 1);
  // Its own line: it takes the line's width, not a share of the counts' line.
  const line = (await page.locator('[data-brood-feed]').boundingBox())!;
  expect(row.width).toBeGreaterThanOrEqual(line.width - 1);
});

test('the sentence opens the rule sheet: a step applies at once, [AUTO] toggles, DONE gives focus back (Story 12.5)', async ({ page }) => {
  await open(page, 'combat', 360, 16, { performed: { train: 999 }, targets: { train: { target: 20, on: false } } });
  await openTab(page, 'front', 'war');
  const sentence = page.locator('[data-automation="train"] button[data-action="edit-automation"]');
  await sentence.scrollIntoViewIfNeeded();
  await expect(sentence).toHaveText(/^KEEP 20 IN TRAINING\s*▸$/);
  await sentence.click();
  const sheet = page.locator('[data-sheet="peek"][data-automation-sheet="train"]');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[data-sheet-header]')).toBeFocused();
  await sheet.locator('[data-automation-target] [data-step="add"]').click();
  await expect(sentence).toHaveText(/^KEEP 21 IN TRAINING\s*▸$/);
  await sheet.locator('button[data-action="toggle-automation"]').click();
  await expect(page.locator('[data-automation="train"]')).toHaveAttribute('data-auto', 'on');
  await sheet.locator('[data-sheet-close]').click();
  await expect(sheet).toHaveCount(0);
  await expect(sentence).toBeFocused();
});
