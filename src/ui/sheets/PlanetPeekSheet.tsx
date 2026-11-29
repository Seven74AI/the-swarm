import { PeekSheet } from '../shell/Sheet';
import { Sep } from '../primitives/Deco';
import { selectPlanetPeek } from '../../state/selectors';
import { STARS_COPY } from '../../data/content/stars';
import { RESOURCE_BY_ID, type ResourceId } from '../shell/resourceCatalog';
import { formatFull } from '../../utils/format';
import { PLANET_ACTIONS, type PlanetActions } from '../front/planetActions';

/**
 * A planet's peek (Story 7.3, UX-DR45): type, state, what a full return
 * brings on this ship and its risk, then every action of `PLANET_ACTIONS`
 * that applies, each with its price or why it can't be done. A peek: no
 * scrim, the star map stays live, and tapping another planet replaces it.
 * Hooks: `[data-planet-peek="<name>"]`, `[data-planet-fact="state|yield|risk"]`,
 * `[data-planet-action="<id>"]`.
 */
export function PlanetPeekSheet({ name, actions }: { name: string; actions: PlanetActions }) {
  const p = selectPlanetPeek(name).value;
  const yields = p.yields.map((y) => `+${formatFull(y.amount)} ${(RESOURCE_BY_ID[y.resource as ResourceId]?.name ?? y.resource).toUpperCase()}`).join(', ');
  return (
    <PeekSheet header={p.name} data-planet-peek={p.name}>
      <p class="tile-peek__line">
        <span data-planet-fact="type">{STARS_COPY.types[p.type]}</span>
        <Sep />
        <span data-planet-fact="state">{STARS_COPY.states[p.state]}</span>
      </p>
      <p class="tile-peek__line">
        <span data-planet-fact="yield">{yields || 'NOTHING'}</span>
        <Sep />
        <span data-planet-fact="risk">RISK {p.riskPercent}%</span>
      </p>
      <ul class="tile-peek__actions">
        {PLANET_ACTIONS.filter((a) => a.applies(p)).map((a) => (
          <li key={a.id} data-planet-action={a.id}>
            {a.render(p, actions)}
          </li>
        ))}
      </ul>
    </PeekSheet>
  );
}
