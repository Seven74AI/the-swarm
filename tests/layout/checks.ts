/**
 * Layout checks for phones (Story 12.1, Epic 12; shared with Story 12.10's CI spec).
 *
 * Two halves:
 * - `measureLayout()` runs in the page (`page.evaluate(measureLayout, options)`). It
 *   reads the DOM once and returns plain data: boxes, words, targets, rows, sheet
 *   buttons and band heights. It is self-contained: Playwright serialises it.
 * - The checks are pure functions over that data, so Vitest (jsdom, no layout) can
 *   test each one with box fixtures, and one Playwright harness page proves the
 *   measuring feeds them (`tests/e2e/layout-checks.spec.ts`).
 *
 * The eight checks (epics.md, Story 12.1):
 *   1 overflow       horizontal page overflow
 *   2 broken-word    a word laid out across two line boxes, when its unbroken width fits its line box
 *                    (the line its panel gives it: a word longer than the screen's line may break)
 *   3 clipped-text   text cut by overflow or an ellipsis
 *   4 small-target   a control under 44 × 44 px
 *   5 overlap        a label or control over another that is not its ancestor
 *   6 tall-row       a listed control row taller than 2 line boxes + 44 px (each line of a sheet's footer is a row: Story 12.10)
 *   7 sheet-button   a sheet button outside the viewport that scrolling the sheet's content can't bring in
 *   8 content-height under 50 % of the viewport between the shell bands, on WRKR, BUILD, LOG, FRONT
 * plus `tiny-text` (text under 12 px at the user's text size), which the audit's theme 8 counts.
 */

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Where an element sits: what the theme table and the band filter need. */
export interface Where {
  readonly hook: string;
  readonly text: string;
  /** Inside an automation row (`[data-automation]`). */
  readonly inAutomation: boolean;
  /** The reason text of a disabled control (`[data-cost]` / `[data-reason]` in or beside an `aria-disabled` control). */
  readonly disabledReason: boolean;
  /** Inside the nest scene (`[data-scene="nest"]`). */
  readonly inScene: boolean;
  /** The layer it belongs to: `base`, or the sheet / overlay holding it. */
  readonly layer: string;
  /** The fixed shell band holding it (`[data-primary-zone]`, `[data-tab-bar]`, …), or null for content. */
  readonly band: string | null;
  /**
   * Not on screen: under a fixed shell band it isn't part of (content scrolled under the
   * tab bar or primary zone), scrolled out of the viewport, clipped out of its pane, or
   * covered by a layer it isn't part of (the base layer under an open sheet).
   */
  readonly offScreen: boolean;
}

export interface WordM extends Where {
  readonly word: string;
  readonly lines: number;
  /** The word's width laid out on one line. */
  readonly unbrokenWidth: number;
  /** The line the screen can give it: its panel's content width (not its control's, which may have shrunk). */
  readonly lineBoxWidth: number;
}

export interface ClipM extends Where {
  readonly overX: number;
  readonly overY: number;
}

export interface TargetM extends Where {
  readonly width: number;
  readonly height: number;
}

export interface BoxM extends Where {
  readonly id: number;
  readonly kind: 'text' | 'control';
  /** One rect per line box for text (a wrapped run is not one block), one for a control. */
  readonly rects: readonly Rect[];
  /** Ids of the boxes that contain this one in the DOM. */
  readonly ancestorIds: readonly number[];
}

export interface RowM extends Where {
  readonly height: number;
  readonly lineHeight: number;
}

export interface SheetButtonM extends Where {
  readonly inViewport: boolean;
  /** Scrolling the sheet's own content (not the page, not the footer) can bring it into the viewport. */
  readonly reachable: boolean;
}

export interface TextM extends Where {
  readonly fontSize: number;
}

export interface Measurement {
  readonly viewport: { readonly width: number; readonly height: number };
  readonly rootFontPx: number;
  readonly scrollWidth: number;
  /** The active tab (`[data-shell][data-active-tab]`), or null. */
  readonly tab: string | null;
  /** Height between the shell's bands available to the tab's content. */
  readonly contentHeight: number;
  readonly words: readonly WordM[];
  readonly clips: readonly ClipM[];
  readonly targets: readonly TargetM[];
  readonly boxes: readonly BoxM[];
  readonly rows: readonly RowM[];
  readonly sheetButtons: readonly SheetButtonM[];
  readonly texts: readonly TextM[];
}

