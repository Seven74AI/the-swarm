/**
 * Story 12.1 (#637): the layout checks are pure functions over measured boxes and
 * text. Each has a fixture that must trigger it and one that must not; the theme
 * table maps findings as the audit did. Vitest has no layout, so the in-page
 * measuring is proven by the harness spec (`tests/e2e/layout-checks.spec.ts`).
 */
import { describe, it, expect } from 'vitest';
import {
  assignThemes,
  checkBrokenWords,
  checkClippedText,
  checkContentHeight,
  checkOverflow,
  checkOverlaps,
  checkSheetButtons,
  checkSmallTargets,
  checkTallRows,
  checkTinyText,
  runChecks,
  MIN_TARGET_PX,
  type BoxM,
  type CheckId,
  type Measurement,
  type SetupFinding,
  type Where,
} from '../../layout/checks';

const W: Where = { hook: 'div', text: 'x', inAutomation: false, disabledReason: false, inScene: false, layer: 'base', band: null, offScreen: false };

function page(over: Partial<Measurement> = {}): Measurement {
  return {
    viewport: { width: 360, height: 640 },
    rootFontPx: 16,
    scrollWidth: 360,
    tab: 'nest',
    contentHeight: 640,
    words: [],
    clips: [],
    targets: [],
    boxes: [],
    rows: [],
    sheetButtons: [],
    texts: [],
    ...over,
  };
}

const box = (id: number, rect: BoxM['rects'][number], over: Partial<BoxM> = {}): BoxM => ({ ...W, id, kind: 'control', rects: [rect], ancestorIds: [], ...over });

