/**
 * The star map's planet glyphs (Story 7.3, FR43; ADR 0042): one line glyph per
 * planet type, drawn in the glyph frame. A planet's button always names its
 * type and state in words too.
 */
import { GlyphFrame, type Glyph, type GlyphProps } from './Glyph';

/** ROCKY: a cratered ball. */
export function GlyphRocky(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="9" cy="10" r="1.5" />
      <circle cx="14" cy="15" r="2" />
    </GlyphFrame>
  );
}

/** GAS GIANT: a ball with a ring. */
export function GlyphGas(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="12" cy="12" r="6" />
      <path d="M2 14c4 3 16 0 20-4" />
    </GlyphFrame>
  );
}

/** ICE MOON: a ball with a frost cross. */
export function GlyphIce(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7v10M8 10l8 4M16 10l-8 4" />
    </GlyphFrame>
  );
}

/** HABITABLE: a ball with a coastline and a sprout. */
export function GlyphHabitable(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="12" cy="12" r="8" />
      <path d="M5 13c3-1 4 1 7 0s4-3 7-2" />
      <path d="M12 9V6c1 0 2 1 2 2" />
    </GlyphFrame>
  );
}

/** By planet type (`data/planets.ts`). */
export const PLANET_GLYPHS: Readonly<Record<string, Glyph>> = {
  rocky: GlyphRocky,
  gas: GlyphGas,
  ice: GlyphIce,
  habitable: GlyphHabitable,
};
