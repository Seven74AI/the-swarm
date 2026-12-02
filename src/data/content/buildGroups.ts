import type { BuildingType } from '../../state/queries';

/**
 * BUILD's groups in Space and Transcendence (Story 12.8): the late list grouped
 * by what each item is for, each group a collapsible section, open until the
 * player closes it. Before Space the list stays as it is. The open state is the
 * settings store's (`Settings.buildGroupsOpen`), never the save's.
 */
export type BuildGroupId = 'rooms' | 'war' | 'reach' | 'stars' | 'research' | 'conversion';

export const BUILD_GROUPS: readonly { readonly id: BuildGroupId; readonly label: string }[] = [
  { id: 'rooms', label: 'ROOMS & FOOD' },
  { id: 'war', label: 'WAR' },
  { id: 'reach', label: 'TERRITORY' },
  { id: 'stars', label: 'THE STARS' },
  { id: 'research', label: 'RESEARCH' },
  { id: 'conversion', label: 'CONVERSION' },
];

/** Each building's group. */
export const BUILDING_GROUP: Readonly<Record<BuildingType, BuildGroupId>> = {
  warehouse: 'rooms',
  fungus_garden: 'rooms',
  tunnels: 'rooms',
  midden: 'rooms',
  mess_hall: 'rooms',
  granary: 'rooms',
  cryo_vault: 'rooms',
  barracks: 'war',
  walls: 'war',
  silk_weaving: 'war',
  chitin_armory: 'war',
  venom_lab: 'war',
  shield_array: 'war',
  waystation: 'reach',
  trail_network: 'reach',
  watchtower: 'reach',
  observatory: 'stars',
  refinery: 'stars',
};

/**
 * The other BUILD items' groups, by their suggestion key's kind (`systems/NextAction.ts` itemKey).
 * Click Power and the offline research stay at the top of BUILD, outside the groups: always in view.
 */
const KIND_GROUP: Readonly<Record<string, BuildGroupId>> = {
  autodig: 'rooms',
  mandibles: 'rooms',
  reinforce: 'rooms',
  research: 'research',
  particle_lab: 'conversion',
};

/** The group holding a suggested item (`building:barracks`, `autodig`), or null when BUILD's groups don't list it. */
export function groupOfItem(key: string): BuildGroupId | null {
  const [kind, id] = key.split(':');
  if (kind === 'building') return id && Object.hasOwn(BUILDING_GROUP, id) ? BUILDING_GROUP[id as BuildingType] : null;
  return Object.hasOwn(KIND_GROUP, kind) ? KIND_GROUP[kind] : null;
}
