import type { ComponentChildren } from 'preact';
import type { ActionResult } from '../../actions';
import type { PlanetPeek } from '../../state/selectors';
import { formatDuration, formatFull } from '../../utils/format';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { refusalReason } from './refusalText';

/** The actions a planet's peek can call (a subset of `Actions`). */
export interface PlanetActions {
  explore(planet: string): ActionResult;
  launchProbe(planet: string): ActionResult;
}

/**
 * One action a planet's peek lists (Story 7.3, UX-DR45), like MAP's
 * `TILE_ACTIONS`: shown when it applies to the planet, with its price or the
 * reason it can't be done. Add a planet verb here, not on the map.
 */
export interface PlanetActionDef {
  readonly id: string;
  readonly applies: (peek: PlanetPeek) => boolean;
  readonly render: (peek: PlanetPeek, actions: PlanetActions) => ComponentChildren;
}

const back = (ms: number) => `BACK IN ${formatDuration(ms).toUpperCase()}`;

export const PLANET_ACTIONS: readonly PlanetActionDef[] = [
  {
    id: 'explore',
    // EXPLORE (Story 7.2): the ship goes itself and comes back with the planet's loot.
    applies: () => true,
    render: (p, actions) => (
      <Button
        verb="EXPLORE"
        target={p.name}
        onPress={() => actions.explore(p.name)}
        disabled={refusalReason(p.exploreRefusal)}
        cost={
          <>
            {back(p.tripMs)}
            <Sep />
            RISK {p.riskPercent}%
          </>
        }
        data-action="explore"
      />
    ),
  },
  {
    id: 'probe',
    // PROBE: a scout goes out and comes back with the planet discovered (Story 7.2). Not worth it once discovered.
    applies: (p) => p.state === 'unknown',
    render: (p, actions) => (
      <Button
        verb="PROBE"
        target={p.name}
        onPress={() => actions.launchProbe(p.name)}
        disabled={refusalReason(p.probeRefusal)}
        cost={
          <>
            {p.probeScouts === 1 ? 'ONE SCOUT' : `${formatFull(p.probeScouts)} SCOUTS`}
            <Sep />
            {back(p.tripMs)}
          </>
        }
        data-action="probe"
      />
    ),
  },
];