describe('the layout checks (Story 12.1)', () => {
  it('a clean page has no finding', () => {
    expect(runChecks(page())).toEqual([]);
  });

  // Story 12.10: the CI spec runs `runChecks`, so a check dropped from it would pass silently there.
  it('runChecks runs every check: a page failing each one reports each one', () => {
    const all = runChecks(
      page({
        scrollWidth: 400,
        tab: 'build',
        contentHeight: 100,
        words: [{ ...W, word: 'KEPLER', lines: 2, unbrokenWidth: 50, lineBoxWidth: 300 }],
        clips: [{ ...W, overX: 20, overY: 0 }],
        targets: [{ ...W, width: 13, height: 13 }],
        boxes: [box(0, { left: 0, top: 0, right: 100, bottom: 20 }), box(1, { left: 50, top: 0, right: 150, bottom: 20 })],
        rows: [{ ...W, height: 300, lineHeight: 20 }],
        sheetButtons: [{ ...W, inViewport: false, reachable: false }],
        texts: [{ ...W, fontSize: 7 }],
      }),
    );
    const ids: CheckId[] = ['overflow', 'broken-word', 'clipped-text', 'small-target', 'overlap', 'tall-row', 'sheet-button', 'content-height', 'tiny-text'];
    expect([...new Set(all.map((f) => f.check))].sort()).toEqual([...ids].sort());
  });

  it('overflow: only when the page scrolls sideways', () => {
    expect(checkOverflow(page({ scrollWidth: 400 }))).toHaveLength(1);
    expect(checkOverflow(page({ scrollWidth: 361 }))).toHaveLength(0);
  });

  it('broken-word: a word on two lines that would fit its line box; not one longer than its line', () => {
    const word = { ...W, word: 'workers', lines: 2, unbrokenWidth: 70, lineBoxWidth: 200 };
    expect(checkBrokenWords(page({ words: [word] }))).toHaveLength(1);
    expect(checkBrokenWords(page({ words: [{ ...word, lineBoxWidth: 50 }] }))).toHaveLength(0);
    expect(checkBrokenWords(page({ words: [{ ...word, lines: 1 }] }))).toHaveLength(0);
  });

  it('clipped-text: overflow past the box, not a rounding pixel', () => {
    expect(checkClippedText(page({ clips: [{ ...W, overX: 12, overY: 0 }] }))).toHaveLength(1);
    expect(checkClippedText(page({ clips: [{ ...W, overX: 0.5, overY: 1 }] }))).toHaveLength(0);
  });

  it('small-target: under 44 px either way; half a pixel of rounding passes', () => {
    expect(checkSmallTargets(page({ targets: [{ ...W, width: 13, height: 13 }] }))).toHaveLength(1);
    expect(checkSmallTargets(page({ targets: [{ ...W, width: 200, height: 30 }] }))).toHaveLength(1);
    expect(checkSmallTargets(page({ targets: [{ ...W, width: MIN_TARGET_PX - 0.1, height: MIN_TARGET_PX }] }))).toHaveLength(0);
  });

  it('overlap: two boxes in one layer; never an ancestor, another layer, a box off screen or a touch', () => {
    const a = box(0, { left: 0, top: 0, right: 100, bottom: 40 });
    const b = box(1, { left: 50, top: 10, right: 150, bottom: 50 });
    expect(checkOverlaps(page({ boxes: [a, b] }))).toHaveLength(1);
    expect(checkOverlaps(page({ boxes: [a, { ...b, ancestorIds: [0] }] }))).toHaveLength(0);
    expect(checkOverlaps(page({ boxes: [a, { ...b, layer: 'peek' }] }))).toHaveLength(0);
    // The primary zone covers content scrolling under it by design.
    expect(checkOverlaps(page({ boxes: [a, { ...b, band: '[data-primary-zone]' }] }))).toHaveLength(0);
    expect(checkOverlaps(page({ boxes: [{ ...a, band: '[data-tab-bar]' }, { ...b, band: '[data-tab-bar]' }] }))).toHaveLength(1);
    expect(checkOverlaps(page({ boxes: [a, { ...b, offScreen: true }] }))).toHaveLength(0);
    expect(checkOverlaps(page({ boxes: [a, { ...b, rects: [{ left: 98, top: 0, right: 150, bottom: 40 }] }] }))).toHaveLength(0);
  });

  it('overlap: a wrapped run is its line boxes, so a sibling on the gap of its lines does not overlap it', () => {
    // A run on two lines: the end of line 1 and the start of line 2. Its union would cover the sibling.
    const run = box(0, { left: 200, top: 0, right: 340, bottom: 20 }, { kind: 'text', rects: [{ left: 200, top: 0, right: 340, bottom: 20 }, { left: 0, top: 20, right: 60, bottom: 40 }] });
    const sibling = box(1, { left: 80, top: 20, right: 180, bottom: 40 }, { kind: 'text' });
    expect(checkOverlaps(page({ boxes: [run, sibling] }))).toHaveLength(0);
    expect(checkOverlaps(page({ boxes: [run, { ...sibling, rects: [{ left: 40, top: 20, right: 120, bottom: 40 }] }] }))).toHaveLength(1);
  });

  it('tall-row: taller than two line boxes plus a target', () => {
    expect(checkTallRows(page({ rows: [{ ...W, height: 148, lineHeight: 20 }] }))).toHaveLength(1);
    expect(checkTallRows(page({ rows: [{ ...W, height: 84, lineHeight: 20 }] }))).toHaveLength(0);
  });

  it('sheet-button: off screen and not reachable by scrolling the sheet', () => {
    expect(checkSheetButtons(page({ sheetButtons: [{ ...W, inViewport: false, reachable: false }] }))).toHaveLength(1);
    expect(checkSheetButtons(page({ sheetButtons: [{ ...W, inViewport: false, reachable: true }] }))).toHaveLength(0);
    expect(checkSheetButtons(page({ sheetButtons: [{ ...W, inViewport: true, reachable: false }] }))).toHaveLength(0);
  });

  it('content-height: under half the viewport, only on WRKR, BUILD, LOG and FRONT', () => {
    expect(checkContentHeight(page({ tab: 'build', contentHeight: 138, viewport: { width: 320, height: 568 } }))).toHaveLength(1);
    expect(checkContentHeight(page({ tab: 'build', contentHeight: 300, viewport: { width: 320, height: 568 } }))).toHaveLength(0);
    expect(checkContentHeight(page({ tab: 'nest', contentHeight: 100 }))).toHaveLength(0);
  });

  it('tiny-text: under 12 px at the user’s text size (it scales with the root)', () => {
    expect(checkTinyText(page({ texts: [{ ...W, fontSize: 7 }] }))).toHaveLength(1);
    expect(checkTinyText(page({ texts: [{ ...W, fontSize: 12 }] }))).toHaveLength(0);
    expect(checkTinyText(page({ rootFontPx: 32, texts: [{ ...W, fontSize: 20 }] }))).toHaveLength(1);
  });

  it('nothing off screen (under a band, clipped out, covered by a sheet) is reported', () => {
    const under = { ...W, offScreen: true };
    const m = page({
      words: [{ ...under, word: 'ab', lines: 2, unbrokenWidth: 10, lineBoxWidth: 100 }],
      clips: [{ ...under, overX: 20, overY: 0 }],
      targets: [{ ...under, width: 10, height: 10 }],
      rows: [{ ...under, height: 400, lineHeight: 20 }],
      texts: [{ ...under, fontSize: 6 }],
      boxes: [box(0, { left: 0, top: 0, right: 100, bottom: 40 }, { offScreen: true }), box(1, { left: 0, top: 0, right: 100, bottom: 40 })],
    });
    expect(runChecks(m)).toEqual([]);
  });
});

