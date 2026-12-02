/**
 * The tab glyphs (Story 12.7, UX-DR59; the line glyph set, ADR 0042): one per
 * tab, drawn beside or instead of its label when the labels don't fit on one
 * row. `TabDef.glyph` names them. Decoration: the tab's name is read.
 */
import type { TabGlyphId } from '../../data/content/tabs';
import { GlyphFrame, type Glyph, type GlyphProps } from './Glyph';

/** NEST: a dome of earth over a chamber. */
export function GlyphTabNest(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 19h18M5 19c0-7 3-11 7-11s7 4 7 11" />
      <ellipse cx="12" cy="15.5" rx="3.5" ry="2" />
    </GlyphFrame>
  );
}

/** WRKR: three ants' heads in a row, the workforce. */
export function GlyphTabWorkers(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="6" cy="13" r="2.5" />
      <circle cx="12" cy="13" r="2.5" />
      <circle cx="18" cy="13" r="2.5" />
      <path d="M5 10.5l-1.5-3M7 10.5l1.5-3M11 10.5l-1.5-3M13 10.5l1.5-3M17 10.5l-1.5-3M19 10.5l1.5-3M4 19h16" />
    </GlyphFrame>
  );
}

/** BUILD: a trowel over two courses of bricks. */
export function GlyphTabBuild(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20h18M3 16h18M8 16v4M14 16v4M11 12v4M17 12v4M5 12h14v4" />
      <path d="M14 4l4 4-3 3-4-4zM11 7l-4 4" />
    </GlyphFrame>
  );
}

/** FRNT: a flag on the frontier. */
export function GlyphTabFront(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6M3 21h7" />
    </GlyphFrame>
  );
}

/** LOG: a page of lines, the chronicle. */
export function GlyphTabLog(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M6 3h9l3 3v15H6zM15 3v3h3M9 10h6M9 13.5h6M9 17h4" />
    </GlyphFrame>
  );
}

export const TAB_GLYPHS: Readonly<Record<TabGlyphId, Glyph>> = {
  nest: GlyphTabNest,
  workers: GlyphTabWorkers,
  build: GlyphTabBuild,
  front: GlyphTabFront,
  log: GlyphTabLog,
};
