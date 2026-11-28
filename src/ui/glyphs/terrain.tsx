/**
 * The surface's terrain glyphs (Story 6.4, FR43; ADR 0042): one line glyph
 * per terrain and one for home, drawn in the glyph frame so they take the
 * Expansion palette. A tile's button always names its terrain in words too.
 */
import { GlyphFrame, type Glyph, type GlyphProps } from './Glyph';

/** FOREST: two pines. */
export function GlyphForest(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M7 4l-4 8h8zM7 12v8" />
      <path d="M17 6l-4 8h8zM17 14v6" />
    </GlyphFrame>
  );
}

/** MEADOW: blades of grass. */
export function GlyphMeadow(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20h18" />
      <path d="M6 20c0-4-1-7-3-9M10 20c0-5 1-9 3-12M15 20c0-4 2-7 5-8M19 20c0-2 0-3-1-4" />
    </GlyphFrame>
  );
}

/** ROCK: two peaks. */
export function GlyphMountain(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M2 20l7-13 5 8 3-4 5 9z" />
      <path d="M7 11l2 2 2-2" />
    </GlyphFrame>
  );
}

/** BARE GROUND: a few pebbles on a line. */
export function GlyphBareGround(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 17h18" />
      <path d="M7 14h1M12 13h2M17 14h1" />
    </GlyphFrame>
  );
}

/** ENEMY NEST: a mound with a dark entrance and crossed mandibles above. */
export function GlyphEnemyNest(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20c2-7 5-10 9-10s7 3 9 10z" />
      <path d="M10 20c0-2 1-3 2-3s2 1 2 3" fill="currentColor" />
      <path d="M8 3l8 5M16 3l-8 5" />
    </GlyphFrame>
  );
}

/** HOME: the colony's mound with its entrance and a flag. */
export function GlyphHome(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20c2-6 5-9 9-9s7 3 9 9z" />
      <path d="M10 20c0-2 1-3 2-3s2 1 2 3" />
      <path d="M12 11V3l5 2-5 2" />
    </GlyphFrame>
  );
}

/** By terrain id (`TileType`'s values), plus `home`. */
export const TERRAIN_GLYPHS: Readonly<Record<string, Glyph>> = {
  forest: GlyphForest,
  meadow: GlyphMeadow,
  mountain: GlyphMountain,
  empty: GlyphBareGround,
  enemy_nest: GlyphEnemyNest,
  home: GlyphHome,
};
