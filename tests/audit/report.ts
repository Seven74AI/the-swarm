import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { assignThemes, type SetupFinding } from '../layout/checks';

/**
 * Story 12.1: the audit's teardown. Reads every test's raw findings, assigns the
 * audit's themes (`assignThemes`) and writes `ux-audit-output/report.md` (counts
 * per theme, then each finding) and `findings.json`.
 */
const OUT = 'ux-audit-output';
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
  const raw = join(OUT, 'raw');
  if (!existsSync(raw)) return;
  const all: SetupFinding[] = [];
  const failures: string[] = [];
  for (const f of readdirSync(raw).filter((n) => n.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(join(raw, f), 'utf8')) as { findings: SetupFinding[]; failures: string[] };
    all.push(...data.findings);
    failures.push(...data.failures);
  }
  const themed = assignThemes(all);
  const counts = new Map<number, number>();
  for (const t of themed) counts.set(t.theme, (counts.get(t.theme) ?? 0) + 1);
  const lines = ['# pnpm ux:audit', '', `${themed.length} findings.`, '', '| Theme | Findings |', '|---|---|'];
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) lines.push(`| ${n}. ${THEMES[n]} | ${counts.get(n) ?? 0} |`);
  if (failures.length) lines.push('', `## Views that could not be captured (${failures.length})`, '', ...failures.map((f) => `- ${f}`));
  lines.push('', '## Findings', '', '| Theme | Check | Phase | View | Width | Text | Hook | Detail |', '|---|---|---|---|---|---|---|---|');
  const cell = (s: string) => s.replace(/\|/g, '\\|');
  for (const t of [...themed].sort((a, b) => a.theme - b.theme || a.phase.localeCompare(b.phase) || a.view.localeCompare(b.view))) {
    lines.push(`| ${t.theme} | ${t.check} | ${t.phase} | ${t.view} | ${t.width} | ${t.scale} % | \`${cell(t.hook)}\` | ${cell(t.detail)} ${t.text ? `("${cell(t.text)}")` : ''} |`);
  }
  writeFileSync(join(OUT, 'report.md'), `${lines.join('\n')}\n`);
  writeFileSync(join(OUT, 'findings.json'), JSON.stringify(themed, null, 1));
  console.log(`ux:audit: ${themed.length} findings; ${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `theme ${n}: ${counts.get(n) ?? 0}`).join(', ')}. Report: ${OUT}/report.md`);
}
