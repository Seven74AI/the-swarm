import { useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { ActionResult } from '../../actions';
import { selectDiscoveries, selectShipCard, selectStarMap, selectStarsOut, type StarMapPlanet } from '../../state/selectors';
import { STARS_COPY } from '../../data/content/stars';
import type { SheetController } from '../shell/SheetController';
import { Panel } from '../shell/Panel';
import { Button } from '../primitives/Button';
import { Sep } from '../primitives/Deco';
import { refusalReason } from '../../data/content/refusals';
import { RESOURCE_BY_ID, type ResourceId } from '../shell/resourceCatalog';
import { formatDuration, formatFull } from '../../utils/format';
import { PLANET_GLYPHS, SHIP_GLYPHS } from '../glyphs/planets';
import { PlanetPeekSheet } from '../sheets/PlanetPeekSheet';
import type { PlanetActions } from './planetActions';
import './stars.css';
import { cantAfford } from '../build/cost';
import { followPeek } from '../shell/peekClearance';

/** The actions STARS calls (a subset of `Actions`). */
export interface StarsActions extends PlanetActions {
  buildShip(): ActionResult;
  upgradeShip(): ActionResult;
}

/** The selected planet (by name) while its peek is open; null otherwise. Session UI state. */
export const selectedPlanet = signal<string | null>(null);

const costLine = (cost: Readonly<Record<string, number>>) =>
  Object.entries(cost).map(([id, n], i) => (
    <>
      {i > 0 && <Sep />}
      {formatFull(n)} {(RESOURCE_BY_ID[id as ResourceId]?.name ?? id).toUpperCase()}
    </>
  ));

/** The ship and its next level, one card above the map (Story 7.3). Hooks: `[data-ship-card]`, `[data-ship-level]`. */
function ShipCard({ actions }: { actions: StarsActions }) {
  const c = selectShipCard.value;
  // Story 7.11: each ship level has its line glyph.
  const Ship = c.level > 0 ? SHIP_GLYPHS[Math.min(c.level, SHIP_GLYPHS.length) - 1] : null;
  return (
    <div class="stars-ship" data-ship-card="" data-ship-level={String(c.level)}>
      <p class="stars-ship__name">
        {Ship && <Ship class="stars-ship__glyph" />}
        {c.name ?? STARS_COPY.noShip}
        {c.level > 0 && (
          <>
            <Sep />
            FUEL {formatFull(c.fuel)} OF {formatFull(c.maxFuel)}
          </>
        )}
      </p>
      {c.next ? (
        <Button
          verb={c.level === 0 ? 'BUILD' : 'UPGRADE'}
          target={c.next.name}
          onPress={() => (c.level === 0 ? actions.buildShip() : actions.upgradeShip())}
          disabled={c.next.refusal === 'cannot_afford' ? cantAfford(c.next.cost) : refusalReason(c.next.refusal)}
          cost={costLine(c.next.cost)}
          data-action="ship"
        />
      ) : (
        <p class="stars-ship__top">{STARS_COPY.topLevel}</p>
      )}
    </div>
  );
}

function Planet({ p, onSelect }: { p: StarMapPlanet; onSelect: (name: string, el: HTMLElement) => void }) {
  const G = PLANET_GLYPHS[p.type];
  const known = p.state !== 'unknown';
  return (
    <button
      type="button"
      class="stars-planet"
      data-planet={p.name}
      data-state={p.state}
      aria-pressed={selectedPlanet.value === p.name}
      aria-label={`${p.name}, ${STARS_COPY.types[p.type]}, ${STARS_COPY.states[p.state]}${p.out > 0 ? `, ${p.out} OUT` : ''}`}
      onClick={(e) => onSelect(p.name, e.currentTarget as HTMLElement)}
    >
      {known ? <G class="stars-planet__glyph" /> : <span class="stars-planet__unknown" aria-hidden="true">?</span>}
      <span class="stars-planet__name" aria-hidden="true">
        {p.name}
      </span>
      {p.out > 0 && (
        <span class="stars-planet__out" aria-hidden="true">
          {p.out}
        </span>
      )}
    </button>
  );
}

/** What is out: every ship and probe, with the time until it is back (Story 7.3). Hook: `[data-stars-out]`. */
function OutList() {
  const out = selectStarsOut.value;
  if (out.length === 0) return <p class="stars-hint">{STARS_COPY.noneOut}</p>;
  return (
    <ul class="stars-out" data-stars-out="">
      {out.map((o) => (
        <li key={o.id} data-out-kind={o.kind}>
          {STARS_COPY.out[o.kind]} TO{' '}
          {/* Story 12.10: one name, never split at a hyphen (KEPLER-442B). */}
          <span class="stars-out__place" data-out-destination="">
            {o.destination}
          </span>
          <Sep />
          BACK IN {formatDuration(o.remainingMs).toUpperCase()}
        </li>
      ))}
    </ul>
  );
}

function Discoveries() {
  const found = selectDiscoveries.value;
  if (found.length === 0) return <p class="stars-hint">{STARS_COPY.noDiscoveries}</p>;
  return (
    <ul class="stars-discoveries">
      {found
        .slice(-10)
        .reverse()
        .map((d, i) => (
          <li key={i}>{d}</li>
        ))}
    </ul>
  );
}

/**
 * FRONT → STARS (Story 7.3, UX-DR45, ADR 0004): the ship and its next level
 * on one card, then the star map, a grid of 44 px planet buttons each named
 * by its name, type and state (never by colour alone) and drawn with the
 * planet glyphs. A tap selects a planet and opens its peek, where its
 * actions are (`PLANET_ACTIONS`); it never commits. Then what is out, and the
 * cosmic discoveries. Hooks: `[data-stars-view]`, `[data-planet]`, `[data-state]`.
 */
export function StarsView({ actions, sheets }: { actions: StarsActions; sheets: SheetController }) {
  const planets = selectStarMap.value;
  const room = useRef<HTMLDivElement>(null);
  const select = (name: string, el: HTMLElement) => {
    selectedPlanet.value = name;
    // The planet stays clear of its peek while it is open (Story 12.4).
    let stop = () => {};
    sheets.open({
      priority: 'peek',
      render: () => <PlanetPeekSheet name={name} actions={actions} />,
      onClose: () => {
        stop();
        if (selectedPlanet.value === name) selectedPlanet.value = null;
      },
    });
    stop = followPeek(el, `[data-planet-peek="${name}"]`, room.current);
  };
  return (
    <>
      <Panel id="spaceship_panel" domId="spaceship-panel" class="panel stars-panel">
        <ShipCard actions={actions} />
      </Panel>
      <Panel id="starmap_panel" domId="starmap-panel" class="panel stars-panel">
        <div class="stars-view" data-stars-view="" ref={room}>
          <div class="stars-map" role="group" aria-label="Star map">
            {planets.map((p) => (
              <Planet key={p.name} p={p} onSelect={select} />
            ))}
          </div>
        </div>
      </Panel>
      <Panel id="exploration_panel" domId="exploration-panel" class="panel stars-panel">
        <OutList />
      </Panel>
      <Panel id="cosmic_panel" domId="cosmic-panel" class="panel stars-panel">
        <Discoveries />
      </Panel>
    </>
  );
}
