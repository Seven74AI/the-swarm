import type { ComponentChildren } from 'preact';
import type { ActionResult } from '../../actions';
import type { PlanetPeek } from '../../state/selectors';
import { formatDuration, formatFull } from '../../utils/format';
import { useState } from 'preact/hooks';
import { selectForayCharges, selectForayPool, selectSpaceForayPlan } from '../../state/selectors';
import { Stepper } from '../primitives/Stepper';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { refusalReason } from '../../data/content/refusals';
import { Row } from '../primitives/Row';

/** In space, `locked` means there is no ship yet (Story 12.3: the reason names it). */
const NO_SHIP = { what: 'a ship' } as const;

/** The actions a planet's peek can call (a subset of `Actions`). */
export interface PlanetActions {
  explore(planet: string): ActionResult;
  launchProbe(planet: string): ActionResult;
  sendSpaceForay(planet: string, party: number): ActionResult;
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

const RESOURCE_WORDS: Readonly<Record<string, string>> = { voidCrystals: 'VOID CRYSTALS', antimatter: 'ANTIMATTER', darkMatter: 'DARK MATTER' };

/**
 * FORAY to near space (Story 10.4, decision #96): the same pool as MAP's
 * forays; a crew from the busiest outpost goes into orbit over the planet for
 * a few seconds and brings back its space resource. A crew stepper, then SEND
 * with the loot and the risk, or the reason it can't go (the plan stays in view).
 */
function SpaceForayAction({ p, actions }: { p: PlanetPeek; actions: PlanetActions }) {
  const [party, setParty] = useState<number | null>(null);
  const max = selectSpaceForayPlan(p.name, 1).value.maxParty;
  const n = Math.max(0, Math.min(party ?? 1, max));
  const plan = selectSpaceForayPlan(p.name, n).value;
  const left = selectForayCharges.value;
  const brings = `+${formatFull(plan.loot)} ${RESOURCE_WORDS[plan.resource ?? ''] ?? ''}`;
  const reason = plan.refusal === 'not_ready' ? `no charge, next in ${formatDuration(selectForayPool.peek().nextInMs ?? 0)}` : refusalReason(plan.refusal, NO_SHIP);
  return (
    <div class="planet-peek__foray" data-planet-foray="">
      <div class="tile-peek__party">
        <Row
          class="tile-peek__party-row"
          reason={n >= max ? 'no more at the busiest outpost' : false}
          info={<span class="tile-peek__line">ORBIT CREW</span>}
          controls={
            <Stepper
              value={n}
              available={max}
              onStep={(delta) => {
              const next = n + delta;
              if (!Number.isInteger(delta) || next < 0 || next > max) return { ok: false };
              setParty(next);
              return { ok: true };
              }}
              addLabel={(k) => `Send ${k === 1 ? 'one worker' : `${k} workers`} more`}
              removeLabel={(k) => `Send ${k === 1 ? 'one worker' : `${k} workers`} fewer`}
              addDisabled="no more at the busiest outpost"
              removeDisabled="no one chosen"
              valueClass="stat-value"
              data-party="space-foray"
            />
          }
        />
      </div>
      {reason && (
        <p class="tile-peek__line" data-foray-plan="">
          {brings}
          <Sep />
          RISK {plan.riskPercent}%
        </p>
      )}
      <Button
        verb="SEND"
        target="FORAY"
        onPress={() => actions.sendSpaceForay(p.name, n)}
        disabled={reason}
        cost={
          <>
            {brings}
            <Sep />
            RISK {plan.riskPercent}%
            <Sep />
            {left === 1 ? '1 CHARGE' : `${formatFull(left)} CHARGES`}
          </>
        }
        data-action="send-space-foray"
      />
    </div>
  );
}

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
        disabled={refusalReason(p.exploreRefusal, NO_SHIP)}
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
        disabled={refusalReason(p.probeRefusal, NO_SHIP)}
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
  {
    id: 'foray',
    // FORAY to near space (Story 10.4): every planet, with its reason while the ship or the pool can't.
    applies: () => true,
    render: (p, actions) => <SpaceForayAction key={p.name} p={p} actions={actions} />,
  },
];
