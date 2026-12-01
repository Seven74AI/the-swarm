import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Story 12.1 (#637): `pnpm ux:audit`, the mobile layout audit. Its own config and
 * test folder (`tests/audit/`), outside `tests/e2e/`, so CI never runs it. It
 * reuses the E2E bundle server. Output (screenshots, report) goes to the
 * git-ignored `ux-audit-output/`.
 */
export default defineConfig({
  testDir: './tests/audit',
  fullyParallel: true,
  retries: 0,
  reporter: 'line',
  globalSetup: './tests/audit/setup.ts',
  globalTeardown: './tests/audit/report.ts',
  // The same browser flags as the E2E projects (playwright.config.ts: containers run Chromium unsandboxed).
  use: { baseURL: base.use?.baseURL, trace: 'off', launchOptions: { args: ['--disable-gpu', '--no-sandbox', '--disable-setuid-sandbox'] } },
  webServer: base.webServer,
});