export type CheckId =
  | 'overflow'
  | 'broken-word'
  | 'clipped-text'
  | 'small-target'
  | 'overlap'
  | 'tall-row'
  | 'sheet-button'
  | 'content-height'
  | 'tiny-text';

export interface Finding {
  readonly check: CheckId;
  readonly hook: string;
  readonly text: string;
  readonly detail: string;
  readonly where: Pick<Where, 'inAutomation' | 'disabledReason' | 'inScene' | 'layer'>;
}

/** The control rows the tall-row check looks at (Story 12.1's list). */
export const CONTROL_ROW_SELECTORS = [
  '.stepper__row',
  '.automation-row__line',
  '[data-sheet-actions]',
  '.room-jobs__row',
  '.settings-row__options',
  '[data-row-controls]',
] as const;

/** Tabs whose content height is checked. */
export const CONTENT_TABS = ['wrkr', 'build', 'log', 'front'] as const;
export const MIN_TARGET_PX = 44;
export const MIN_TEXT_PX = 12;
/** Text under 12 px at a 16 px root: scales with the user's text size. */
const BASE_ROOT_PX = 16;

const r1 = (n: number): number => Math.round(n * 10) / 10;
const whereOf = (w: Where): Finding['where'] => ({ inAutomation: w.inAutomation, disabledReason: w.disabledReason, inScene: w.inScene, layer: w.layer });
const shown = (w: Where): boolean => !w.offScreen;

export function checkOverflow(m: Measurement): Finding[] {
  if (m.scrollWidth <= m.viewport.width + 1) return [];
  return [{ check: 'overflow', hook: 'html', text: '', detail: `scrollWidth ${m.scrollWidth} > ${m.viewport.width}`, where: { inAutomation: false, disabledReason: false, inScene: false, layer: 'base' } }];
}

export function checkBrokenWords(m: Measurement): Finding[] {
  return m.words
    .filter((w) => shown(w) && w.lines > 1 && w.unbrokenWidth <= w.lineBoxWidth + 0.5)
    .map((w) => ({ check: 'broken-word' as const, hook: w.hook, text: w.text, detail: `"${w.word}" on ${w.lines} lines (${r1(w.unbrokenWidth)} px fits ${r1(w.lineBoxWidth)} px)`, where: whereOf(w) }));
}

export function checkClippedText(m: Measurement): Finding[] {
  return m.clips
    .filter((c) => shown(c) && (c.overX > 1 || c.overY > 2))
    .map((c) => ({ check: 'clipped-text' as const, hook: c.hook, text: c.text, detail: `clipped by ${r1(Math.max(c.overX, c.overY))} px`, where: whereOf(c) }));
}

export function checkSmallTargets(m: Measurement): Finding[] {
  // Half a pixel of rounding is not a small target (a 43.9 px chamber label is 44).
  return m.targets
    .filter((t) => shown(t) && (t.width < MIN_TARGET_PX - 0.5 || t.height < MIN_TARGET_PX - 0.5))
    .map((t) => ({ check: 'small-target' as const, hook: t.hook, text: t.text, detail: `${r1(t.width)} × ${r1(t.height)} px`, where: whereOf(t) }));
}

const overlapOf = (a: Rect, b: Rect): { w: number; h: number } => ({
  w: Math.min(a.right, b.right) - Math.max(a.left, b.left),
  h: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
});