describe('the theme table (Story 12.1)', () => {
  const f = (over: Partial<SetupFinding>): SetupFinding => ({
    check: 'broken-word',
    hook: 'h',
    text: 't',
    detail: '',
    where: { inAutomation: false, disabledReason: false, inScene: false, layer: 'base' },
    phase: 'colony',
    view: 'wrkr',
    width: 360,
    scale: 100,
    ...over,
  });

  it('maps each finding in the spec’s order, first match wins', () => {
    const themed = assignThemes([
      f({ where: { inAutomation: true, disabledReason: true, inScene: false, layer: 'base' } }),
      f({ hook: 'r', where: { inAutomation: false, disabledReason: true, inScene: false, layer: 'base' } }),
      f({ check: 'overlap', hook: 's', where: { inAutomation: false, disabledReason: false, inScene: true, layer: 'base' } }),
      f({ check: 'sheet-button', hook: 'b' }),
      f({ check: 'small-target', hook: 'c' }),
      f({ check: 'tiny-text', hook: 'd' }),
      f({ check: 'clipped-text', hook: 'e' }),
    ]);
    expect(themed.map((t) => t.theme)).toEqual([4, 3, 5, 2, 7, 8, 6]);
  });

  it('a finding at 200 % with no twin at 100 % is theme 1; with a twin it keeps its theme', () => {
    const only200 = f({ hook: 'x', scale: 200 });
    const twin100 = f({ hook: 'y', scale: 100 });
    const twin200 = f({ hook: 'y', scale: 200 });
    const themed = assignThemes([only200, twin100, twin200]);
    expect(themed.map((t) => t.theme)).toEqual([1, 6, 6]);
  });

  it('theme 1 comes before small targets and tiny text, as the spec lists it', () => {
    const themed = assignThemes([f({ check: 'small-target', scale: 200 }), f({ check: 'tiny-text', hook: 'z', scale: 200 })]);
    expect(themed.map((t) => t.theme)).toEqual([1, 1]);
  });

  it('a 200 % finding whose 100 % view failed to capture is never theme 1', () => {
    const captured = new Set<string>(); // the 100 % view of colony|wrkr|360 failed
    expect(assignThemes([f({ hook: 'x', scale: 200 })], captured)[0].theme).toBe(6);
    expect(assignThemes([f({ hook: 'x', scale: 200 })], new Set(['colony|wrkr|360']))[0].theme).toBe(1);
  });
});
