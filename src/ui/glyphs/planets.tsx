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

/** SCOUT SHIP (Story 7.11): a small dart. */
export function GlyphScoutShip(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M4 18L12 4l8 14-8-3z" />
      <path d="M12 15v5" />
    </GlyphFrame>
  );
}

/** CRUISER: a dart with wings and a trail. */
export function GlyphCruiser(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M12 3l4 9-4 3-4-3z" />
      <path d="M8 12l-4 4h4M16 12l4 4h-4M12 15v5" />
    </GlyphFrame>
  );
}

/** CAPITAL SHIP: a long hull with three engines. */
export function GlyphCapitalShip(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M6 4h12l2 10H4z" />
      <path d="M7 14v5M12 14v6M17 14v5M9 8h6" />
    </GlyphFrame>
  );
}

/** By ship level (1 = the scout ship), the fleet's levels (Story 7.2). */
export const SHIP_GLYPHS: readonly Glyph[] = [GlyphScoutShip, GlyphCruiser, GlyphCapitalShip];
