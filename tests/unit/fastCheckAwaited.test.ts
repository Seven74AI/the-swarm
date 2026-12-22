// @vitest-environment node
/**
 * fast-check 5 made `fc.assert` and `fc.sample` always return a Promise: a failing
 * property only rejects it. An un-awaited call therefore lets a broken invariant
 * pass its test. Invariant: every `fc.assert(` / `fc.sample(` in the test suite is
 * awaited, and every file uses the namespace import (v5 has no default export).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TESTS = join(ROOT, 'tests');
const THIS_FILE = fileURLToPath(import.meta.url);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : walk(path);
    return /\.tsx?$/.test(name) && path !== THIS_FILE ? [path] : [];
  });
}

const files = walk(TESTS)
  .map((path) => ({ path, rel: relative(ROOT, path), src: readFileSync(path, 'utf8') }))
  .filter((f) => f.src.includes("from 'fast-check'"));

describe('fast-check usage (v5)', () => {
  it('finds the property-based test files', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('awaits every fc.assert and fc.sample call', () => {
    const unawaited = files.flatMap(({ rel, src }) =>
      src
        .split('\n')
        .map((line, i) => ({ line, at: `${rel}:${i + 1}` }))
        .filter(({ line }) => /\bfc\.(assert|sample)\(/.test(line) && !/\bawait\s+fc\.(assert|sample)\(/.test(line))
        .map(({ at }) => at),
    );
    expect(unawaited).toEqual([]);
  });

  it('imports fast-check as a namespace', () => {
    const defaultImports = files.filter(({ src }) => /import\s+fc\s+from\s+'fast-check'/.test(src)).map((f) => f.rel);
    expect(defaultImports).toEqual([]);
  });
});
