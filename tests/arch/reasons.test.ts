/**
 * Story 12.3 (#639): every disabled reason the UI shows starts with `needs`,
 * `no` or `at`, and `NOT ENOUGH RESOURCES` (which never said which resource) is
 * gone. Scans the literal reasons passed to `disabled`, `addDisabled` and
 * `removeDisabled` in `src/ui`; computed reasons come from the copy table,
 * tested in `tests/unit/data/refusals.test.ts`.
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { listSources, strip } from './scan';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const sources = listSources(join(ROOT, 'src'));
const PREFIX = /^(needs|no|at)\b/;

describe('disabled reasons (Story 12.3)', () => {
  it('every literal reason passed to a disabled prop starts with needs, no or at', () => {
    const bad: string[] = [];
    for (const f of sources.filter((s) => s.rel.startsWith('ui/') && s.rel.endsWith('.tsx'))) {
      const { noComments } = strip(f.text);
      const re = /\b(?:disabled|addDisabled|removeDisabled)=(?:"([^"]*)"|\{([^}]*)\})/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(noComments))) {
        // In an expression, a literal compared (`=== 'locked'`) or passed as a copy argument (`resource: 'food'`, `what: '…'`) is not a reason; a ternary's branches are.
        const literals =
          m[1] !== undefined
            ? [m[1]]
            : [...(m[2] ?? '').matchAll(/(===|!==|\b(?:resource|what)\s*:)?\s*(?:'([^']*)'|"([^"]*)")/g)].filter((x) => x[1] === undefined).map((x) => x[2] ?? x[3]);
        for (const l of literals) if (l !== 'true' && !PREFIX.test(l)) bad.push(`${f.rel}: "${l}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('NOT ENOUGH RESOURCES is gone from src/', () => {
    expect(sources.filter((s) => s.text.includes('NOT ENOUGH RESOURCES')).map((s) => s.rel)).toEqual([]);
  });
});
