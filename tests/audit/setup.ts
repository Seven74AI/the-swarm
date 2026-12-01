import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { OUT } from './layout';

/** Story 12.1: every audit run starts clean, so a report never folds in an earlier run's results. */
export default function setup(): void {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'raw'), { recursive: true });
  mkdirSync(join(OUT, 'shots'), { recursive: true });
}
