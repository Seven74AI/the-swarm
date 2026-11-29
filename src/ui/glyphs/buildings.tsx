/** The 9 building glyphs (Story 8.2, UX-DR35), in the frame of `Glyph.tsx`. */
import { GlyphFrame, type GlyphProps } from './Glyph';

/** BARRACKS: a hall with a gabled roof and one door. */
export function GlyphBarracks(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20V10l9-6 9 6v10z" />
      <path d="M9 20v-6h6v6M3 10h18" />
    </GlyphFrame>
  );
}

/** WALLS: a crenellated wall. */
export function GlyphWalls(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20V9h3v3h3V9h3v3h3V9h3v3h3v8z" />
      <path d="M3 15h18M9 15v5M15 15v5" />
    </GlyphFrame>
  );
}

/** WAREHOUSE: a store with shelved bays. */
export function GlyphWarehouse(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20V9l9-5 9 5v11z" />
      <path d="M7 20v-7h10v7M7 16h10" />
    </GlyphFrame>
  );
}

/** SILK WEAVING: a web, spokes and a ring. */
export function GlyphSilkWeaving(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7" />
    </GlyphFrame>
  );
}

/** CHITIN ARMORY: a shell shield with a cross. */
export function GlyphChitinArmory(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M12 4l7 4v6c0 3-3 6-7 7-4-1-7-4-7-7V8z" />
      <path d="M12 8v9M8.5 12.5h7" />
    </GlyphFrame>
  );
}

/** VENOM LAB: a flask with a fill line. */
export function GlyphVenomLab(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M9 4h6M10 4v6l-5 9h14l-5-9V4" />
      <path d="M7.5 15h9" />
    </GlyphFrame>
  );
}

/** TUNNELS: two passages branching under the ground line. */
export function GlyphTunnels(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 6h18" />
      <path d="M12 6v5M12 11l-6 6v3M12 11l6 6v3" />
    </GlyphFrame>
  );
}

/** FUNGUS GARDEN: a mushroom cap on a stem, a bed under it. */
export function GlyphFungusGarden(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M4 12a8 7 0 0 1 16 0z" />
      <path d="M10 12v6h4v-6M3 20h18" />
    </GlyphFrame>
  );
}

/** The mess hall (Story 9.24): a long table under a roof, two bowls on it. */
export function GlyphMessHall(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 10l9-6 9 6" />
      <path d="M5 14h14M7 14v6M17 14v6" />
      <path d="M8 12a1.5 1.5 0 0 0 3 0M13 12a1.5 1.5 0 0 0 3 0" />
    </GlyphFrame>
  );
}

/** MIDDEN: a heap of refuse, three layers piled up. */
export function GlyphMidden(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M3 20h18l-4-6H7z" />
      <path d="M8 14l2-4h4l2 4M10.5 10l1.5-3 1.5 3" />
    </GlyphFrame>
  );
}

/** WAYSTATION (Story 6.7): a post with a pennant over a resting mat: more hands at each outpost. */
export function GlyphWaystation(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M7 21V4l8 3-8 3" />
      <path d="M3 21h18M12 17h7v4" />
    </GlyphFrame>
  );
}

/** TRAIL NETWORK (Story 6.7): a forked path between two marks: shorter trips. */
export function GlyphTrailNetwork(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M4 20c4-4 4-8 8-8s4-4 8-8" />
      <path d="M12 12c2 3 4 5 8 8" />
      <circle cx="4" cy="20" r="1" />
      <circle cx="20" cy="4" r="1" />
    </GlyphFrame>
  );
}

/** WATCHTOWER (Story 6.7): a tall tower with a lookout: less risk out there. */
export function GlyphWatchtower(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M8 21l2-13h4l2 13" />
      <path d="M7 8h10l-1-4H8z" />
      <path d="M10 14h4" />
    </GlyphFrame>
  );
}

/** GRANARY (Story 6.7): a domed store on legs: more food kept. */
export function GlyphGranary(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M5 18V10a7 6 0 0 1 14 0v8z" />
      <path d="M5 18l-1 3M19 18l1 3M9 13h6" />
    </GlyphFrame>
  );
}

/** OBSERVATORY (Story 7.5): a dome with its slit and a telescope. */
export function GlyphObservatory(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M4 19h16M6 19v-5a6 6 0 0 1 12 0v5" />
      <path d="M12 8l5-4" />
    </GlyphFrame>
  );
}

/** REFINERY (Story 7.5): a vessel with a flame under it and a pipe out. */
export function GlyphRefinery(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M7 4h8v10a4 4 0 0 1-8 0z" />
      <path d="M15 8h4v8M9 21c0-1 1-2 2-2s2 1 2 2" />
    </GlyphFrame>
  );
}

/** SHIELD ARRAY (Story 7.5): a shield with a ring of rays. */
export function GlyphShieldArray(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M12 4l6 2v5c0 4-3 7-6 9-3-2-6-5-6-9V6z" />
      <path d="M3 4l2 2M21 4l-2 2" />
    </GlyphFrame>
  );
}

/** CRYO VAULT (Story 7.5): a vault door with a frost star. */
export function GlyphCryoVault(p: GlyphProps) {
  return (
    <GlyphFrame {...p}>
      <path d="M4 4h16v16H4z" />
      <path d="M12 8v8M8 12h8M9 9l6 6M15 9l-6 6" />
    </GlyphFrame>
  );
}
