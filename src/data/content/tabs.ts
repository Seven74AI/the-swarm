import { Phase, PHASE_ORDER } from '../../phases/phases';

/**
 * The tab registry (Story 1.15, AR10, arch D7): which tab, segment and zone
 * hosts each panel, and from which phase. Data, not code: it replaces
 * `PHASE_PANELS` in `ui/PhaseContent.ts`. The panel consolidation follows
 * EXPERIENCE.md (Information Architecture → Panel consolidation).
 * `ui/gameViews.tsx` draws each panel where its placement says (Story 1.36).
 */

export type TabId = 'nest' | 'wrkr' | 'build' | 'front' | 'log';
/** A tab's line glyph (Story 12.7): `ui/glyphs/tabs.tsx` draws it. */
export type TabGlyphId = 'nest' | 'workers' | 'build' | 'front' | 'log';
export type SegmentId = 'war' | 'map' | 'stars';

export interface TabDef {
  readonly id: TabId;
  /** Label in the tab bar. */
  readonly label: string;
  /** The 4-letter form the active tab shows beside its glyph when the labels don't fit (Story 12.7, UX-DR59). */
  readonly short: string;
  /** Its line glyph (Story 12.7). */
  readonly glyph: TabGlyphId;
  /** Full label in the desktop rail (Story 1.29, mockups/key-desktop.html). */
  readonly railLabel: string;
  /** Full name, the accessible name. */
  readonly name: string;
  readonly unlockPhase: Phase;
  /** Dim line shown while the tab has no content yet. */
  readonly empty: string;
}

export interface SegmentDef {
  readonly id: SegmentId;
  readonly tab: TabId;
  readonly label: string;
  readonly unlockPhase: Phase;
}

/** Where a panel lives: a tab (and segment), or the global strip at the top. */
export interface PanelPlacement {
  readonly tab: TabId | 'strip';
  readonly segment?: SegmentId;
  /** `primary`: the tab's pinned primary zone instead of its scrolling content. */
  readonly zone?: 'primary';
  readonly unlockPhase: Phase;
}

/** Tabs in bar order. NEST is home; Phase 1 has no tab bar. */
export const TABS: readonly TabDef[] = [
  { id: 'nest', short: 'NEST', glyph: 'nest', label: 'NEST', railLabel: 'NEST', name: 'Nest', unlockPhase: Phase.EGG_LAYING, empty: '' },
  { id: 'wrkr', short: 'WRKR', glyph: 'workers', label: 'WRKR', railLabel: 'WORKERS', name: 'Workers', unlockPhase: Phase.COLONY, empty: '' },
  { id: 'build', short: 'BLDG', glyph: 'build', label: 'BUILD', railLabel: 'BUILD', name: 'Build', unlockPhase: Phase.COLONY, empty: 'NOTHING TO BUILD YET.' },
  { id: 'front', short: 'FRNT', glyph: 'front', label: 'FRONT', railLabel: 'FRONTIER', name: 'Frontier', unlockPhase: Phase.COMBAT, empty: '' },
  { id: 'log', short: 'LOG', glyph: 'log', label: 'LOG', railLabel: 'LOG', name: 'Chronicle', unlockPhase: Phase.COLONY, empty: 'THE CHRONICLE FILLS AS THE COLONY GROWS.' },
];

/** FRONT's segment row grows WAR → WAR · MAP → WAR · MAP · STARS. */
export const SEGMENTS: readonly SegmentDef[] = [
  { id: 'war', tab: 'front', label: 'WAR', unlockPhase: Phase.COMBAT },
  { id: 'map', tab: 'front', label: 'MAP', unlockPhase: Phase.EXPANSION },
  { id: 'stars', tab: 'front', label: 'STARS', unlockPhase: Phase.SPACE },
];

