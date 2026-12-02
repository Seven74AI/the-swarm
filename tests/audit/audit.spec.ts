import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SetupFinding } from '../layout/checks';
import { captureView } from '../layout/capture';
import { OUT, SCALES, SETUPS, rawFile, saveVersion, type RawResult } from './layout';
import { PHASES } from './seeds';
import { viewsFor } from './views';

/**
 * Story 12.1 (#637): `pnpm ux:audit`. Every phase, every tab, FRONT view and
 * seedable sheet, at 320×568, 360×640 and 412×915, each at 100 % and 200 % text
 * (root 32 px, as `text-reflow.spec.ts`), in a touch context with game time
 * frozen. Each test writes its raw findings after every view (a timeout loses
 * nothing measured); the teardown (`report.ts`) themes and counts them. Not CI:
 * the CI spec is `tests/e2e/layout-invariants.spec.ts` (Story 12.10), which shares
 * the capture (`tests/layout/capture.ts`).
 */

const SAVE_VERSION = saveVersion();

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
          try {
            const shot = (page: Page, i: number) => page.screenshot({ path: join(OUT, 'shots', `${id}${i ? `__s${i}` : ''}.png`) }).then(() => undefined);
            const { findings, notes } = await captureView(browser, phase, view, { width, height, scale }, SAVE_VERSION, shot);
            for (const f of findings) result.findings.push({ ...f, phase, view: view.name, width, scale } satisfies SetupFinding);
            result.captured.push(view.name);
            for (const n of notes) result.failures.push(`${id}: ${n} (captured anyway)`);
          } catch (e) {
            result.failures.push(`${id}: ${String(e).split('\n')[0]}`);
          } finally {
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
