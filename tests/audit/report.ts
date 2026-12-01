import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assignThemes, type SetupFinding } from '../layout/checks';
import { OUT, SCALES, SETUPS, rawFile, type RawResult } from './layout';
import { PHASES } from './seeds';

/**
 * Story 12.1: the audit's teardown. Reads every test's raw findings, assigns the
 * audit's themes (`assignThemes`, which needs the views captured at 100 %) and
 * writes `ux-audit-output/report.md` (counts per theme, then each finding) and
 * `findings.json`. A setup with no raw file, or a corrupt one, is listed, never
 * silently dropped.
 */
const THEMES: Record<number, string> = {
  1: '200 % text',
  2: 'Sheets hide their actions',
  3: 'Disabled reasons',
  4: 'Automation rows',
  5: 'Scene labels overlap',
  6: 'Other layout problems',
  7: 'Small tap targets',
  8: 'Tiny text',
};

export default function report(): void {
  const all: SetupFinding[] = [];
  const failures: string[] = [];
  const missing: string[] = [];
  const captured100 = new Set<string>();
  for (const phase of PHASES) {
    for (const { width } of SETUPS) {
      for (const scale of SCALES) {
        const file = rawFile(phase, width, scale);
        if (!existsSync(file)) {
          missing.push(`${phase} at ${width} px, ${scale} %: no results`);
          continue;
        }
        try {
          const data = JSON.parse(readFileSync(file, 'utf8')) as RawResult;
          all.push(...data.findings);
          failures.push(...data.failures);
          if (scale === 100) for (const v of data.captured) captured100.add(`${phase}|${v}|${width}`);
        } catch (e) {
          missing.push(`${phase} at ${width} px, ${scale} %: unreadable results (${String(e).split('\n')[0]})`);
        }
      }
    }
  }
  const themed = assignThemes(all, captured100);
  const counts = new Map<number, number>();
  for (const t of themed) counts.set(t.theme, (counts.get(t.theme) ?? 0) + 1);
  const lines = ['# pnpm ux:audit', '', `${themed.length} findings.`, '', '| Theme | Findings |', '|---|---|'];
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) lines.push(`| ${n}. ${THEMES[n]} | ${counts.get(n) ?? 0} |`);
  if (missing.length) lines.push('', `## Setups missing from this report (${missing.length})`, '', ...missing.map((m) => `- ${m}`));
  if (failures.length) lines.push('', `## Views not captured, or captured unsettled (${failures.length})`, '', ...failures.map((f) => `- ${f}`));
  lines.push('', '## Findings', '', '| Theme | Check | Phase | View | Width | Text | Hook | Detail |', '|---|---|---|---|---|---|---|---|');
  const cell = (s: string) => s.replace(/\|/g, '\\|');
  for (const t of [...themed].sort((a, b) => a.theme - b.theme || a.phase.localeCompare(b.phase) || a.view.localeCompare(b.view))) {
    lines.push(`| ${t.theme} | ${t.check} | ${t.phase} | ${t.view} | ${t.width} | ${t.scale} % | \`${cell(t.hook)}\` | ${cell(t.detail)} ${t.text ? `("${cell(t.text)}")` : ''} |`);
  }
  writeFileSync(join(OUT, 'report.md'), `${lines.join('\n')}\n`);
  writeFileSync(join(OUT, 'findings.json'), JSON.stringify(themed, null, 1));
  const summary = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `theme ${n}: ${counts.get(n) ?? 0}`).join(', ');
  console.log(`ux:audit: ${themed.length} findings; ${summary}. ${missing.length} setups missing, ${failures.length} views not clean. Report: ${OUT}/report.md`);
}