export function checkOverlaps(m: Measurement): Finding[] {
  const out: Finding[] = [];
  const live = m.boxes.filter(shown);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (a.layer !== b.layer) continue;
      // A fixed band covers the content scrolling under it by design: not an overlap.
      if (a.band !== b.band) continue;
      if (a.ancestorIds.includes(b.id) || b.ancestorIds.includes(a.id)) continue;
      let w = 0;
      let h = 0;
      for (const ra of a.rects) {
        for (const rb of b.rects) {
          const o = overlapOf(ra, rb);
          if (o.w > 3 && o.h > 3 && o.w * o.h > w * h) ({ w, h } = o);
        }
      }
      if (w <= 3 || h <= 3) continue;
      out.push({ check: 'overlap', hook: a.hook, text: a.text, detail: `over ${b.hook} "${b.text}" by ${r1(w)} × ${r1(h)} px`, where: { ...whereOf(a), inScene: a.inScene || b.inScene, inAutomation: a.inAutomation || b.inAutomation } });
    }
  }
  return out;
}

export function checkTallRows(m: Measurement): Finding[] {
  return m.rows
    .filter((r) => shown(r) && r.height > 2 * r.lineHeight + MIN_TARGET_PX + 0.5)
    .map((r) => ({ check: 'tall-row' as const, hook: r.hook, text: r.text, detail: `${r1(r.height)} px tall (limit ${r1(2 * r.lineHeight + MIN_TARGET_PX)})`, where: whereOf(r) }));
}

export function checkSheetButtons(m: Measurement): Finding[] {
  return m.sheetButtons
    .filter((b) => !b.inViewport && !b.reachable)
    .map((b) => ({ check: 'sheet-button' as const, hook: b.hook, text: b.text, detail: 'outside the viewport, not reachable by scrolling the sheet', where: whereOf(b) }));
}

export function checkContentHeight(m: Measurement): Finding[] {
  if (m.tab === null || !(CONTENT_TABS as readonly string[]).includes(m.tab)) return [];
  if (m.contentHeight >= m.viewport.height * 0.5) return [];
  return [{ check: 'content-height', hook: `[data-tab-panel="${m.tab}"]`, text: '', detail: `${r1(m.contentHeight)} px of ${m.viewport.height} (${Math.round((m.contentHeight / m.viewport.height) * 100)} %)`, where: { inAutomation: false, disabledReason: false, inScene: false, layer: 'base' } }];
}

export function checkTinyText(m: Measurement): Finding[] {
  const min = (MIN_TEXT_PX * m.rootFontPx) / BASE_ROOT_PX - 0.05;
  return m.texts
    .filter((t) => shown(t) && t.fontSize < min)
    .map((t) => ({ check: 'tiny-text' as const, hook: t.hook, text: t.text, detail: `${r1(t.fontSize)} px (minimum ${r1(min)})`, where: whereOf(t) }));
}

/** Every check over one measurement. */
export function runChecks(m: Measurement): Finding[] {
  return [
    ...checkOverflow(m),
    ...checkBrokenWords(m),
    ...checkClippedText(m),
    ...checkSmallTargets(m),
    ...checkOverlaps(m),
    ...checkTallRows(m),
    ...checkSheetButtons(m),
    ...checkContentHeight(m),
    ...checkTinyText(m),
  ];
}

/** The audit's nine themes (`ux-audit-2026-12-01.md`); 9 is judged by eye and never assigned. */
export type Theme = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface SetupFinding extends Finding {
  readonly phase: string;
  readonly view: string;
  readonly width: number;
  readonly scale: number;
}

const keyOf = (f: SetupFinding): string => `${f.phase}|${f.view}|${f.width}|${f.check}|${f.hook}|${f.text}`;

/**
 * The theme table (Story 12.1), in the spec's order, first match wins:
 * automation row → 4; a disabled control's reason → 3; an overlap in the nest scene → 5;
 * a sheet button outside the viewport → 2; a finding at 200 % with no twin at 100 %
 * (same phase, view, width, check, hook, text) → 1; small target → 7; tiny text → 8;
 * anything else → 6.
 * `captured100` names the views captured at 100 % (`phase|view|width`): a 200 % finding
 * whose 100 % view failed to capture has no twin to compare, so it is never theme 1.
 */