const placements = {
  // Global: the resource strip and its resource sheet (Story 1.16; the `.resource-panel` host keeps the id).
  resource_panel: { tab: 'strip', unlockPhase: Phase.EGG_LAYING },
  // NEST
  phase_indicator: { tab: 'nest', unlockPhase: Phase.EGG_LAYING },
  click_button: { tab: 'nest', zone: 'primary', unlockPhase: Phase.EGG_LAYING },
  event_log: { tab: 'nest', unlockPhase: Phase.EGG_LAYING },
  transcendence_panel: { tab: 'nest', unlockPhase: Phase.TRANSCENDENCE },
  // WRKR
  worker_assignment: { tab: 'wrkr', unlockPhase: Phase.COLONY },
  // WRKR's primary action: the single most useful reallocation (Story 1.23).
  wrkr_primary: { tab: 'wrkr', zone: 'primary', unlockPhase: Phase.COLONY },
  food_display: { tab: 'wrkr', unlockPhase: Phase.COLONY },
  automation_panel: { tab: 'wrkr', unlockPhase: Phase.TRANSCENDENCE },
  // BUILD (Story 1.24), top to bottom: the header (`BUILD` or `NEXT: <item> IN ~<time>`), the
  // Click Power card (from Phase 2, UX-DR18), the buildings (from Colony, Story 3.5: which ones
  // per phase is `data/content/buildings.ts`),
  // the research chain, then the converter it unlocks. `> BUY` on the highlighted card is pinned.
  build_header: { tab: 'build', unlockPhase: Phase.COLONY },
  build_click_power: { tab: 'build', unlockPhase: Phase.COLONY },
  // The run's offline research (Story 2.8, FR21): open from Phase 2, paid in food.
  offline_research_panel: { tab: 'build', unlockPhase: Phase.COLONY },
  building_panel: { tab: 'build', unlockPhase: Phase.COLONY },
  research_panel: { tab: 'build', unlockPhase: Phase.SPACE },
  resource_converter_panel: { tab: 'build', unlockPhase: Phase.SPACE },
  build_primary: { tab: 'build', zone: 'primary', unlockPhase: Phase.COLONY },
  // FRONT → WAR (Story 1.25), top to bottom: soldiers and training with equipment, mutations,
  // the enemy card, the combat log. `> FIGHT` is FRONT's primary action while WAR is open.
  soldier_panel: { tab: 'front', segment: 'war', unlockPhase: Phase.COMBAT },
  mutation_panel: { tab: 'front', segment: 'war', unlockPhase: Phase.COMBAT },
  battle_panel: { tab: 'front', segment: 'war', unlockPhase: Phase.COMBAT },
  combat_log: { tab: 'front', segment: 'war', unlockPhase: Phase.COMBAT },
  war_primary: { tab: 'front', segment: 'war', zone: 'primary', unlockPhase: Phase.COMBAT },
  // FRONT → MAP
  map_panel: { tab: 'front', segment: 'map', unlockPhase: Phase.EXPANSION },
  expedition_panel: { tab: 'front', segment: 'map', unlockPhase: Phase.EXPANSION },
  // FRONT → STARS
  spaceship_panel: { tab: 'front', segment: 'stars', unlockPhase: Phase.SPACE },
  exploration_panel: { tab: 'front', segment: 'stars', unlockPhase: Phase.SPACE },
  cosmic_panel: { tab: 'front', segment: 'stars', unlockPhase: Phase.SPACE },
  starmap_panel: { tab: 'front', segment: 'stars', unlockPhase: Phase.SPACE },
  // LOG (Story 1.26), top to bottom: the full event log, lifetime stats, the settings entry, then
  // LEGACY. LEGACY hosts the prestige panels and shows once the GDD's prestige unlock condition
  // is met (`selectLegacyUnlocked`), whatever the phase; `log_legacy` creates them inside it.
  log_chronicle: { tab: 'log', unlockPhase: Phase.COLONY },
  log_stats: { tab: 'log', unlockPhase: Phase.COLONY },
  log_settings: { tab: 'log', unlockPhase: Phase.COLONY },
  log_legacy: { tab: 'log', unlockPhase: Phase.COLONY },
  prestige_panel: { tab: 'log', unlockPhase: Phase.COLONY },
  prestige_tree_panel: { tab: 'log', unlockPhase: Phase.COLONY },
} as const satisfies Record<string, PanelPlacement>;

export type PanelId = keyof typeof placements;

/** Panel id → tab, segment?, zone?, unlockPhase. */
export const PANEL_PLACEMENT: Readonly<Record<PanelId, PanelPlacement>> = placements;

const rank = (p: Phase): number => {
  const i = PHASE_ORDER.indexOf(p);
  return i < 0 ? 0 : i;
};

/** True once `current` has reached `unlockPhase` (phases in game order). */
export function isUnlocked(unlockPhase: Phase, current: Phase): boolean {
  return rank(current) >= rank(unlockPhase);
}

/** The tabs shown in a phase, in bar order. */
export function tabsForPhase(phase: Phase): TabId[] {
  return TABS.filter((t) => isUnlocked(t.unlockPhase, phase)).map((t) => t.id);
}

/** Phase 1 has no tab bar: NEST is the whole game. */
export function showsTabBar(phase: Phase): boolean {
  return tabsForPhase(phase).length > 1;
}

/** A tab's segments shown in a phase, in row order (empty for tabs without segments). */
export function segmentsForPhase(tab: TabId, phase: Phase): SegmentId[] {
  return SEGMENTS.filter((s) => s.tab === tab && isUnlocked(s.unlockPhase, phase)).map((s) => s.id);
}

/** The panels active in a phase. */
export function panelsForPhase(phase: Phase): PanelId[] {
  return (Object.keys(PANEL_PLACEMENT) as PanelId[]).filter((id) =>
    isUnlocked(PANEL_PLACEMENT[id].unlockPhase, phase),
  );
}

/** The placement of a panel id, or undefined for an id the registry doesn't know. */
export function placementOf(panelId: string): PanelPlacement | undefined {
  return (PANEL_PLACEMENT as Record<string, PanelPlacement>)[panelId];
}
