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
  const expected = await page.locator('[data-expect]').evaluateAll((els) => els.map((el) => el.getAttribute('data-expect')!));
  const findings = runChecks(await page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] }));
  const found = new Set(findings.map((f) => f.check));
  for (const check of expected as CheckId[]) expect(found, `the harness's ${check} element is reported`).toContain(check);
  // The clean panel's controls and text are never named by a finding.
  const clean = findings.filter((f) => f.text.includes('NO FREE WORKERS') || f.text === '[−]' || f.text === '[+]' || f.text === '75');
  expect(clean.map((f) => `${f.check}: ${f.hook} ${f.detail}`)).toEqual([]);
});
