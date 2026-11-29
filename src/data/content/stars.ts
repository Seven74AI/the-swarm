import type { PlanetType } from '../balance/space';

/** A planet's state on the star map (Story 7.3). */
export type PlanetState = 'unknown' | 'discovered' | 'explored';

/**
 * FRONT → STARS's words (Story 7.3, UX-DR45). The planets' names, types and
 * what they yield are in `data/planets.ts`; the numbers in `data/balance/space.ts`.
 */
export const STARS_COPY = {
  states: { unknown: 'UNKNOWN', discovered: 'DISCOVERED', explored: 'EXPLORED' } as Readonly<Record<PlanetState, string>>,
  types: { rocky: 'ROCKY', gas: 'GAS GIANT', ice: 'ICE MOON', habitable: 'HABITABLE' } as Readonly<Record<PlanetType, string>>,
  noShip: 'NO SHIP YET',
  topLevel: 'THE FLEET IS AT ITS TOP LEVEL',
  out: { exploration: 'SHIP', probe: 'PROBE' },
  noneOut: 'NOTHING OUT',
  noDiscoveries: 'NO COSMIC DISCOVERIES YET. EXPLORATIONS FIND THEM.',
} as const;
