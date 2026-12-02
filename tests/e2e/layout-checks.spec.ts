import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONTROL_ROW_SELECTORS, measureLayout, runChecks, type CheckId } from '../layout/checks';

/**
 * Story 12.1 (#637): the in-page measuring feeds every layout check. The harness
 * page holds one element per check that must be reported, and a clean panel
 * nothing in it may trip. The checks themselves are unit-tested over box fixtures
 * (`tests/unit/layout/checks.test.ts`).
 */
const HARNESS = readFileSync(fileURLToPath(new URL('./harness/layout-checks.html', import.meta.url)), 'utf8');

test('the measuring feeds every check, and a clean panel trips none (Story 12.1)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.setContent(HARNESS);
  const expected = await page.locator('[data-expect]').evaluateAll((els) => els.map((el) => ({ check: el.getAttribute('data-expect') as CheckId, case: el.getAttribute('data-case') })));
  const findings = runChecks(await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] }));
  for (const e of expected) {
    // With a case, the check must fire on that element (its hook names it); the page-level ones just fire.
    const hit = findings.some((f) => f.check === e.check && (e.case === null || f.hook.includes(`data-case="${e.case}"`)));
    expect(hit, `${e.check}${e.case ? ` on [data-case="${e.case}"]` : ''} is reported`).toBe(true);
  }
  // The clean panel is never named by a finding, as the element or as the one it overlaps.
  const named = (s: string) => s.includes('NO FREE WORKERS') || /\[−\]|\[\+\]|"75"/.test(s);
  const clean = findings.filter((f) => named(f.text) || named(f.detail) || f.text === '75' || f.text.includes('TALL REACHABLE') || f.text.includes('STACKED') || f.text.includes('SHORT'));
  expect(clean.map((f) => `${f.check}: ${f.hook} ${f.detail}`)).toEqual([]);
});
