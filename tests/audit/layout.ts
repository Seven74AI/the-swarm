import { join } from 'node:path';
import type { SetupFinding } from '../layout/checks';

/** Story 12.1: what `pnpm ux:audit` runs and where it writes (shared by the spec, setup and report). */
export const OUT = 'ux-audit-output';
export const SETUPS = [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 412, height: 915 },
] as const;
export const SCALES = [100, 200] as const;

/** One test's raw output: the views it captured, its findings and what failed. */
export interface RawResult {
  readonly phase: string;
  readonly width: number;
  readonly scale: number;
  readonly captured: string[];
  readonly findings: SetupFinding[];
  readonly failures: string[];
}

export const rawFile = (phase: string, width: number, scale: number): string => join(OUT, 'raw', `${phase}-${width}-${scale}.json`);