export function assignThemes(findings: readonly SetupFinding[], captured100?: ReadonlySet<string>): (SetupFinding & { readonly theme: Theme })[] {
  const at100 = new Set(findings.filter((f) => f.scale === 100).map(keyOf));
  const twinCaptured = (f: SetupFinding): boolean => !captured100 || captured100.has(`${f.phase}|${f.view}|${f.width}`);
  return findings.map((f) => {
    let theme: Theme;
    if (f.where.inAutomation) theme = 4;
    else if (f.where.disabledReason) theme = 3;
    else if (f.check === 'overlap' && f.where.inScene) theme = 5;
    else if (f.check === 'sheet-button') theme = 2;
    else if (f.scale === 200 && twinCaptured(f) && !at100.has(keyOf(f))) theme = 1;
    else if (f.check === 'small-target') theme = 7;
    else if (f.check === 'tiny-text') theme = 8;
    else theme = 6;
    return { ...f, theme };
  });
}

export interface MeasureOptions {
  readonly controlRowSelectors: readonly string[];
}

/**
 * Measure the page as the player sees it. Runs in the browser through
 * `page.evaluate(measureLayout, { controlRowSelectors: [...CONTROL_ROW_SELECTORS] })`:
 * everything it uses is defined inside it.
 */
export function measureLayout(opts: MeasureOptions): Measurement {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rootFontPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const rect = (el: Element): Rect => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const visible = (el: Element): boolean => {
    const anyEl = el as Element & { checkVisibility?: (o: object) => boolean };
    if (anyEl.checkVisibility && !anyEl.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    // What is drawn counts, `aria-hidden` or not (a Button's cost line is aria-hidden: its
    // reason reaches screen readers through `aria-describedby`). Only `.visually-hidden` isn't drawn.
    return !el.closest('.visually-hidden');
  };
  const hookOf = (el: Element): string => {
    const parts: string[] = [];
    let cur: Element | null = el;
    for (let i = 0; cur && cur !== document.body && i < 6; i++, cur = cur.parentElement) {
      const attrs = [...cur.attributes].filter((a) => a.name.startsWith('data-') && a.value.length < 40 && a.name !== 'data-reveal-delay');
      let s = cur.tagName.toLowerCase();
      if (cur.id) s += `#${cur.id}`;
      if (attrs.length) s += attrs.slice(0, 2).map((a) => (a.value ? `[${a.name}="${a.value}"]` : `[${a.name}]`)).join('');
      else if (typeof cur.className === 'string' && cur.className.trim()) s += `.${cur.className.trim().split(/\s+/).slice(0, 2).join('.')}`;
      parts.unshift(s);
      if ((cur.id || attrs.length) && i >= 1) break;
    }
    return parts.join(' > ');
  };
  const textOf = (el: Element): string => {
    const c = el.cloneNode(true) as Element;
    for (const h of c.querySelectorAll('.visually-hidden')) h.remove();
    return (c.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  };
  const layerOf = (el: Element): string => {
    const l = el.closest('[data-sheet], [data-overlay], [data-nest-closeup], [role="dialog"]');
    if (!l) return 'base';
    return l.getAttribute('data-sheet') ?? l.getAttribute('data-overlay') ?? (l.hasAttribute('data-nest-closeup') ? 'closeup' : `dialog:${hookOf(l)}`);
  };
  // The fixed shell bands: content of the base layer under them is not on screen.
  const bandEls = ['[data-shell-strip]', '[data-goal-line]', '[data-primary-zone]', '[data-tab-bar]']
    .map((s) => document.querySelector(s))
    .filter((el): el is Element => !!el && visible(el));
  const scroller = document.querySelector('[data-shell-scroll]');
  const bandOf = (el: Element): string | null => {
    for (const s of ['[data-shell-strip]', '[data-goal-line]', '[data-primary-zone]', '[data-tab-bar]']) if (el.closest(s)) return s;
    return null;
  };
  const underBand = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    if (cy < 0 || cy > vh) return true; // scrolled off screen
    if (!scroller || !scroller.contains(el)) return false;
    return bandEls.some((b) => {
      if (b.contains(el)) return false;
      const br = b.getBoundingClientRect();
      return cy >= br.top && cy <= br.bottom;
    });
  };
  // Clip a rect to its clipping ancestors: content clipped out of its pane is not on screen.
  const clipRect = (el: Element, r: Rect): Rect => {
    let c = r;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect();
        c = { left: Math.max(c.left, pr.left), top: Math.max(c.top, pr.top), right: Math.min(c.right, pr.right), bottom: Math.min(c.bottom, pr.bottom) };
      }
    }
    return c;
  };
  const clippedOut = (el: Element): boolean => {
    const c = clipRect(el, rect(el));
    return c.right - c.left < 1 || c.bottom - c.top < 1;
  };
  const layers = [...document.querySelectorAll('[data-sheet], [data-overlay], [data-nest-closeup], [role="dialog"]')].filter(visible);
  const covered = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    const cx = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1);
    const cy = r.top + r.height / 2;
    if (cy < 0 || cy > vh) return false;
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || el.contains(hit) || hit.contains(el)) return false;
    return layers.some((l) => l.contains(hit) && !l.contains(el));
  };
  const disabledControl = (el: Element): Element | null => el.closest('[aria-disabled="true"], :disabled');
  const where = (el: Element): Where => {
    const reasonEl = el.closest('[data-cost], [data-reason]');
    let disabledReason = false;
    if (reasonEl) {
      if (reasonEl.hasAttribute('data-cost')) disabledReason = !!disabledControl(reasonEl);
      else {
        const row = reasonEl.closest('[data-row-info], [data-row-controls]')?.parentElement ?? reasonEl.parentElement;
        disabledReason = !!row?.querySelector('[aria-disabled="true"], :disabled');
      }
    }
    return {
      hook: hookOf(el),
      text: textOf(el),
      inAutomation: !!el.closest('[data-automation]'),
      disabledReason,
      inScene: !!el.closest('[data-scene="nest"]'),
      layer: layerOf(el),
      band: bandOf(el),
      offScreen: underBand(el) || clippedOut(el) || covered(el),
    };
  };

  const all = [...document.body.querySelectorAll('*')].filter((el) => !['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR'].includes(el.tagName));
  const vis = all.filter(visible);

  // Text nodes of visible, non-SVG elements.
  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    if (!t.nodeValue?.trim()) continue;
    const p = t.parentElement;
    if (!p || !visible(p) || p.closest('svg, script, style')) continue;
    textNodes.push(t);
  }

  // Words: lines from the word's client rects; unbroken width from a probe on one line.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;left:-99999px;top:0';
  document.body.append(probe);
  const words: WordM[] = [];
  const seenWord = new Set<string>();
  try {
  for (const n of textNodes) {
    const p = n.parentElement!;
    const re = /\S{2,}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(n.nodeValue ?? ''))) {
      const range = document.createRange();
      range.setStart(n, m.index);
      range.setEnd(n, m.index + m[0].length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5);
      const tops: number[] = [];
      for (const r of rects) if (!tops.some((t) => Math.abs(t - r.top) < r.height / 2)) tops.push(r.top);
      if (tops.length < 2) continue;
      const key = `${hookOf(p)}|${m[0]}`;
      if (seenWord.has(key)) continue;
      seenWord.add(key);
      const cs = getComputedStyle(p);
      // Longhands: the `font` shorthand reads '' when a variant longhand (tabular-nums) is set.
      for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontVariant', 'fontVariantNumeric', 'fontFeatureSettings', 'letterSpacing'] as const) {
        probe.style[prop] = cs[prop];
      }
      probe.textContent = m[0];
      const unbrokenWidth = probe.getBoundingClientRect().width;
      // The line the screen can give the word: its panel's content width (a sheet, a tab
      // panel, a shell band), not the control it sits in, which may have shrunk below it.
      const panel = p.closest('[data-sheet], [data-tab-panel], [data-nest-closeup], [data-shell-strip], [data-goal-line], [data-primary-zone], [data-tab-bar], [data-layout-panel]') ?? document.body;
      const pcs = getComputedStyle(panel);
      const panelWidth = (panel as HTMLElement).clientWidth;
      // An inline or `display: contents` panel has no width: fall back to the viewport's.
      const lineBoxWidth = (panelWidth > 0 ? Math.min(panelWidth, vw) - parseFloat(pcs.paddingLeft) - parseFloat(pcs.paddingRight) : vw);
      words.push({ ...where(p), word: m[0], lines: tops.length, unbrokenWidth, lineBoxWidth });
    }
  }
  } finally {
    probe.remove();
  }

  // Clipped text: elements that clip (overflow hidden/clip, an ellipsis) and hold text; scroll panes are not clipping.
  const textEls = new Set<Element>(textNodes.map((n) => n.parentElement!));
  const clips: ClipM[] = [];
  for (const el of vis) {
    const cs = getComputedStyle(el);
    // Per axis: a scrolling axis is a pane, not a clip. (`overflow-y: hidden` alone makes
    // the browser report `overflow-x: auto`, so the axes are judged apart.)
    const scrollsX = cs.overflowX === 'auto' || cs.overflowX === 'scroll';
    const clipsX = !scrollsX && (cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis');
    const clipsY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
    if (!clipsX && !clipsY) continue;
    let hasText = textEls.has(el);
    if (!hasText) for (const t of textEls) if (el.contains(t)) { hasText = true; break; }
    if (!hasText) continue;
    const overX = clipsX ? el.scrollWidth - el.clientWidth : 0;
    const overY = clipsY ? el.scrollHeight - el.clientHeight : 0;
    if (overX > 1 || overY > 2) clips.push({ ...where(el), overX, overY });
  }

  // Tap targets.
  const interactive = vis.filter((el) => el.matches('button, [role="button"], a[href], input:not([type="hidden"]):not([type="range"]), select, textarea, [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]'));
  const targets: TargetM[] = interactive.map((el) => {
    const r = el.getBoundingClientRect();
    return { ...where(el), width: r.width, height: r.height };
  });

  // Overlap boxes: text-bearing leaves outside controls (their text box), and controls.
  const boxEls: { el: Element; kind: 'text' | 'control'; rects: Rect[] }[] = [];
  for (const el of textEls) {
    if (el.closest('button, [role="button"], a[href], [role="tab"]')) continue;
    const rects: Rect[] = [];
    for (const c of el.childNodes) {
      if (c.nodeType !== 3 || !c.nodeValue?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(c);
      for (const r of range.getClientRects()) if (r.width >= 1) rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    if (rects.length) boxEls.push({ el, kind: 'text', rects });
  }
  for (const el of interactive) boxEls.push({ el, kind: 'control', rects: [rect(el)] });
  const boxes: BoxM[] = boxEls.map((b, id) => ({
    ...where(b.el),
    id,
    kind: b.kind,
    rects: b.rects.map((r) => clipRect(b.el, r)),
    ancestorIds: boxEls.map((o, j) => (j !== id && o.el.contains(b.el) ? j : -1)).filter((j) => j >= 0),
  }));

  // Control rows.
  const rows: RowM[] = [];
  const anyRow = opts.controlRowSelectors.join(', ');
  for (const sel of opts.controlRowSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (!visible(el)) continue;
      // A row holding another listed row is measured through that inner row, once.
      if (el.querySelector(anyRow)) continue;
      const cs = getComputedStyle(el);
      const lh = parseFloat(cs.lineHeight);
      const lineHeight = Number.isFinite(lh) ? lh : parseFloat(cs.fontSize) * 1.2;
      // Story 12.10: a sheet's footer is a block of control rows (its choices two to a row, or
      // stacked): each of its visual lines is one row. The footer's own size has its guards
      // (a third of the screen, the room choice's 3 rows: sheets-fit.spec.ts).
      if (el.matches('[data-sheet-actions]')) {
        // Its controls, wherever they sit inside it (a wrapper, `display: contents`): each is a box on a line.
        const ctrls = [...el.querySelectorAll('button, [role="button"], a[href]')].filter(visible);
        const kids = (ctrls.length ? ctrls : [...el.children].filter(visible)).map((k) => ({ k, r: k.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top);
        const lines: { top: number; bottom: number; text: string[] }[] = [];
        for (const { k, r } of kids) {
          const last = lines[lines.length - 1];
          if (last && r.top < last.bottom - 1) {
            last.bottom = Math.max(last.bottom, r.bottom);
            last.text.push((k as HTMLElement).innerText ?? '');
          } else lines.push({ top: r.top, bottom: r.bottom, text: [(k as HTMLElement).innerText ?? ''] });
        }
        const base = where(el);
        for (const line of lines) rows.push({ ...base, text: line.text.join(' ').replace(/\s+/g, ' ').trim().slice(0, 120), height: line.bottom - line.top, lineHeight });
        continue;
      }
      rows.push({ ...where(el), height: el.getBoundingClientRect().height, lineHeight });
    }
  }

  // Sheet buttons: in the viewport, or brought in by scrolling the sheet's own content.
  const sheetButtons: SheetButtonM[] = [];
  for (const sheet of document.querySelectorAll('[data-sheet]')) {
    if (!visible(sheet)) continue;
    for (const btn of sheet.querySelectorAll('button')) {
      if (btn.closest('.visually-hidden')) continue;
      const anyBtn = btn as Element & { checkVisibility?: (o: object) => boolean };
      if (anyBtn.checkVisibility && !anyBtn.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const r = btn.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      // In view: inside the viewport, and inside every box between it and the sheet that clips
      // (a footer pushed past its own cap is clipped by the footer, not by the viewport).
      let clipped = false;
      for (let p: Element | null = btn.parentElement; p && !clipped; p = p === sheet ? null : p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const pr = p.getBoundingClientRect();
        clipped = r.top < pr.top - 0.5 || r.bottom > pr.bottom + 0.5 || r.left < pr.left - 0.5 || r.right > pr.right + 0.5;
      }
      const inViewport = !clipped && r.top >= -0.5 && r.bottom <= vh + 0.5 && r.left >= -0.5 && r.right <= vw + 0.5;
      let reachable = false;
      if (!inViewport && !btn.closest('[data-sheet-actions]')) {
        for (let p = btn.parentElement; p && p !== sheet.parentElement; p = p.parentElement) {
          const cs = getComputedStyle(p);
          const scrollY = (cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1;
          const scrollX = (cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1;
          if (scrollY || scrollX) {
            // Scrolling the pane can bring a tappable part of the button (44 px, or all of a smaller
            // one) into the part of the pane that is on screen: a button taller than the pane still can.
            const pr = p.getBoundingClientRect();
            const shownH = Math.min(pr.bottom, vh) - Math.max(pr.top, 0);
            const shownW = Math.min(pr.right, vw) - Math.max(pr.left, 0);
            reachable = Math.min(r.height, 44) <= shownH + 0.5 && Math.min(r.width, 44) <= shownW + 0.5;
            break;
          }
        }
      }
      sheetButtons.push({ ...where(btn), inViewport, reachable });
    }
  }

  // Text sizes.
  const texts: TextM[] = [];
  const seenText = new Set<string>();
  for (const n of textNodes) {
    const p = n.parentElement!;
    const k = hookOf(p);
    if (seenText.has(k)) continue;
    seenText.add(k);
    texts.push({ ...where(p), fontSize: parseFloat(getComputedStyle(p).fontSize) });
  }

  // Content height between the bands.
  const shell = document.querySelector('[data-shell]');
  const tab = shell?.getAttribute('data-active-tab') ?? null;
  let contentHeight = vh;
  if (scroller && visible(scroller)) {
    const sr = scroller.getBoundingClientRect();
    let top = Math.max(sr.top, 0);
    let bottom = Math.min(sr.bottom, vh);
    for (const b of bandEls) {
      if (scroller.contains(b)) continue;
      const br = b.getBoundingClientRect();
      if (br.bottom <= sr.top + sr.height / 2) top = Math.max(top, br.bottom);
      else bottom = Math.min(bottom, br.top);
    }
    contentHeight = Math.max(0, bottom - top);
  }

  return {
    viewport: { width: vw, height: vh },
    rootFontPx,
    scrollWidth: document.documentElement.scrollWidth,
    tab,
    contentHeight,
    words,
    clips,
    targets,
    boxes,
    rows,
    sheetButtons,
    texts,
  };
}
